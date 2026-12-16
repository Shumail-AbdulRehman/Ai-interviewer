import { z } from "zod";

export const ASSESSMENT_PLANNER_PROMPT_VERSION = "adaptive-plan-v1";
export const assessmentPrioritySchema = z.enum(["HIGH", "MEDIUM", "LOW"]);
export const questionArchetypeSchema = z.enum(["BASELINE", "EXPLAIN", "SCENARIO", "FAILURE", "COMPARISON", "VERIFY", "CLARIFY", "MISCONCEPTION"]);
export const assessmentQuestionSchema = z.strictObject({
  id: z.string().trim().min(1).max(100),
  archetype: questionArchetypeSchema,
  text: z.string().trim().min(3).max(600),
});
export const assessmentConceptSchema = z.strictObject({
  id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(2000),
  priority: assessmentPrioritySchema,
  expectedEvidence: z.array(z.string().trim().min(1).max(600)).min(1),
  misconceptions: z.array(z.string().trim().min(1).max(600)),
  questions: z.array(assessmentQuestionSchema).min(1),
});
export const assessmentObjectiveSchema = z.strictObject({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(2000),
  expectedKnowledge: z.array(z.string().trim().min(1).max(600)).min(1),
  priority: assessmentPrioritySchema,
  weight: z.number().finite().positive().max(100),
  teacherAdded: z.boolean(),
  concepts: z.array(assessmentConceptSchema).min(1),
});
export const assessmentPlanSchema = z.strictObject({ objectives: z.array(assessmentObjectiveSchema).min(1) }).superRefine((value, ctx) => {
  const seenObjectives = new Set<string>();
  const seenConcepts = new Set<string>();
  const seenQuestions = new Set<string>();
  value.objectives.forEach((objective, objectiveIndex) => {
    if (seenObjectives.has(objective.id)) ctx.addIssue({ code: "custom", path: ["objectives", objectiveIndex, "id"], message: "Objective IDs must be unique." });
    seenObjectives.add(objective.id);
    objective.concepts.forEach((concept, conceptIndex) => {
      if (seenConcepts.has(concept.id)) ctx.addIssue({ code: "custom", path: ["objectives", objectiveIndex, "concepts", conceptIndex, "id"], message: "Concept IDs must be unique." });
      seenConcepts.add(concept.id);
      concept.questions.forEach((question, questionIndex) => {
        if (seenQuestions.has(question.id)) ctx.addIssue({ code: "custom", path: ["objectives", objectiveIndex, "concepts", conceptIndex, "questions", questionIndex, "id"], message: "Question IDs must be unique." });
        seenQuestions.add(question.id);
      });
    });
  });
});
export const draftAssessmentPlanSchema = z.union([assessmentPlanSchema, z.strictObject({ objectives: z.tuple([]) })]);
export const emptyAssessmentPlan = { objectives: [] };
export type AssessmentPlan = z.infer<typeof assessmentPlanSchema>;
export type AssessmentObjective = z.infer<typeof assessmentObjectiveSchema>;
export type AssessmentConcept = z.infer<typeof assessmentConceptSchema>;
export type AssessmentQuestion = z.infer<typeof assessmentQuestionSchema>;
export function validateAssessmentPlan(value: unknown): AssessmentPlan { return assessmentPlanSchema.parse(value); }

/** Converts already-published older plans into the current frozen shape without changing their assessed knowledge. */
export function normalizeAssessmentPlan(value: unknown): AssessmentPlan {
  const current = assessmentPlanSchema.safeParse(value);
  if (current.success) return current.data;
  if (value && typeof value === "object" && "objectives" in value && Array.isArray(value.objectives) && value.objectives.some(objective => objective && typeof objective === "object" && ("concepts" in objective || "priority" in objective))) {
    return validateAssessmentPlan(value);
  }
  const legacy = z.object({
    objectives: z.array(z.object({ id: z.string().min(1), title: z.string().min(1), description: z.string().optional(), expectedKnowledge: z.array(z.string()).optional() })).min(1),
  }).safeParse(value);
  if (legacy.success) {
    return validateAssessmentPlan({ objectives: legacy.data.objectives.map(objective => {
      const evidence = objective.expectedKnowledge?.filter(Boolean) ?? [];
      const knowledge = evidence.length ? evidence : [objective.description || objective.title];
      return { id: objective.id, title: objective.title, description: objective.description || objective.title, expectedKnowledge: knowledge, priority: "HIGH", weight: 1, teacherAdded: false,
        concepts: [{ id: `${objective.id}:legacy-concept`, name: objective.title, description: objective.description || objective.title, priority: "HIGH", expectedEvidence: knowledge, misconceptions: [], questions: [
          { id: `${objective.id}:legacy-baseline`, archetype: "BASELINE", text: `Apne assignment mein ${objective.title} kaise use kiya?` },
          { id: `${objective.id}:legacy-scenario`, archetype: "SCENARIO", text: `${objective.title} ko ek practical scenario mein kaise explain karenge?` },
        ] },],
      };
    }) });
  }
  return historicalAssessmentPlan(value);
}

export function historicalAssessmentPlan(value: unknown): AssessmentPlan {
  const old = z.object({ learningObjectives: z.array(z.object({ id: z.string().min(1), label: z.string().min(1), description: z.string().optional(), requiredEvidence: z.array(z.string()).optional() })).min(1) }).parse(value);
  return normalizeAssessmentPlan({ objectives: old.learningObjectives.map(item => ({ id: item.id, title: item.label, description: item.description || item.label, expectedKnowledge: item.requiredEvidence?.length ? item.requiredEvidence : [item.description || item.label] })) });
}

/** A warning only: teachers may keep any number of objectives and runtime prioritizes coverage. */
export function assessmentCapacityWarning(plan: AssessmentPlan, durationMinutes: number): string | null {
  const concepts = plan.objectives.flatMap(objective => objective.concepts);
  const estimatedTurns = Math.max(4, Math.floor(durationMinutes * 0.9));
  if (concepts.length <= estimatedTurns) return null;
  return `This interview contains more assessment material than can likely be covered within ${durationMinutes} minutes. High-priority concepts will be assessed first.`;
}

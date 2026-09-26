import { z } from "zod";

const objectiveSchema = z.strictObject({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(2000),
  weight: z.number().int().min(1).max(10),
  required: z.boolean(),
  requiredEvidence: z.array(z.string().trim().min(1).max(300)).min(1).max(8),
});
const criterionSchema = z.strictObject({
  objectiveId: z.string().trim().min(1).max(80),
  demonstrated: z.string().trim().min(1).max(1200),
  partial: z.string().trim().min(1).max(1200),
  insufficientEvidence: z.string().trim().min(1).max(1200),
});
const trackSchema = z.enum(["implementation", "debugging", "edge-case", "testing", "tradeoff"]);

export const assignmentBlueprintSchema = z.strictObject({
  schemaVersion: z.literal(1),
  learningObjectives: z.array(objectiveSchema).min(1).max(10),
  rubric: z.array(criterionSchema).min(1).max(10),
  questionTracks: z.array(trackSchema).min(1).max(5),
}).superRefine((value, ctx) => {
  const ids = value.learningObjectives.map(item => item.id);
  const rubricIds = value.rubric.map(item => item.objectiveId);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["learningObjectives"], message: "Objective IDs must be unique." });
  if (new Set(rubricIds).size !== rubricIds.length || rubricIds.length !== ids.length || rubricIds.some(id => !ids.includes(id))) ctx.addIssue({ code: "custom", path: ["rubric"], message: "Each rubric criterion must reference exactly one objective." });
  if (new Set(value.questionTracks).size !== value.questionTracks.length) ctx.addIssue({ code: "custom", path: ["questionTracks"], message: "Question tracks must be unique." });
  for (const [index, item] of value.learningObjectives.entries()) {
    if (new Set(item.requiredEvidence.map(text => text.toLowerCase())).size !== item.requiredEvidence.length) ctx.addIssue({ code: "custom", path: ["learningObjectives", index, "requiredEvidence"], message: "Required evidence must be unique." });
  }
});

export const draftAssignmentBlueprintSchema = z.union([
  assignmentBlueprintSchema,
  z.strictObject({ schemaVersion: z.literal(1), learningObjectives: z.tuple([]), rubric: z.tuple([]), questionTracks: z.tuple([]) }),
]);

export type AssignmentBlueprint = z.infer<typeof assignmentBlueprintSchema>;
export type DraftAssignmentBlueprint = z.infer<typeof draftAssignmentBlueprintSchema>;
export const emptyAssignmentBlueprint = { schemaVersion: 1, learningObjectives: [], rubric: [], questionTracks: [] } as const;

export function validateAssignmentBlueprint(value: unknown): AssignmentBlueprint {
  return assignmentBlueprintSchema.parse(value);
}

export function parseGeneratedAssignmentBlueprint(value: unknown): AssignmentBlueprint {
  return validateAssignmentBlueprint(value);
}

/** Compatibility projection for old assignment consumers and historic result views. */
export function legacyRubricFromBlueprint(value: AssignmentBlueprint) {
  return value.learningObjectives.map(objective => ({ id: objective.id, label: objective.label, description: objective.description, weight: objective.weight }));
}

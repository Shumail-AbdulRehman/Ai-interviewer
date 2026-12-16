import test from "node:test";
import assert from "node:assert/strict";
import { draftAssessmentPlanSchema, normalizeAssessmentPlan, validateAssessmentPlan, assessmentCapacityWarning } from "../src/services/assignmentBlueprintPolicy.service.js";

const concept = (id: string) => ({ id, name: `Concept ${id}`, description: "Explain processing", priority: "HIGH", expectedEvidence: ["Clear explanation"], misconceptions: [], questions: [{ id: `${id}:baseline`, archetype: "BASELINE", text: "Explain this concept." }] });
const objective = (id: string) => ({ id, title: `Objective ${id}`, description: "Explain processing", expectedKnowledge: ["Clear explanation"], priority: "HIGH", weight: 1, teacherAdded: false, concepts: [concept(`${id}:concept`)] });
const plan = { objectives: [objective("a"), objective("b")] };

test("assessment plan validates nested concepts and reusable question IDs without a small objective cap", () => {
  assert.deepEqual(validateAssessmentPlan(plan), plan);
  assert.deepEqual(validateAssessmentPlan({ objectives: Array.from({ length: 20 }, (_, index) => objective(`many-${index}`)) }).objectives.length, 20);
  assert.throws(() => validateAssessmentPlan({ objectives: [objective("a"), objective("a")] }));
  assert.throws(() => validateAssessmentPlan({ objectives: [{ ...objective("a"), concepts: [] }] }));
  assert.throws(() => validateAssessmentPlan({ objectives: [{ ...objective("a"), concepts: [{ ...concept("x"), questions: [] }] }] }));
});
test("draft accepts empty plan and historical plans normalize into a frozen concept bank", () => {
  assert.ok(draftAssessmentPlanSchema.safeParse({ objectives: [] }).success);
  assert.throws(() => validateAssessmentPlan({ objectives: [] }));
  const normalized = normalizeAssessmentPlan({ objectives: [{ id: "legacy", title: "Queue", description: "Queue use", expectedKnowledge: ["Worker consumes jobs"] }] });
  assert.equal(normalized.objectives[0].concepts[0].questions.length, 2);
  assert.equal(normalized.objectives[0].concepts[0].expectedEvidence[0], "Worker consumes jobs");
  assert.throws(() => normalizeAssessmentPlan({ objectives: [{ ...objective("current"), concepts: [] }] }));
});
test("capacity is a warning", () => {
  assert.ok(assessmentCapacityWarning({ objectives: Array.from({ length: 8 }, (_, index) => objective(`many-${index}`)) }, 5));
});

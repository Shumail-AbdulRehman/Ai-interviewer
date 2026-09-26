import assert from "node:assert/strict";
import test from "node:test";
import { changedAssignmentFields, draftIssues, emptyBlueprint, normalizeBlueprint, objectivesMatchRubric, rubricIssues, type DraftFields } from "../src/lib/assignmentEditorModel.ts";

const fields: DraftFields = {
  title: "API assignment", instructions: "Build an API", interviewLanguage: "URDU_MIXED",
  opensAt: "2026-10-01T09:00:00.000Z", dueAt: "2026-10-08T09:00:00.000Z",
  targetDurationMinutes: 10, maxDurationMinutes: 15,
  blueprint: {
    schemaVersion: 1,
    learningObjectives: [{ id: "objective-1", label: "Explain API behavior", description: "Explain request validation", weight: 3, required: true, requiredEvidence: ["Identifies a validation error"] }],
    rubric: [{ objectiveId: "objective-1", demonstrated: "Explains the validation path", partial: "Identifies the endpoint only", insufficientEvidence: "Cannot identify the endpoint" }],
    questionTracks: ["implementation"],
  },
};

test("ordinary editor save includes only changed fields and preserves the canonical blueprint", () => {
  const next = { ...fields, instructions: "Build and test an API" };
  assert.deepEqual(changedAssignmentFields(next, fields), { instructions: "Build and test an API" });
  assert.equal(objectivesMatchRubric(next), true);
  assert.deepEqual(normalizeBlueprint(fields.blueprint), fields.blueprint);
});

test("drafts may be empty but cannot be reviewed or published", () => {
  assert.deepEqual(emptyBlueprint(), { schemaVersion: 1, learningObjectives: [], rubric: [], questionTracks: [] });
  assert.ok(rubricIssues(emptyBlueprint()).length > 0);
});

test("review catches incomplete evidence and objective links", () => {
  const missingEvidence: DraftFields = { ...fields, blueprint: { ...fields.blueprint, learningObjectives: [{ ...fields.blueprint.learningObjectives[0], requiredEvidence: [] }] } };
  assert.ok(draftIssues(missingEvidence, 1, 1, false).some(issue => issue.text.includes("observable evidence")));
  const mismatched: DraftFields = { ...fields, blueprint: { ...fields.blueprint, rubric: [{ ...fields.blueprint.rubric[0], objectiveId: "other-id" }] } };
  assert.equal(objectivesMatchRubric(mismatched), false);
  assert.ok(draftIssues(mismatched, 1, 1, false).some(issue => issue.text.includes("Link exactly one")));
  const incompleteBand: DraftFields = { ...fields, blueprint: { ...fields.blueprint, rubric: [{ ...fields.blueprint.rubric[0], partial: "" }] } };
  assert.ok(rubricIssues(incompleteBand.blueprint).some(issue => issue.includes("partial")));
  const duplicateEvidence: DraftFields = { ...fields, blueprint: { ...fields.blueprint, learningObjectives: [{ ...fields.blueprint.learningObjectives[0], requiredEvidence: ["Names the endpoint", "names the endpoint"] }] } };
  assert.ok(rubricIssues(duplicateEvidence.blueprint).some(issue => issue.includes("different evidence")));
});

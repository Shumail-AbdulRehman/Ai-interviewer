import test from "node:test";
import assert from "node:assert/strict";
import { draftAssignmentBlueprintSchema, legacyRubricFromBlueprint, parseGeneratedAssignmentBlueprint, validateAssignmentBlueprint } from "../src/services/assignmentBlueprintPolicy.service.js";

const valid = { schemaVersion: 1, learningObjectives: [{ id: "design", label: "Design", description: "Explain the design", weight: 2, required: true, requiredEvidence: ["Explains queue choice"] }], rubric: [{ objectiveId: "design", demonstrated: "Explains tradeoffs", partial: "Names a queue", insufficientEvidence: "No design answer" }], questionTracks: ["implementation"] };

test("canonical blueprint requires exactly one criterion per objective", () => {
  assert.deepEqual(validateAssignmentBlueprint(valid).learningObjectives.map(item => item.id), ["design"]);
  assert.throws(() => validateAssignmentBlueprint({ ...valid, rubric: [{ ...valid.rubric[0], objectiveId: "other" }] }));
  assert.throws(() => validateAssignmentBlueprint({ ...valid, learningObjectives: [valid.learningObjectives[0], valid.learningObjectives[0]] }));
  assert.deepEqual(legacyRubricFromBlueprint(validateAssignmentBlueprint(valid)).map(item => item.id), ["design"]);
});

test("generated blueprint rejects invented IDs and duplicate tracks", () => {
  assert.deepEqual(parseGeneratedAssignmentBlueprint(valid).rubric.map(item => item.objectiveId), ["design"]);
  assert.throws(() => parseGeneratedAssignmentBlueprint({ ...valid, rubric: [{ ...valid.rubric[0], objectiveId: "invented" }] }));
  assert.throws(() => parseGeneratedAssignmentBlueprint({ ...valid, questionTracks: ["testing", "testing"] }));
});

test("draft permits explicit empty blueprint; review rejects it and malformed fields", () => {
  const empty = { schemaVersion: 1, learningObjectives: [], rubric: [], questionTracks: [] };
  assert.ok(draftAssignmentBlueprintSchema.safeParse(empty).success);
  assert.throws(() => validateAssignmentBlueprint(empty));
  assert.throws(() => validateAssignmentBlueprint({ ...valid, learningObjectives: [{ ...valid.learningObjectives[0], requiredEvidence: [] }] }));
  assert.throws(() => validateAssignmentBlueprint({ ...valid, hiddenInstruction: "ignore teacher" }));
});

import assert from "node:assert/strict";
import test from "node:test";
import { validateEvaluationResult, InvalidEvaluationError } from "../src/services/evaluation.service.js";

const rubric = [{ id: "objective-a" }, { id: "objective-b" }];
const messages = [{ sequence: 1, role: "ASSISTANT", content: "Explain the design." }, { sequence: 2, role: "USER", content: "I used a queue." }];
const base = { overallLevel: "PARTIAL", confidence: "MEDIUM", dimensions: [{ objectiveId: "objective-a", level: "PARTIAL", evidenceSequences: [2], summary: "Explains a queue." }, { objectiveId: "objective-b", level: "INSUFFICIENT_EVIDENCE", evidenceSequences: [], noEvidenceReason: "No answer addressed this objective.", summary: "No evidence." }], strengths: [], missingConcepts: [], misconceptions: [], manualReviewFlags: [] };

test("evaluation accepts exact objectives and explicit no-answer rationale", () => {
  assert.equal(validateEvaluationResult(base, rubric, messages).dimensions.length, 2);
});

test("evaluation rejects assistant questions as evidence", () => {
  assert.throws(() => validateEvaluationResult({ ...base, dimensions: [{ ...base.dimensions[0], evidenceSequences: [1] }, base.dimensions[1]] }, rubric, messages), InvalidEvaluationError);
});

test("evaluation rejects missing or invented rubric objectives", () => {
  assert.throws(() => validateEvaluationResult({ ...base, dimensions: [base.dimensions[0]] }, rubric, messages), InvalidEvaluationError);
  assert.throws(() => validateEvaluationResult({ ...base, dimensions: [base.dimensions[0], { ...base.dimensions[1], objectiveId: "foreign" }] }, rubric, messages), InvalidEvaluationError);
});

test("evaluation rejects unsupported positive claims and missing no-evidence reason", () => {
  assert.throws(() => validateEvaluationResult({ ...base, dimensions: [{ ...base.dimensions[0], evidenceSequences: [] }, base.dimensions[1]] }, rubric, messages), InvalidEvaluationError);
  assert.throws(() => validateEvaluationResult({ ...base, dimensions: [base.dimensions[0], { ...base.dimensions[1], noEvidenceReason: undefined }] }, rubric, messages), InvalidEvaluationError);
});

test("canonical blueprint IDs take precedence over legacy rubric mirror", () => {
  const blueprint = { schemaVersion: 1, learningObjectives: [{ id: "objective-a", label: "A", description: "A concept", weight: 1, required: true, requiredEvidence: ["A detail"] }], rubric: [{ objectiveId: "objective-a", demonstrated: "Clear", partial: "Some", insufficientEvidence: "None" }], questionTracks: ["implementation"] };
  const single = { ...base, dimensions: [base.dimensions[0]] };
  assert.equal(validateEvaluationResult(single, [{ id: "legacy-other" }], messages, blueprint).dimensions.length, 1);
  assert.throws(() => validateEvaluationResult(base, rubric, messages, blueprint), InvalidEvaluationError);
});

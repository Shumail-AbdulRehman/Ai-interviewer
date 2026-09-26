import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseInterviewAction, deriveInterviewProgress, validateInterviewDecision, type InterviewHistoryMessage } from "../src/services/assignmentInterviewer.service.js";
const blueprint = { learningObjectives: [{ id: "design", label: "Design", weight: 2 }, { id: "tests", label: "Tests", weight: 1 }] };
const question: InterviewHistoryMessage = { sequence: 1, role: "ASSISTANT", kind: "OPENING", content: "Explain your design.", objectiveId: "design" };
const shortAnswer: InterviewHistoryMessage = { sequence: 2, role: "USER", kind: "ANSWER", content: "I used an API.", objectiveId: null };

test("seeded objective order and answer evidence survive progress reconstruction", () => {
  const one = deriveInterviewProgress({ blueprint, questionPlan: { seed: "fixed" }, messages: [question, shortAnswer] });
  const two = deriveInterviewProgress({ blueprint, questionPlan: { seed: "fixed" }, messages: [question, shortAnswer] });
  assert.deepEqual(one.objectiveOrder, two.objectiveOrder);
  assert.deepEqual(one.evidenceSequences.design, [2]);
  assert.equal(one.coverage.design, "PROBED");
  assert.equal(one.lastProcessedUserSequence, 2);
});

test("one short answer gets one depth nudge; next answer advances", () => {
  const initial = deriveInterviewProgress({ blueprint, questionPlan: { seed: "fixed" }, messages: [question, shortAnswer] });
  assert.deepEqual(chooseInterviewAction({ progress: initial, messages: [question, shortAnswer], elapsedMinutes: 2, targetDurationMinutes: 10, maxDurationMinutes: 15 }), { action: "DEPTH_NUDGE", objectiveId: "design" });
  const nudge: InterviewHistoryMessage = { sequence: 3, role: "ASSISTANT", kind: "DEPTH_NUDGE", content: "Give an example.", objectiveId: "design" };
  const answer: InterviewHistoryMessage = { sequence: 4, role: "USER", kind: "ANSWER", content: "I used the same API.", objectiveId: null };
  const later = deriveInterviewProgress({ blueprint, questionPlan: { seed: "fixed" }, messages: [question, shortAnswer, nudge, answer] });
  assert.deepEqual(chooseInterviewAction({ progress: later, messages: [question, shortAnswer, nudge, answer], elapsedMinutes: 3, targetDurationMinutes: 10, maxDurationMinutes: 15 }), { action: "ASK", objectiveId: "tests" });
});

test("AI cannot change action/objective or cite assistant text as evidence", () => {
  const valid = { action: "ASK", spokenText: "What did you test in your submitted solution?", objectiveId: "tests", answerDepth: "SUFFICIENT", evidenceSequences: [2], coverage: "PROBED", reason: "Next uncovered objective" };
  assert.equal(validateInterviewDecision(valid, { action: "ASK", objectiveId: "tests", userSequences: [2] }).spokenText, valid.spokenText);
  assert.throws(() => validateInterviewDecision({ ...valid, action: "CLOSE" }, { action: "ASK", objectiveId: "tests", userSequences: [2] }));
  assert.throws(() => validateInterviewDecision({ ...valid, evidenceSequences: [1] }, { action: "ASK", objectiveId: "tests", userSequences: [2] }));
});

test("a long single answer does not establish sufficient coverage or end the interview", () => {
  const longAnswer: InterviewHistoryMessage = { ...shortAnswer, content: "I used an API and many other words to describe my implementation without providing a second example or answering another objective." };
  const progress = deriveInterviewProgress({ blueprint, questionPlan: { seed: "fixed" }, messages: [question, longAnswer] });
  assert.equal(progress.coverage.design, "PROBED");
  assert.notEqual(chooseInterviewAction({ progress, messages: [question, longAnswer], elapsedMinutes: 10, targetDurationMinutes: 10, maxDurationMinutes: 15, requiredObjectiveIds: ["design"] }).action, "CLOSE");
});

import assert from "node:assert/strict";
import test from "node:test";
import { interviewErrorAction } from "../src/lib/assignmentInterviewError.ts";

test("recoverable audio notices keep the interview connection open", () => {
  for (const code of ["EMPTY_AUDIO", "EMPTY_TRANSCRIPT", "TIME_LIMIT"]) assert.equal(interviewErrorAction(code), "NOTICE");
  for (const code of ["AUDIO_LIMIT", "ANSWER_LIMIT"]) assert.equal(interviewErrorAction(code), "PROCESSING");
});

test("finalizing polls saved status while fatal errors reconnect", () => {
  assert.equal(interviewErrorAction("FINALIZING"), "FINALIZING");
  assert.equal(interviewErrorAction("COMPLETION_PENDING"), "FINALIZING");
  assert.equal(interviewErrorAction("SESSION_ALREADY_ACTIVE"), "RECONNECT");
  assert.equal(interviewErrorAction(undefined), "RECONNECT");
});

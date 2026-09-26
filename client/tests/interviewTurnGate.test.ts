import assert from "node:assert/strict";
import test from "node:test";
import { createInterviewTurnGate } from "../src/lib/interviewTurnGate.ts";

test("microphone stays muted through generation and queued playback", () => {
  let listening = true;
  const event = createInterviewTurnGate((value) => { listening = value; });
  assert.equal(listening, false);
  event({ type: "response.created", response: { id: "a" } });
  event({ type: "output_audio_buffer.started", response_id: "a" });
  event({ type: "input_audio_buffer.speech_started" });
  event({ type: "response.done", response: { id: "a", output: [{ content: [{ type: "audio" }] }] } });
  assert.equal(listening, false);
  event({ type: "output_audio_buffer.stopped", response_id: "a" });
  assert.equal(listening, true);
  event({ type: "response.created", response: { id: "b" } });
  event({ type: "output_audio_buffer.stopped", response_id: "a" });
  assert.equal(listening, false);
});

test("a response without audio does not leave the microphone muted", () => {
  let listening = false;
  const event = createInterviewTurnGate((value) => { listening = value; });
  event({ type: "response.created", response: { id: "a" } });
  event({ type: "response.done", response: { id: "a", output: [] } });
  assert.equal(listening, true);
});

test("cleared playback followed by cancellation does not mute forever", () => {
  let listening = false;
  const event = createInterviewTurnGate((value) => { listening = value; });
  event({ type: "response.created", response: { id: "a" } });
  event({ type: "output_audio_buffer.started", response_id: "a" });
  event({ type: "output_audio_buffer.cleared", response_id: "a" });
  assert.equal(listening, false);
  event({ type: "response.done", response: { id: "a", output: [{ content: [{ type: "audio" }] }] } });
  assert.equal(listening, true);
});

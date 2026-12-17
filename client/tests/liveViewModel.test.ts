import assert from "node:assert/strict";
import test from "node:test";
import { interviewEnding, liveGuidance, livePresentation, topicProgressLabel } from "../src/lib/liveViewModel.ts";
import {
  initialVivaSession, parseVivaFrame, vivaSessionFlags, vivaSessionReducer,
  type VivaEndReason, type VivaPhase, type VivaSessionState,
} from "../src/lib/vivaSessionReducer.ts";

const phaseCases = {
  connecting: ["Connecting to your interview…", "think"],
  examiner: ["Examiner is speaking", "examiner"],
  listening: ["Your turn", "you"],
  thinking: ["One moment", "think"],
  reconnecting: ["Reconnecting. Your interview is saved.", "think"],
  closing: ["Finishing your interview…", "think"],
  ended: ["You’re done", "think"],
  error: ["The interview could not continue", "think"],
} satisfies Record<VivaPhase, readonly [string, string]>;

const sent = "Your teacher will receive the results.";
const endCases = {
  completed: ["You’re done", sent, true],
  left: ["You’re done", sent, true],
  time: ["Time is up", sent, true],
  failed: ["The interview was interrupted", "Go back to your interviews to see if you can rejoin.", false],
  disconnected: ["Your connection was lost for too long", "The interview has ended. What you said was sent to your teacher, who can give you a retake.", false],
} satisfies Record<VivaEndReason, readonly [string, string, boolean]>;

const phases = Object.keys(phaseCases) as VivaPhase[];
const reasons = Object.keys(endCases) as VivaEndReason[];

function guidance(overrides: Partial<VivaSessionState>) {
  const state = { ...initialVivaSession, ...overrides };
  return liveGuidance({ ...state, ...vivaSessionFlags(state) });
}

test("turn controls are enabled only during an available listening turn", () => {
  for (const phase of phases) {
    const { canRequestRepeat, canRequestTime } = guidance({ phase, caption: "My answer" });
    assert.deepEqual([canRequestRepeat, canRequestTime], Array<boolean>(2).fill(phase === "listening"), phase);
  }
  for (const audio of [{ audioPending: true }, { isPlaying: true }]) {
    const { canRequestRepeat, canRequestTime } = guidance({ phase: "listening", caption: "My answer", ...audio });
    assert.deepEqual([canRequestRepeat, canRequestTime], [false, false]);
  }
});

test("what the student asked for is confirmed on their side while the turn is theirs", () => {
  const state = vivaSessionReducer(initialVivaSession, { type: "state", value: "listening", action: "grant_time" });
  assert.equal(guidance(state).yourDetail, "Extra time added. Take your time.");
  assert.equal(guidance(vivaSessionReducer(state, { type: "state", value: "thinking" })).yourDetail, null);
});

test("the one-minute cue falls back to the final minute of the twelve-minute cap for older frames", () => {
  for (const phase of phases) {
    assert.equal(guidance({ phase, elapsedSec: 660 }).timeCue,
      ["examiner", "listening", "thinking"].includes(phase) ? "About one minute left" : null, phase);
  }
  for (const resumed of [false, true]) {
    for (const [elapsedSec, expected] of [
      [659, null], [660, "About one minute left"], [719, "About one minute left"], [720, null],
    ] as const) {
      assert.equal(guidance({ phase: "listening", elapsedSec, resumed }).timeCue, expected);
    }
  }
});

test("socket timing drives the short-interview cue on join and resume", () => {
  const ready = {
    type: "ready", resumed: false, elapsedSec: 269, topicIndex: 1, topicCount: 3,
    closingNotice: { startSec: 270, softCloseSec: 330 },
  } as const;
  const joined = parseVivaFrame(JSON.stringify(ready));
  assert.deepEqual(joined, ready);
  assert(joined);
  let state = vivaSessionReducer(initialVivaSession, joined);
  assert.equal(guidance(state).timeCue, null);
  state = vivaSessionReducer(state, { type: "clock", elapsedSec: 270 });
  assert.equal(guidance(state).timeCue, "About one minute left");
  state = vivaSessionReducer(state, { type: "socket.closed" });
  assert.equal(guidance(state).timeCue, null);

  const resumed = parseVivaFrame(JSON.stringify({ ...ready, resumed: true, elapsedSec: 329 }));
  assert(resumed);
  state = vivaSessionReducer(state, resumed);
  assert.equal(guidance(state).timeCue, "About one minute left");
  assert.equal(guidance(vivaSessionReducer(state, { type: "state", value: "closing" })).timeCue, null);
  assert.equal(guidance(vivaSessionReducer(state, { type: "clock", elapsedSec: 330 })).timeCue, null);
  assert.equal(guidance(vivaSessionReducer(state, { type: "clock", elapsedSec: 660 })).timeCue, null);
});

test("missing or invalid notice timing still allows ready and uses the legacy cue", () => {
  const ready = { type: "ready", resumed: true, elapsedSec: 660, topicIndex: 1, topicCount: 3 } as const;
  for (const closingNotice of [undefined, null, { startSec: -1, softCloseSec: 330 },
    { startSec: 330, softCloseSec: 330 }, { startSec: 270, softCloseSec: "330" }]) {
    const frame = parseVivaFrame(JSON.stringify({ ...ready, closingNotice }));
    assert.deepEqual(frame, ready);
    assert(frame);
    assert.equal(guidance(vivaSessionReducer(initialVivaSession, frame)).timeCue, "About one minute left");
  }
});

test("each phase gives the floor to one side and has its own words", () => {
  for (const phase of phases) {
    const [status, turn] = phaseCases[phase];
    assert.deepEqual(livePresentation(phase, phase === "examiner", phase === "listening"), { status, turn }, phase);
  }
});

test("the floor follows what is heard, and a clip still loading gives it to nobody", () => {
  const waiting = { status: "One moment", turn: "think" };
  assert.deepEqual(livePresentation("examiner", false, false), waiting);
  assert.deepEqual(livePresentation("listening", false, false), waiting);
  for (const phase of ["closing", "thinking", "listening"] as const) {
    assert.deepEqual(livePresentation(phase, true, false), { status: "Examiner is speaking", turn: "examiner" });
  }
});

test("topic progress displays a zero-based index as a student-facing number", () => {
  assert.equal(topicProgressLabel(2, 5), "Topic 3 of 5");
  assert.equal(topicProgressLabel(0, 0), null);
  assert.equal(topicProgressLabel(5, 5), null);
});

test("each end reason has student-facing text", () => {
  for (const reason of reasons) {
    const [title, detail, done] = endCases[reason];
    assert.deepEqual(interviewEnding(reason), { title, detail, done }, reason);
  }
  assert.deepEqual(interviewEnding(null), interviewEnding("completed"));
  assert.equal(interviewEnding("completed", 372, 5).detail, `You talked for 6 minutes. ${sent}`);
  assert.equal(interviewEnding("left", 20, 5).detail, sent);
});

test("an interview that stopped because nobody could hear the student says so", () => {
  for (const [code, cause] of [["LISTENING_OUT_OF_CREDITS", /run out of credits/], ["LISTENING_UNAVAILABLE", /stopped working/]] as const) {
    const { title, detail, done } = interviewEnding("failed", 60, 5, code);
    assert.deepEqual([title, done], ["The interview had to stop", false]);
    assert.match(detail, cause);
    assert.match(detail, /answers so far are saved.*Tell your teacher/);
  }
  assert.deepEqual(interviewEnding("failed", 60, 5, "OTHER"), interviewEnding("failed"));
  assert.deepEqual(interviewEnding("time", 60, 5, "LISTENING_UNAVAILABLE"), interviewEnding("time", 60, 5));
});

test("student status, topic, and completion copy omit correctness and grading language", () => {
  const copy = [
    ...phases.flatMap(phase => [false, true].flatMap(isPlaying =>
      [false, true].map(showYourTurn => livePresentation(phase, isPlaying, showYourTurn).status))),
    ...[null, ...reasons].flatMap(reason => [interviewEnding(reason, 372, 5).title, interviewEnding(reason, 372, 5).detail]),
    topicProgressLabel(2, 5) ?? "",
  ];
  for (const line of copy) assert.doesNotMatch(line, /correct|wrong|score|marks/i);
});

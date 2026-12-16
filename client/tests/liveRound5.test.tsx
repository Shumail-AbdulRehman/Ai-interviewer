import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { initialVivaSession, vivaSessionFlags, type VivaSessionState } from "@/lib/vivaSessionReducer";
import { LiveInterviewScreen } from "@/pages/student/LiveInterview";
import { textOf } from "./support/render";

const noop = () => {};
function screen(overrides: Partial<VivaSessionState> = {}) {
  const state: VivaSessionState = {
    ...initialVivaSession, phase: "listening", questionId: "opener", question: "What does a hash do?", questionFinal: true, topicIndex: 1, topicCount: 5, ...overrides,
  };
  const voice = { ...state, ...vivaSessionFlags(state), requestRepeat: noop, requestTime: noop, leave: noop };
  return renderToStaticMarkup(<MemoryRouter><LiveInterviewScreen title="Hash tables" voice={voice} onRetry={noop} /></MemoryRouter>);
}
const turn = (html: string) => html.match(/data-turn="(\w+)"/)?.[1];
const half = (html: string, name: string) => textOf(html.match(new RegExp(`<section[^>]*aria-label="${name}".*?</section>`))?.[0] ?? "");
const buttons = (html: string) => ["Repeat question", "I need a moment"].map(label => !new RegExp(`<button[^>]*disabled=""[^>]*>(?:<svg.*?</svg>)?${label}`).test(html));

test("the examiner has the floor while a question plays", () => {
  const html = screen({ phase: "examiner", isPlaying: true });
  assert.equal(turn(html), "examiner");
  assert.match(half(html, "Examiner"), /^Examiner is speaking What does a hash do\?/);
  assert.match(html, /role="status"[^>]*>Examiner is speaking</);
  assert.deepEqual(buttons(html), [false, false]);
});

test("the student has the floor on their turn, with their words as they speak", () => {
  const silent = screen();
  assert.equal(turn(silent), "you");
  assert.match(half(silent, "You"), /^Your turn Just talk\. I can tell when you’ve finished\./);
  assert.deepEqual(buttons(silent), [true, true]);
  const html = screen({ caption: "یہ cache ہے", micLevel: 2 });
  assert.match(half(html, "You"), /^Your turn listening/);
  assert.match(html, /aria-label="Microphone level"[^>]*aria-valuenow="2"/);
  assert.match(html, /<span lang="ur">یہ<\/span> cache <span lang="ur">ہے<\/span>/);
});

test("nobody has the floor while the examiner thinks or a clip is still loading", () => {
  const thinking = screen({ phase: "thinking", caption: "It picks a slot." });
  assert.equal(turn(thinking), "think");
  assert.match(half(thinking, "Examiner"), /^Examiner is thinking about your answer/);
  assert.match(half(thinking, "You"), /^You It picks a slot\./);
  assert.equal(turn(screen({ audioPending: true })), "think");
  for (const html of [thinking, screen({ audioPending: true })]) assert.deepEqual(buttons(html), [false, false]);
});

test("what the student asked for is confirmed on their side", () => {
  assert.match(half(screen({ action: "grant_time" }), "You"), /^Your turn Extra time added\. Take your time\./);
});

test("the question is read out once it is complete, and long questions get smaller", () => {
  const live = (html: string) => textOf(html.match(/<div aria-live="polite".*?<\/div>/)?.[0] ?? "");
  assert.equal(live(screen()), "What does a hash do?");
  assert.equal(live(screen({ questionFinal: false })), "");
  assert.match(screen({ question: "Why ".repeat(40) }), /class="q long"/);
  assert.match(screen(), /class="q"/);
});

test("progress, the topic bar and the last minute", () => {
  const html = screen();
  assert.match(textOf(html), /Topic 2 of 5/);
  assert.equal(html.match(/<span class="seg5".*?<\/span>/)?.[0].replace(/<\/?span[^>]*>/g, ""), '<i class="d"></i><i class="n"></i><i></i><i></i><i></i>');
  const closingNotice = { startSec: 270, softCloseSec: 330 };
  const cue = (state: Partial<VivaSessionState>) => /About one minute left/.test(screen({ closingNotice, ...state }));
  assert.deepEqual([269, 270, 329, 330].map(elapsedSec => cue({ elapsedSec })), [false, true, true, false]);
  assert.equal(cue({ elapsedSec: 300, phase: "closing" }), false);
});

test("a lost connection keeps the question on screen and says nothing is lost", () => {
  const html = screen({ phase: "reconnecting" });
  assert.equal(turn(html), "think");
  assert.match(half(html, "Examiner"), /Reconnecting\. Your interview is saved\. What does a hash do\?/);
  assert.doesNotMatch(html, /Repeat question/);
});

test("connecting, an error and each ending have their own screen without a mark", () => {
  assert.match(textOf(screen({ phase: "connecting", topicCount: 0 })), /Connecting to your interview…/);
  const error = screen({ phase: "error" });
  assert.match(textOf(error), /The interview could not continue.*Nothing you said is lost\..*Try again Back to your interviews/);
  for (const [endReason, title] of [["completed", "You’re done"], ["left", "You’re done"], ["time", "Time is up"], ["failed", "The interview was interrupted"]] as const) {
    const html = screen({ phase: "ended", endReason, elapsedSec: 372 });
    assert.match(textOf(html), new RegExp(`^${title}`));
    assert.match(html, /href="\/student"[^>]*>Back to your interviews/);
    assert.doesNotMatch(textOf(html), /score|\bmarks?\b|\/ ?10|correct|wrong/i);
  }
});

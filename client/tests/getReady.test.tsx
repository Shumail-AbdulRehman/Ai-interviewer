import assert from "node:assert/strict";
import test from "node:test";
import { liveEntry } from "@/lib/liveEntry";
import { levelBars, microphoneHelp, setupReady, type MicrophoneState } from "@/lib/setupModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";
import type { StudentInterviewCard } from "@/lib/vivaTypes";
import GetReady from "@/pages/student/GetReady";
import { card } from "./support/courses";
import { renderPage, textOf } from "./support/render";

const soon = new Date(Date.now() + 3_600_000).toISOString();
const past = new Date(Date.now() - 3_600_000).toISOString();
const page = (item?: StudentInterviewCard | Error) => renderPage({
  path: vivaPaths.getReady, at: vivaRoutes.getReady("a1"), element: <GetReady />,
  data: [[vivaKeys.studentInterviews(), item instanceof Error ? item : item ? [item] : []]],
});
const interview = (state: StudentInterviewCard["state"], overrides: Partial<StudentInterviewCard> = {}) => ({ ...card("a1", state, { closesAt: soon, ...overrides }) });

test("Start needs both checks", () => {
  for (const state of ["idle", "checking", "listening", "blocked", "unavailable", "lost"] satisfies MicrophoneState[]) assert.equal(setupReady(state, true), false, state);
  assert.equal(setupReady("heard", false), false);
  assert.equal(setupReady("heard", true), true);
});

test("each microphone problem has its own message, with steps for the browser in use", () => {
  const titles = (["blocked", "unavailable", "lost"] as const).map(state => microphoneHelp(state, "Chrome/140")?.title);
  assert.equal(new Set(titles).size, 3);
  const steps = ["Firefox/140", "Chrome/140 Safari/537", "Version/18 Safari/605", "Other"].map(agent => microphoneHelp("blocked", agent)?.text);
  assert.equal(new Set(steps).size, 4);
  for (const state of ["idle", "checking", "listening", "heard"] as const) assert.equal(microphoneHelp(state, "Chrome"), null);
});

test("the level meter rests low and grows with the voice", () => {
  assert.ok(levelBars(0).every(height => height === .16));
  assert.ok(Math.max(...levelBars(3)) === 1 && Math.max(...levelBars(1)) < .34);
});

test("an open interview shows both checks, how it goes, and a Start that is still off", () => {
  const html = page(interview("open"));
  assert.match(html, /<button[^>]*disabled=""[^>]*>Start interview<\/button>/);
  const text = textOf(html);
  assert.match(text, /Check your sound first Then you’ll start a1 \..*Microphone , not checked yet.*Speaker or headphones , not checked yet.*You have one attempt/);
  assert.match(text, /How it goes You talk, it listens/);
  assert.match(text, /It takes up to 15 minutes Most are shorter\./);
  assert.match(text, /Question not clear\? Just say so, in your own words and language\./);
});

test("an interview that cannot be started says why and offers no Start", () => {
  const cases = [
    [interview("done", { durationSec: 300 }), "You already took this one"], [interview("preparing", { opensAt: null }), "It is not open yet"],
    [interview("open", { closesAt: past }), "This interview has closed"], [interview("closed"), "This interview has closed"],
    [undefined, "This interview could not be opened"], [new Error("offline"), "This interview could not be opened"],
  ] as const;
  for (const [item, title] of cases) {
    const html = page(item);
    assert.ok(textOf(html).includes(title), title);
    assert.doesNotMatch(html, /Start interview/);
  }
});

test("an interview already running goes back in without a new sound check", () => {
  const html = page(interview("in_progress", { rejoinUntil: soon }));
  assert.match(html, /href="\/student\/interviews\/a1\/live"[^>]*>Rejoin/);
  assert.doesNotMatch(html, /Microphone/);
});

test("the live address only opens after a click and a sound check, or to rejoin", () => {
  const now = Date.now();
  const entry = (item: StudentInterviewCard | undefined, checked: boolean, clicked: boolean) => liveEntry({ card: item, checked, clicked, now });
  assert.equal(entry(interview("open"), true, true), "start");
  assert.equal(entry(interview("open"), false, true), "check");
  assert.equal(entry(interview("open"), true, false), "check");
  assert.equal(entry(interview("in_progress", { rejoinUntil: soon }), false, true), "start");
  assert.equal(entry(interview("in_progress", { rejoinUntil: soon }), true, false), "ask");
  assert.equal(entry(interview("in_progress", { rejoinUntil: past }), false, true), "check");
  assert.equal(entry(undefined, false, true), "check");
});

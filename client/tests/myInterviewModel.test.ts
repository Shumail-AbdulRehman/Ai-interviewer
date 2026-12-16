import assert from "node:assert/strict";
import { test } from "node:test";
import {
  interviewBoundary,
  interviewButton,
  interviewCountdown,
  nextInterview,
} from "../src/lib/myInterviewModel.ts";
import type { StudentInterviewCard } from "../src/lib/vivaTypes.ts";

const now = Date.parse("2026-12-10T10:00:00Z");

function card(state: StudentInterviewCard["state"], overrides: Partial<StudentInterviewCard> = {}): StudentInterviewCard {
  return {
    assignment: { id: state, title: "Hash tables", course: "Data Structures", classroomId: "c1" },
    slotStartsAt: "2026-12-10T10:24:00Z",
    opensAt: "2026-12-10T10:19:00Z",
    closesAt: "2026-12-10T10:39:00Z",
    state,
    isRetake: state === "retake_open",
    durationSec: null,
    ...overrides,
  };
}

test("joinable interviews take priority over an earlier upcoming interview", () => {
  const upcoming = card("preparing", { slotStartsAt: "2026-12-10T10:10:00Z" });
  for (const state of ["open", "in_progress", "retake_open"] as const) {
    const joinable = card(state);
    assert.equal(nextInterview([upcoming, joinable]), joinable);
  }
});

test("the next interview is the soonest upcoming when none can be joined", () => {
  const later = card("preparing", { slotStartsAt: "2026-12-11T10:24:00Z" });
  const sooner = card("preparing");
  const cards = Object.freeze([card("done"), later, sooner, card("closed")]);

  assert.equal(nextInterview(cards), sooner);
  assert.equal(nextInterview([card("done"), card("closed")]), undefined);
  assert.equal(nextInterview([]), undefined);
});

test("the countdown measures time until the window opens", () => {
  assert.equal(interviewCountdown(card("preparing", { opensAt: "2026-12-10T12:14:00Z" }), now), "Opens in 2 h 14 min");
  assert.equal(interviewCountdown(card("preparing", { opensAt: "2026-12-10T10:45:00Z" }), now), "Opens in 45 min");
  assert.equal(interviewCountdown(card("preparing", { opensAt: "2026-12-10T11:00:00Z" }), now), "Opens in 1 h");
  assert.equal(interviewCountdown(card("preparing", { opensAt: "2026-12-10T10:00:01Z" }), now), "Opens in 1 min");
  assert.equal(interviewCountdown(card("preparing"), Date.parse(card("preparing").opensAt!)), "Opening soon");
});

test("an open card shows its local closing time until the exclusive closing boundary", () => {
  const open = card("open");
  const closes = new Date(open.closesAt);
  const localClosingTime = closes.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  assert.equal(interviewCountdown(open, Date.parse(open.opensAt!)), `Open now, closes at ${localClosingTime}`);
  assert.equal(interviewCountdown(open, closes.getTime()), "Join window closed");
  assert.equal(interviewBoundary(card("preparing")), Date.parse(open.opensAt!));
  assert.equal(interviewBoundary(open), closes.getTime());
});

test("the button offers Join and Rejoin only for eligible states before closing", () => {
  const inWindow = Date.parse("2026-12-10T10:24:00Z");
  assert.deepEqual(interviewButton(card("open"), inWindow), { label: "Join interview", disabled: false });
  assert.deepEqual(interviewButton(card("in_progress"), inWindow), { label: "Rejoin", disabled: false });
  for (const state of ["preparing", "done", "closed"] as const) {
    assert.deepEqual(interviewButton(card(state), inWindow), { label: "Join interview", disabled: true });
  }
  assert.equal(interviewButton(card("in_progress"), Date.parse(card("open").closesAt)).disabled, true);
});

test("Rejoin stays available after slot close and expires at the attempt deadline", () => {
  const rejoinUntil = "2026-12-10T10:41:00Z";
  const rejoin = card("in_progress", { rejoinUntil });
  const boundary = Date.parse(rejoinUntil);
  const localBoundary = new Date(boundary).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  assert.equal(interviewBoundary(rejoin), boundary);
  assert.equal(nextInterview([card("preparing"), rejoin]), rejoin);
  for (const time of [Date.parse(rejoin.closesAt), boundary - 1]) {
    assert.deepEqual(interviewButton(rejoin, time), { label: "Rejoin", disabled: false });
    assert.equal(interviewCountdown(rejoin, time), `Rejoin by ${localBoundary}`);
  }
  for (const time of [boundary, boundary + 1]) {
    assert.deepEqual(interviewButton(rejoin, time), { label: "Rejoin", disabled: true });
    assert.equal(interviewCountdown(rejoin, time), "Rejoin window closed");
  }
});

test("the attempt deadline can disable Rejoin while first-time admission is still open", () => {
  const rejoinUntil = "2026-12-10T10:34:00Z";
  const boundary = Date.parse(rejoinUntil);
  const rejoin = card("in_progress", { rejoinUntil });
  assert.equal(interviewButton(rejoin, boundary - 1).disabled, false);
  assert.equal(interviewButton(rejoin, boundary).disabled, true);
  assert.equal(interviewButton(card("open", { rejoinUntil }), boundary).disabled, false);
});

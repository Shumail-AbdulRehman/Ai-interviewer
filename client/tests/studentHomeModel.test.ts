import assert from "node:assert/strict";
import test from "node:test";
import {
  canStart, comingUp, courseInterviews, filterOptions, firstNameOf, heroCard, homeLead, interviewLengths, progressByCourse, progressOf, rowText, shownInterviews, stepOf,
} from "../src/lib/studentHomeModel.ts";
import { card } from "./support/courses.ts";

const now = Date.parse("2026-12-15T10:00:00Z");
const zone = "Asia/Karachi";
const os = { id: "Threads", title: "Threads", course: "Operating Systems", classroomId: "c2" };
const trees = card("Trees", "open");
const sooner = card("Threads", "open", { assignment: os, closesAt: "2026-12-16T18:59:00Z" });
const waiting = card("Heaps", "preparing", { opensAt: null });
const done = card("Arrays", "done", { durationSec: 290, closesAt: "2026-10-01T10:00:00Z" });
const later = card("Lists", "done", { durationSec: 20, closesAt: "2026-11-01T10:00:00Z" });
const missed = card("Graphs", "closed", { closesAt: "2026-11-10T10:00:00Z" });
const all = [done, missed, waiting, trees, later, sooner];

test("each interview is finished, open, waiting or missed, and an open one that has just closed is missed", () => {
  assert.deepEqual(all.map(item => stepOf(item, now)), ["done", "missed", "waiting", "open", "done", "open"]);
  const closing = Date.parse(trees.closesAt);
  assert.equal(canStart(trees, closing - 1), true);
  assert.equal(canStart(trees, closing), false);
  assert.equal(stepOf(trees, closing), "missed");
  assert.equal(canStart(card("Rejoin", "in_progress", { rejoinUntil: "2026-12-15T10:05:00Z" }), now), true);
  assert.equal(canStart(card("Rejoin", "in_progress", { rejoinUntil: "2026-12-15T09:59:00Z" }), now), false);
});

test("the big card is the open interview that closes first, or nothing", () => {
  assert.equal(heroCard(all, now), sooner);
  assert.equal(heroCard([waiting, done, missed], now), undefined);
});

test("the line under the greeting counts open interviews and the time left", () => {
  assert.equal(homeLead(all, now), "You have 2 interviews open. The next one closes in 1 day.");
  assert.equal(homeLead([trees], now), "You have 1 interview open. It closes in 3 days.");
  assert.equal(homeLead([card("Soon", "open", { closesAt: "2026-12-15T10:01:30Z" })], now), "You have 1 interview open. It closes in 1 minute.");
  assert.equal(homeLead([waiting, done], now), "Nothing is open right now. Your next interview is on its way.");
  assert.equal(homeLead([done], now), "Nothing is open right now.");
});

test("progress counts every step, for all courses and for each one", () => {
  const { steps, done: finished, total, label } = progressOf(all, now);
  assert.deepEqual(steps, ["done", "done", "open", "open", "waiting", "missed"]);
  assert.deepEqual([finished, total, label], [2, 6, "2 finished, 2 open, 1 missed, 1 not open yet"]);
  assert.deepEqual(progressByCourse(all, now).map(({ id, name, total }) => [id, name, total]), [["c1", "Data Structures", 5], ["c2", "Operating Systems", 1]]);
  assert.equal(progressOf([], now).label, "0 finished");
});

test("bars run from today to the deadline's day in the student's time zone", () => {
  const late = card("Late", "open", { closesAt: "2026-12-16T20:00:00Z" }); // 1 am on the 17th in Karachi
  const far = card("Far", "open", { closesAt: "2027-02-01T10:00:00Z" });
  const { days, bars } = comingUp([far, trees, late, done, waiting], now, zone);
  assert.equal(days.length, 10);
  assert.deepEqual([days[0].key, days.filter(day => day.weekend).map(({ day }) => day)], ["2026-12-15", [19, 20]]);
  assert.deepEqual(bars.map(({ id, span }) => [id, span]), [["Late", 3], ["Trees", 4], ["Far", 10]]);
  assert.equal(comingUp([card("Today", "open", { closesAt: "2026-12-15T11:00:00Z" })], now, zone).bars[0].span, 1);
});

test("interview lengths are whole minutes of finished interviews, oldest first", () => {
  assert.deepEqual(interviewLengths(all).map(({ title, minutes }) => [title, minutes]), [["Arrays", 5], ["Lists", 1]]);
  assert.deepEqual(interviewLengths(all, 1).map(({ title }) => title), ["Lists"]);
  assert.deepEqual(interviewLengths([card("Unknown", "done")]), []);
});

test("the list puts what can be done first, then what is coming, then the newest past interview", () => {
  const titles = (filter: Parameters<typeof shownInterviews>[1]) => shownInterviews(all, filter, now).map(({ assignment }) => assignment.title);
  assert.deepEqual(titles("all"), ["Threads", "Trees", "Heaps", "Graphs", "Lists", "Arrays"]);
  assert.deepEqual(titles("open"), ["Threads", "Trees"]);
  assert.deepEqual(titles("past"), ["Graphs", "Lists", "Arrays"]);
  assert.deepEqual(filterOptions(all, now).map(({ count }) => count), [6, 2, 3]);
});

test("each row says where things stand and what to do, and never shows a mark", () => {
  const rows = {
    open: rowText(trees, now), retake: rowText(card("R", "retake_open"), now), rejoin: rowText(card("J", "in_progress"), now), ended: rowText(card("E", "in_progress", { rejoinUntil: "2026-12-15T09:00:00Z" }), now),
    waiting: rowText(waiting, now), soon: rowText(card("S", "preparing", { opensAt: "2026-12-15T12:00:00Z" }), now), done: rowText(done, now), unknown: rowText(card("U", "done"), now), missed: rowText(missed, now),
  };
  assert.deepEqual(Object.entries(rows).map(([key, { status, action }]) => [key, status ?? action]), [
    ["open", "Get ready"], ["retake", "Start retake"], ["rejoin", "Rejoin"], ["ended", "Closed"], ["waiting", "Not open yet"], ["soon", "Not open yet"],
    ["done", "Sent to teacher"], ["unknown", "Sent to teacher"], ["missed", "Missed"],
  ]);
  assert.match(rows.retake.detail, /^Your teacher gave you a retake\. Open until /);
  assert.equal(rows.soon.detail, "Opens in 2 h");
  assert.equal(rows.done.detail, "Took 5 min");
  assert.match(rows.missed.detail, /^Closed 10 Nov\./);
  assert.doesNotMatch(JSON.stringify([rows, homeLead(all, now), progressOf(all, now)]), /score|\bmarks?\b|grade|\/ ?10|feedback/i);
});

test("a course shows only its own interviews", () => {
  assert.deepEqual(courseInterviews(all, "c2"), [sooner]);
  assert.deepEqual(courseInterviews(all, "other"), []);
});

test("the greeting uses the first name when there is one", () => {
  assert.equal(firstNameOf("  Hamza  Raza "), "Hamza");
  assert.equal(firstNameOf(" "), null);
  assert.equal(firstNameOf(undefined), null);
});

import assert from "node:assert/strict";
import test from "node:test";
import { attentionText, joinRequestText, type AttentionItem } from "../src/lib/attentionModel.ts";
import { courseRow, courseTasks, courseTotals, isOpenAssignment } from "../src/lib/coursesModel.ts";
import { assignment, course } from "./support/courses.ts";

const item = (kind: AttentionItem["kind"], assignmentId: string, names: string[] = [], count = 1): AttentionItem => ({ kind, assignmentId, count, names, text: "" });

test("totals add up over every course", () => {
  const courses = [
    course("ds", { students: 41, assignments: [assignment("a", { inInterview: 2, toCheck: 1 }), assignment("b", { state: "finished", toCheck: 2 })] }),
    course("os", { students: 33, assignments: [assignment("c", { state: "preparing" }), assignment("d", { state: "failed" })] }),
    course("empty", { students: 0 }),
  ];
  assert.deepEqual(courseTotals(courses), { students: 74, open: 2, inInterview: 2, toCheck: 3 });
  assert.deepEqual(courseTotals([]), { students: 0, open: 0, inInterview: 0, toCheck: 0 });
  assert.deepEqual((["preparing", "scheduled", "open", "running", "finished", "failed"] as const).map(state => isOpenAssignment({ state })), [true, true, true, true, false, false]);
});

test("what needs the teacher is ordered by urgency over every course, with join requests last", () => {
  const ds = course("ds", { joinRequests: 2, assignments: [assignment("a", { title: "Trees" })], attention: [item("missed_deadline", "a"), item("ready", "a"), item("review", "a")] });
  const os = course("os", { assignments: [assignment("c")], attention: [item("prepare_failed", "c"), item("marking_failed", "gone")] });
  assert.deepEqual(courseTasks([ds, os]).map(task => task.type === "join" ? ["join", task.course.id, task.count] : [task.item.kind, task.course.id, task.title]), [
    ["review", "ds", "Trees"], ["marking_failed", "os", "Assignment"], ["prepare_failed", "os", "c"], ["missed_deadline", "ds", "Trees"], ["join", "ds", 2],
  ]);
});

test("a course row counts current interviews and reads its medians oldest first", () => {
  const row = courseRow({ assignments: [
    assignment("new", { taken: 3, participants: 10 }), assignment("soon", { state: "preparing", taken: 0, participants: 10 }),
    assignment("old", { state: "finished", median: 6.1, deadline: "2026-11-20T00:00:00Z" }), assignment("older", { state: "finished", median: 7, deadline: "2026-10-20T00:00:00Z" }),
  ] });
  assert.deepEqual(row, { open: 2, taken: 3, participants: 10, marks: [7, 6.1], latest: 6.1, lastClosed: "2026-11-20T00:00:00Z" });
});

test("a course with no assignment has an empty row", () => {
  assert.deepEqual(courseRow({ assignments: [] }), { open: 0, taken: 0, participants: 0, marks: [], latest: null, lastClosed: null });
});

test("each thing to do says what happened, where, and what the button does", () => {
  assert.deepEqual(attentionText(item("missed_deadline", "a", ["Bilal", "Sara"], 2), "Trees"), { lead: "students missed the deadline", detail: "Trees. Bilal and Sara", action: "Give retake" });
  assert.equal(attentionText(item("missed_deadline", "a", ["A", "B", "C", "D", "E"], 5), "Trees").detail, "Trees. A, B, C and 2 more");
  assert.deepEqual(attentionText(item("review", "a"), "Trees"), { lead: "mark to check", detail: "Trees. The examiner was less sure about this one.", action: "Check mark" });
  assert.equal(attentionText(item("review", "a", [], 3), "Trees").action, "Check marks");
  assert.equal(attentionText(item("marking_failed", "a"), "Trees").action, "Mark again");
  assert.equal(attentionText(item("prepare_failed", "a"), "Trees").action, "See why");
  assert.equal(joinRequestText(1), "1 student asked to join");
});

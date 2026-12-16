import assert from "node:assert/strict";
import test from "node:test";
import { averageMark, courseMarksCsv, latestIsLow, markCell, shownStudents } from "../src/lib/studentsModel.ts";
import { mark, student, titled } from "./support/courses.ts";

const aisha = student("Aisha", [mark("Arrays", 8), mark("Trees", 4)]);
const bilal = student("Bilal", [mark("Arrays", 3), mark("Trees", null)]);
const dania = student("Dania", [mark("Arrays", 2), mark("Trees", 5)]);
const empty = student("Empty", []);

test("an average uses only real marks, and a mark of zero counts", () => {
  assert.equal(averageMark(aisha), 6);
  assert.equal(averageMark(bilal), 3);
  assert.equal(averageMark(student("Zero", [mark("Arrays", 0), mark("Trees", 5)])), 2.5);
  assert.equal(averageMark(empty), null);
});

test("the filter looks at the latest mark, not at missed assignments or older marks", () => {
  assert.deepEqual([aisha, bilal, dania, empty].map(latestIsLow), [true, true, false, false]);
  assert.deepEqual(shownStudents([aisha, bilal, dania, empty], "low", "").map(({ name }) => name), ["Aisha", "Bilal"]);
});

test("search finds a student by name or email", () => {
  assert.deepEqual(shownStudents([aisha, bilal, dania], "all", " BIL ").map(({ name }) => name), ["Bilal"]);
  assert.equal(shownStudents([aisha, bilal, dania], "all", "@example.test").length, 3);
  assert.deepEqual(shownStudents([aisha, bilal, dania], "low", "dania"), []);
});

test("a cell shows the mark, or why there is none", () => {
  assert.deepEqual(markCell(mark("a", 8)), { text: "8.0", tone: "hi" });
  assert.deepEqual(markCell(mark("a", 7.9)), { text: "7.9", tone: "" });
  assert.deepEqual(markCell(mark("a", 5)), { text: "5.0", tone: "" });
  assert.deepEqual(markCell(mark("a", 4.9)), { text: "4.9", tone: "lo" });
  const words = { missed_deadline: "Missed", not_taken: "Not yet", in_interview: "Now", marking: "Marking", marking_failed: "Not marked", retake_open: "Retake" } as const;
  for (const [status, text] of Object.entries(words)) assert.deepEqual(markCell(mark("a", null, status as keyof typeof words)), { text, tone: "na" });
  assert.equal(markCell(undefined).text, "Not added");
});

test("the exported file keeps columns in order, leaves gaps empty and cannot run as a formula", () => {
  const csv = courseMarksCsv({ assignments: titled("Arrays", 'Trees, "part 2"'), students: [
    student("=SUM(A1)", [mark("Arrays", 8)]), student("O\"Neil", [mark('Trees, "part 2"', 5.25)]), empty,
  ] }).split("\r\n");
  assert.deepEqual(csv, [
    '"Student","Email","Arrays","Trees, ""part 2""","Average"',
    '"\'=SUM(A1)","\'=sum(a1)@example.test",8.0,,8.0',
    '"O""Neil","o""neil@example.test",,5.3,5.3',
    '"Empty","empty@example.test",,,',
  ]);
});

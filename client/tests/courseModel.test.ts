import assert from "node:assert/strict";
import test from "node:test";
import { hardestTopics, marksLine, studentsToHelp } from "../src/lib/courseModel.ts";
import type { TeacherCourse } from "../src/lib/courseTypes.ts";
import { mark, student, titled } from "./support/courses.ts";

const assignments = titled("Arrays", "Lists", "Trees");

test("students to help have a latest mark below 5, lowest first, with the reason", () => {
  const students = [
    student("Falling", [mark("Arrays", 8), mark("Lists", 6), mark("Trees", 4.5)]),
    student("Rising", [mark("Arrays", 2), mark("Lists", 3.5)]),
    student("Absent", [mark("Arrays", 4), mark("Lists", null), mark("Trees", null, "not_taken")]),
    student("Recovered", [mark("Arrays", 1), mark("Trees", 5)]),
    student("New", [mark("Trees", 0)]),
    student("Unmarked", [mark("Trees", null)]),
  ];
  assert.deepEqual(studentsToHelp({ students, assignments }).map(({ name, latest, note, attemptId }) => [name, latest, note, attemptId]), [
    ["New", 0, "First interview", "Trees-attempt"], ["Rising", 3.5, "Up from 2.0", "Lists-attempt"],
    ["Absent", 4, "Missed Lists", "Arrays-attempt"], ["Falling", 4.5, "Down from 8.0", "Trees-attempt"],
  ]);
  assert.equal(studentsToHelp({ students, assignments }, 2).length, 2);
  assert.deepEqual(studentsToHelp({ students: [], assignments }), []);
});

test("the hardest topics rank by share and ignore a topic that only one or two students were asked about", () => {
  const topic = (id: string, notUnderstood: number, assessed: number): TeacherCourse["topics"][number] => ({ id, name: id, assignmentId: "a", assignmentTitle: "Trees", notUnderstood, assessed });
  const ranked = hardestTopics([topic("half", 5, 10), topic("most", 8, 10), topic("thin", 2, 2), topic("fine", 0, 30), topic("bigger half", 20, 40)]);
  assert.deepEqual(ranked.map(({ id, percent }) => [id, percent]), [["most", 80], ["bigger half", 50], ["half", 50]]);
});

test("the marks line leaves out assignments without marks", () => {
  const [first, second] = titled("Arrays", "Trees");
  assert.deepEqual(marksLine([{ ...first, median: 6, middleHalf: { low: 5, high: 7 } }, second]), [{ id: "Arrays", title: "Arrays", median: 6, low: 5, high: 7 }]);
});

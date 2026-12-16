import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { matchPath } from "react-router-dom";
import { courseFromSearch, courseSearch, legacyVivaRedirect, roleHome, vivaPaths, vivaRoutes } from "../src/lib/vivaRoutes.ts";
import { vivaKeys } from "../src/lib/vivaQueryKeys.ts";

test("every new address is built and read back, including an id with a slash", () => {
  const id = "a/b";
  const pairs = [
    [vivaPaths.course, vivaRoutes.course(id), "/teacher/courses/a%2Fb"], [vivaPaths.courseAssignments, vivaRoutes.courseAssignments(id), "/teacher/courses/a%2Fb/assignments"],
    [vivaPaths.courseStudents, vivaRoutes.courseStudents(id), "/teacher/courses/a%2Fb/students"], [vivaPaths.studentCourse, vivaRoutes.studentCourse(id), "/student/courses/a%2Fb"],
    [vivaPaths.getReady, vivaRoutes.getReady(id), "/student/interviews/a%2Fb/ready"], [vivaPaths.liveInterview, vivaRoutes.liveInterview(id), "/student/interviews/a%2Fb/live"],
  ];
  for (const [path, url, expected] of pairs) {
    assert.equal(url, expected);
    assert.equal(Object.values(matchPath(path, url)?.params ?? {})[0], id, path);
  }
  assert.equal(vivaRoutes.joinCourse(), "/student/join");
});

test("the course travels in the query of an assignment address", () => {
  assert.equal(courseSearch("c/1"), "?classroomId=c%2F1");
  assert.equal(courseSearch("c1", { filter: "not_taken" }), "?classroomId=c1&filter=not_taken");
  assert.equal(courseFromSearch("?classroomId=c%2F1"), "/teacher/courses/c%2F1");
  assert.equal(courseFromSearch("?other=1"), undefined);
});

test("older addresses still lead to the right page", () => {
  assert.equal(roleHome("TEACHER", "?classroomId=c1"), "/teacher/courses/c1");
  assert.equal(legacyVivaRedirect("TEACHER", { pathname: "/classrooms/c1" }), "/teacher/courses/c1");
  assert.equal(legacyVivaRedirect("TEACHER", { pathname: "/classrooms/c1/roster", search: "?classroomId=c1" }), "/teacher/courses/c1/students");
  assert.equal(legacyVivaRedirect("STUDENT", { pathname: "/student/assignments/a1" }), "/student");
});

test("the fixed address New course is matched before an older course address", () => {
  const main = readFileSync(new URL("../src/main.tsx", import.meta.url), "utf8");
  assert.ok(main.indexOf('path: "/classrooms/new"') < main.indexOf('legacyChildren("TEACHER"),'));
});

test("one refresh of the courses also refreshes each course's marks and overview", () => {
  for (const key of [vivaKeys.course("c1"), vivaKeys.home("c1")]) assert.deepEqual(key.slice(0, vivaKeys.courses().length), vivaKeys.courses());
  assert.notDeepEqual(vivaKeys.course("c1"), vivaKeys.home("c1"));
});

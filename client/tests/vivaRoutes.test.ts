import assert from "node:assert/strict";
import test from "node:test";
import { legacyVivaRedirect, legacyVivaRoutes, roleHome, vivaRoutes } from "../src/lib/vivaRoutes.ts";

test("Viva route builders produce every canonical path", () => {
  assert.equal(vivaRoutes.teacher(), "/teacher");
  assert.equal(vivaRoutes.newAssignment(), "/teacher/assignments/new");
  assert.equal(vivaRoutes.preparing("assignment-1"), "/teacher/assignments/assignment-1/preparing");
  assert.equal(vivaRoutes.assignment("assignment-1"), "/teacher/assignments/assignment-1");
  assert.equal(vivaRoutes.topics("assignment-1"), "/teacher/assignments/assignment-1/topics");
  assert.equal(vivaRoutes.report("attempt-1"), "/teacher/attempts/attempt-1");
  assert.equal(vivaRoutes.student(), "/student");
  assert.equal(vivaRoutes.liveInterview("assignment-1"), "/student/interviews/assignment-1/live");
});

test("route builders encode IDs as path segments and keep the course query", () => {
  assert.equal(
    vivaRoutes.topics("a/b #?", "?classroomId=course+1"),
    "/teacher/assignments/a%2Fb%20%23%3F/topics?classroomId=course+1",
  );
  assert.equal(vivaRoutes.liveInterview("a/b"), "/student/interviews/a%2Fb/live");
});

test("the default workspace is the signed-in user's role home", () => {
  assert.equal(roleHome("TEACHER"), "/teacher");
  assert.equal(roleHome("STUDENT"), "/student");
  assert.equal(roleHome("TEACHER", "?classroomId=course-1"), "/teacher/courses/course-1");
});

const oldPaths = {
  TEACHER: [
    ["/classrooms/course-1", "/teacher/courses/course-1"],
    ["/classrooms/course-1/roster", "/teacher/courses/course-1/students"],
    ["/classrooms/course-1/assignments/new", "/teacher/assignments/new?classroomId=course-1"],
    ["/assignments/assignment-1/edit", "/teacher/assignments/assignment-1"],
    ["/assignments/assignment-1/results", "/teacher/assignments/assignment-1"],
    ["/attempts/attempt-1", "/teacher/attempts/attempt-1"],
  ],
  STUDENT: [
    ["/student/assignments", "/student"],
    ["/student/assignments/assignment-1", "/student"],
    ["/student/attempts/attempt-1/result", "/student"],
    ["/student/interviews", "/student"],
    ["/student/interviews/attempt-1", "/student"],
  ],
};

for (const role of ["TEACHER", "STUDENT"] as const) {
  test(`every old ${role.toLowerCase()} route redirects to its Viva destination`, () => {
    assert.equal(legacyVivaRoutes[role].length, oldPaths[role].length);
    for (const [pathname, target] of oldPaths[role]) {
      assert.equal(legacyVivaRedirect(role, { pathname }), target, pathname);
    }
  });
}

test("legacy redirects preserve query and hash, and the old create path supplies the course", () => {
  assert.equal(legacyVivaRedirect("TEACHER", {
    pathname: "/assignments/a%2Fb/results",
    search: "?classroomId=course-1",
    hash: "#students",
  }), "/teacher/assignments/a%2Fb?classroomId=course-1#students");
  assert.equal(legacyVivaRedirect("TEACHER", {
    pathname: "/classrooms/my%20course/assignments/new",
    search: "?classroomId=previous&source=invite",
  }), "/teacher/assignments/new?classroomId=my+course&source=invite");
});

test("only legacy paths for the requested role are redirected", () => {
  assert.equal(legacyVivaRedirect("TEACHER", { pathname: "/student/assignments" }), undefined);
  assert.equal(legacyVivaRedirect("STUDENT", { pathname: "/attempts/attempt-1" }), undefined);
  assert.equal(legacyVivaRedirect("STUDENT", { pathname: "/student/interviews/assignment-1/live" }), undefined);
  assert.equal(legacyVivaRedirect("TEACHER", { pathname: "/teacher/assignments/assignment-1" }), undefined);
});

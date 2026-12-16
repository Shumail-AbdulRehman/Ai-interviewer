import assert from "node:assert/strict";
import test from "node:test";
import { Route } from "react-router-dom";
import { studentTerm, teacherCourses } from "../e2e/fixtures/courseData";
import AppShell from "@/layouts/AppShell";
import { courseLetters, courseTaskCount, initials, openInterviewCount, plural } from "@/lib/shellModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { classView, course, report } from "../e2e/fixtures/vivaData";
import { renderPage, textOf } from "./support/render";

const account = (accountRole: "TEACHER" | "STUDENT", overrides = {}) => [["me"], { data: { accountRole, email: "person@example.test", fullName: accountRole === "TEACHER" ? "Sana Malik" : "Hamza Raza", onboardingRequired: false, ...overrides } }] as const;
const memberships = [["classrooms"], { data: [{ role: "STUDENT", classroom: course }, { role: "STUDENT", classroom: { id: "c2", name: "Operating Systems", courseCode: null } }] }] as const;

function shell(at: string, data: Parameters<typeof renderPage>[0]["data"]) {
  return renderPage({ path: "/", at, element: <AppShell />, children: <Route path="*" element={<main>Page</main>} />, data });
}
const teacher = (at: string, extra: Parameters<typeof renderPage>[0]["data"] = []) => shell(at, [account("TEACHER"), [vivaKeys.courses(), teacherCourses(classView, true, 2)], ...extra]);
const student = (at: string) => shell(at, [account("STUDENT"), memberships, [vivaKeys.studentInterviews(), studentTerm]]);
const sidebar = (html: string) => html.match(/<aside.*?<\/aside>/)?.[0] ?? "";
const current = (html: string) => [...sidebar(html).matchAll(/<a[^>]*aria-current="(page|true)"[^>]*>(.*?)<\/a>/g)].map(([, kind, label]) => [kind, textOf(label)]);

test("All courses lists every course with its students and what needs the teacher", () => {
  const html = teacher("/teacher");
  assert.deepEqual(current(html), [["page", "All courses"]]);
  const text = textOf(sidebar(html));
  assert.match(text, /Data Structures CS-212 · 4 students 5 things need you/);
  assert.match(text, /Operating Systems CS-330 · 31 students/);
  assert.match(html, /href="\/classrooms\/new"/);
  assert.doesNotMatch(sidebar(html), /\/students"/);
});

test("the open course shows its three pages with counts and marks the one on screen", () => {
  for (const [at, label] of [["/teacher/courses/c1", "Overview"], ["/teacher/courses/c1/assignments", "Assignments 5"], ["/teacher/courses/c1/students", "Students 4"]]) {
    const html = teacher(at);
    assert.deepEqual(current(html), [["page", label]], at);
    for (const to of ["", "/assignments", "/students"]) assert.ok(sidebar(html).includes(`href="/teacher/courses/c1${to}"`), to);
    assert.doesNotMatch(sidebar(html), /href="\/teacher\/courses\/c2\//);
  }
});

test("assignment, preparation, topics and report pages keep their course open", () => {
  for (const at of ["/teacher/assignments/a1", "/teacher/assignments/a1/topics", "/teacher/assignments/a1/preparing", "/teacher/assignments/new", "/teacher/attempts/at1"]) {
    assert.deepEqual(current(teacher(`${at}?classroomId=c1`)), [["true", "Assignments 5"]], at);
  }
});

test("an address without the course finds it from what the page loads", () => {
  assert.deepEqual(current(teacher("/teacher/assignments/a1", [[vivaKeys.class("a1"), classView]])), [["true", "Assignments 5"]]);
  assert.deepEqual(current(teacher("/teacher/attempts/at1", [[vivaKeys.report("at1"), report], [vivaKeys.class("a1"), classView]])), [["true", "Assignments 5"]]);
  assert.deepEqual(current(teacher("/teacher/assignments/a1")), []);
});

test("a student sees their own courses with open interviews and never a teacher link", () => {
  const home = student("/student");
  assert.deepEqual(current(home), [["page", "Home"]]);
  assert.match(textOf(sidebar(home)), /Data Structures CS-212 · 1 open.*Operating Systems 1 open.*Join a course/);
  assert.deepEqual(current(student("/student/courses/c1")), [["page", "DS Data Structures CS-212 · 1 open"]]);
  for (const at of ["/student", "/student/courses/c1", "/student/join"]) assert.doesNotMatch(student(at), /href="\/(?:teacher|classrooms)/);
});

test("the interview and getting ready have nothing around them", () => {
  for (const at of ["/student/interviews/a1/ready", "/student/interviews/a1/live"]) assert.equal(student(at), "<main>Page</main>");
});

test("courses that cannot load say so and offer another try", () => {
  const html = shell("/teacher", [account("TEACHER"), [vivaKeys.courses(), new Error("offline")]]);
  assert.match(textOf(html), /Courses could not be loaded\. Try again/);
  assert.match(html, /<main>Page<\/main>/);
});

test("the small counts and letters are right", () => {
  assert.equal(courseTaskCount({ joinRequests: 2, attention: [{ kind: "ready", count: 1 }, { kind: "review", count: 3 }] as never }), 5);
  assert.equal(openInterviewCount(studentTerm, "c1"), 1);
  assert.deepEqual(["Data Structures", "Introduction to Programming", "Calculus", "C++ & Systems", "!"].map(courseLetters), ["DS", "IP", "CA", "CS", ""]);
  assert.deepEqual(["Ayesha", "  Ayesha   Siddiqui ", "Ayesha Noor Siddiqui", " "].map(initials), ["A", "AS", "AS", ""]);
  assert.deepEqual([plural(1, "student"), plural(0, "student")], ["1 student", "0 students"]);
});

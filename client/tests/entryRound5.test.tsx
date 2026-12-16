import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { matchPath } from "react-router-dom";
import { teacherCourse, teacherCourses } from "../e2e/fixtures/courseData";
import { classView } from "../e2e/fixtures/vivaData";
import { inviteCode } from "@/lib/inviteLink";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { legacyVivaRoutes, vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";
import JoinClassroom from "@/pages/JoinClassroom";
import RoleOnboarding from "@/pages/RoleOnboarding";
import SignIn from "@/pages/SignIn";
import SignUp from "@/pages/SignUp";
import JoinCourse from "@/pages/student/JoinCourse";
import ClassroomCreate from "@/pages/teacher/ClassroomCreate";
import ClassroomRoster from "@/pages/teacher/ClassroomRoster";
import { renderPage, textOf } from "./support/render";

const draw = (element: Parameters<typeof renderPage>[0]["element"], at = "/", path = at.split("?")[0], data: Parameters<typeof renderPage>[0]["data"] = []) => renderPage({ path, at, element, data });

test("an invite link or its code is understood, and anything else is not", () => {
  for (const text of ["https://viva.example/join/AB-12_cd", " /join/AB-12_cd ", "viva.example/join/AB-12_cd?utm=1", "https://viva.example/join/AB-12_cd/", "AB-12_cd"]) assert.equal(inviteCode(text), "AB-12_cd", text);
  assert.equal(inviteCode("https://viva.example/join/a%2Fb"), "a/b");
  for (const text of ["", "abc", "https://viva.example/login", "hello there", "https://viva.example/join/%E0%A4%A"]) assert.equal(inviteCode(text), null, text);
});

test("every address has a page", () => {
  const main = readFileSync(new URL("../src/main.tsx", import.meta.url), "utf8");
  for (const name of Object.keys(vivaPaths)) assert.match(main, new RegExp(`path: vivaPaths\\.${name},|index`), name);
  for (const path of ["/login", "/signup", "/auth/callback", "/onboarding", "/join/:classCode", "/classrooms/new"]) assert.ok(main.includes(`path: "${path}"`), path);
  assert.equal(legacyVivaRoutes.STUDENT.some(({ path }) => matchPath(path, vivaRoutes.joinCourse())), false);
});

test("sign in keeps where the person was going", () => {
  const html = draw(<SignIn />, "/login?returnTo=%2Fjoin%2Fexample");
  assert.match(html, /<h1[^>]*>Sign in<\/h1>/);
  assert.match(html, /type="email"[^>]*autoComplete="email"|autoComplete="email"[^>]*type="email"/i);
  assert.match(html, /autoComplete="current-password"/i);
  assert.match(textOf(html), /Continue with Google/);
  for (const role of ["student", "teacher"]) assert.ok(html.includes(`/signup?role=${role}&amp;returnTo=%2Fjoin%2Fexample`), role);
});

test("sign up names the account type and its password rule", () => {
  const html = draw(<SignUp />, "/signup?role=teacher");
  assert.match(textOf(html), /Create a teacher account.*At least 6 characters.*Sign up as a student/);
  assert.match(html, /minLength="6"/i);
  assert.match(textOf(draw(<SignUp />, "/signup")), /Create a student account/);
});

test("a new account picks its role before it can go on", () => {
  const html = draw(<RoleOnboarding />, "/onboarding", "/onboarding", [[["me"], { data: { onboardingRequired: true } }]]);
  assert.equal(html.match(/type="radio"/g)?.length, 2);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Continue/);
});

const invitation = (state: string, accountRole = "STUDENT") => textOf(draw(<JoinClassroom />, "/join/code", "/join/:classCode", [
  [["me"], { data: { accountRole } }], [["classroom-join-preview", "code"], { classroom: { name: "Data Structures", courseCode: "CS-212", description: "Arrays to graphs." }, state }],
]));

test("an invitation shows the course and only lets a student who is not in it ask to join", () => {
  assert.match(invitation("CAN_REQUEST"), /Data Structures CS-212 Arrays to graphs\. Your teacher approves each request\..*Up to 300 characters Ask to join/);
  assert.match(invitation("PENDING"), /Request sent\./);
  assert.match(invitation("ALREADY_MEMBER"), /already in this course/);
  assert.match(invitation("CAN_REQUEST", "TEACHER"), /Only student accounts can join a course/);
  for (const text of [invitation("PENDING"), invitation("ALREADY_MEMBER"), invitation("CAN_REQUEST", "TEACHER")]) assert.doesNotMatch(text, /Ask to join/);
});

test("joining and creating a course each ask for one clear thing", () => {
  assert.match(textOf(draw(<JoinCourse />)), /Join a course Your teacher sends you an invite link\. Invite link Find course/);
  const create = draw(<ClassroomCreate />);
  assert.match(textOf(create), /Course name Course code \(optional\).*Time zone.*Create course/);
  assert.match(create, /<select/);
});

const roster = (course: unknown) => draw(<ClassroomRoster />, vivaRoutes.courseStudents("c1"), vivaPaths.courseStudents, [[vivaKeys.course("c1"), course], [vivaKeys.courses(), teacherCourses(classView, true, 0)]]);

test("the Students page shows each mark as a link to its report, and can remove a student", () => {
  const data = teacherCourse(classView);
  const html = roster(data);
  assert.match(html, /<a[^>]*aria-label="Ayesha Khan, Hash tables and collision resolution: 4\.0"[^>]*href="\/teacher\/attempts\/at2\?classroomId=c1"/);
  const text = textOf(html);
  assert.match(text, /Hamza Raza bscs-22-041@example\.test 6\.5 6\.0 6\.5 5\.0 6\.5 6\.1/);
  assert.match(text, /More about Hamza Raza Remove from course/);
  assert.match(text, /Latest below 5 1/);
  assert.match(textOf(roster({ ...data, students: [] })), /No students yet Send them one link\. You approve each request\. Invite students/);
  assert.match(textOf(roster(new Error("Connection lost"))), /Connection lost.*Try again/);
});

test("a long course shows its first 50 students and counts the rest", () => {
  const data = teacherCourse(classView);
  const many = Array.from({ length: 60 }, (_, index) => ({ ...data.students[0], userId: `u${index}`, membershipId: `m${index}`, name: `Student ${index}` }));
  const html = roster({ ...data, students: many });
  assert.equal(html.match(/<tr>/g)?.length, 51);
  assert.match(textOf(html), /Showing 50 of 60 students Show more/);
});

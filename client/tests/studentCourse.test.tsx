import assert from "node:assert/strict";
import test from "node:test";
import { studentTerm } from "../e2e/fixtures/courseData";
import { course } from "../e2e/fixtures/vivaData";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";
import MyInterview from "@/pages/student/MyInterview";
import StudentCourse from "@/pages/student/StudentCourse";
import type { StudentInterviewCard } from "@/lib/vivaTypes";
import { renderPage, textOf } from "./support/render";

const account = [["me"], { data: { accountRole: "STUDENT", email: "h@example.test", fullName: "Hamza Raza", onboardingRequired: false } }] as const;
const courses = (...classrooms: object[]) => [["classrooms"], { data: classrooms.map(classroom => ({ role: "STUDENT", classroom })) }] as const;
const both = courses(course, { id: "c2", name: "Operating Systems", courseCode: "CS-330" });
const coursePage = (id: string, cards: StudentInterviewCard[] | Error = studentTerm) =>
  renderPage({ path: vivaPaths.studentCourse, at: vivaRoutes.studentCourse(id), element: <StudentCourse />, data: [account, both, [vivaKeys.studentInterviews(), cards]] });
const homePage = (cards: StudentInterviewCard[] | Error, joined: ReturnType<typeof courses> = both) =>
  renderPage({ path: vivaPaths.student, at: vivaRoutes.student(), element: <MyInterview />, data: [account, joined, [vivaKeys.studentInterviews(), cards]] });

test("a course shows only its own interviews and progress", () => {
  const text = textOf(coursePage("c2"));
  for (const title of ["Process scheduling", "Threads", "Memory paging"]) assert.ok(text.includes(title), title);
  for (const title of ["Hash tables", "Binary trees", "Linked lists", "Heaps"]) assert.ok(!text.includes(title), title);
  assert.match(text, /Your progress 1 of 3/);
  assert.match(coursePage("c2"), /href="\/student\/interviews\/o1\/ready"[^>]*>Get ready/);
});

test("a course without interviews, a course the student is not in and a failed request each say so", () => {
  assert.match(textOf(coursePage("c1", [])), /Data Structures CS-212 No interviews yet/);
  assert.doesNotMatch(textOf(coursePage("other")), /Data Structures|Hash tables/);
  assert.match(textOf(coursePage("c1", new Error("Connection lost"))), /Connection lost.*Try again/);
});

test("home greets the student and shows the next interview, progress, deadlines and lengths", () => {
  const html = homePage(studentTerm);
  const text = textOf(html);
  assert.match(text, /Hi Hamza You have 2 interviews open\..*Hash tables and collision resolution Take it any time before .*Your progress 5 of 9.*Coming up.*Interview length.*Your interviews/);
  assert.match(html, /aria-label="4 finished, 1 open, 1 not open yet"/);
});

test("no page of a student shows a mark or feedback", () => {
  for (const html of [homePage(studentTerm), coursePage("c1"), coursePage("c2")]) assert.doesNotMatch(textOf(html), /score|\bmarks?\b|median|grade|\/ ?10\b|feedback/i);
});

test("a new student is told how to join, and a student with nothing open is not shown an empty hero", () => {
  const fresh = homePage([], courses());
  assert.match(textOf(fresh), /Join your first course/);
  assert.match(fresh, /href="\/student\/join"/);
  assert.match(textOf(homePage([])), /No interviews yet/);
  const past = textOf(homePage(studentTerm.filter(({ state }) => state === "done")));
  assert.match(past, /Nothing is open right now\./);
  assert.doesNotMatch(past, /Get ready/);
  assert.match(textOf(homePage(new Error("Connection lost"))), /Connection lost.*Try again/);
});

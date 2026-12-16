import assert from "node:assert/strict";
import { test } from "node:test";
import { teacherCourseSchema, teacherCoursesSchema } from "../src/viva/contracts/courseDto.js";
import { buildTeacherCourse, buildTeacherCourses, type CourseAssignmentRow } from "../src/viva/results/courseSummary.js";
import { buildClassView } from "../src/viva/results/classView.js";
import { createTeacherResultsService, type TeacherResultsDeps } from "../src/viva/results/teacherHome.js";
import { buildMarkingResult, buildTopicGuide } from "./vivaFixtures.js";

const now = new Date("2026-12-15T21:30:00Z"); // 16 December, 02:30 in Karachi
const timeZone = "Asia/Karachi";
const header = { id: "ds", name: "Data Structures", courseCode: "CS-212", timezone: "Asia/Karachi", students: 3, joinRequests: 2 };
const member = (userId: string, fullName: string | null = userId) =>
  ({ membershipId: `m-${userId}`, userId, fullName, email: `${userId}@example.test`, joinedAt: now });

function participant(studentId: string, score?: number, startedAt = new Date("2026-12-14T10:00:00Z"), teacherScore: number | null = null): CourseAssignmentRow["participants"][number] {
  return {
    id: `p-${studentId}`, studentId, student: { fullName: studentId, email: `${studentId}@example.test` },
    grants: [{
      id: `g-${studentId}`, type: "ORIGINAL", createdAt: startedAt, opensAt: new Date("2026-12-01"), slotStartsAt: null,
      closesAt: new Date("2026-12-20"), revokedAt: null, maxAttempts: 1,
      attempts: score === undefined ? [] : [{
        id: `a-${studentId}`, attemptNumber: 1, status: "COMPLETED", startedAt, endedAt: new Date(startedAt.getTime() + 360_000),
        reservationExpiresAt: null, slotConsumedAt: startedAt, slotRefundedAt: null,
        evaluation: { status: "READY", aiScore: score, teacherScore, needsReview: false, reviewResolvedAt: null, result: buildMarkingResult() },
      }],
    }],
  };
}

function assignment(id: string, participants: CourseAssignmentRow["participants"]): CourseAssignmentRow {
  return {
    id, title: `Assignment ${id}`, classroomId: "ds", status: "PUBLISHED", prepareStatus: "READY", guide: buildTopicGuide(),
    interviewFrom: new Date("2026-12-01"), interviewTo: new Date("2026-12-20"), dueAt: new Date("2026-12-20"), participants,
  };
}

test("a course lists each active student's mark per assignment, matching the results page", () => {
  const first = assignment("one", [participant("ada", 4), participant("bilal", 6, undefined, 8), participant("left", 10)]);
  const second = assignment("two", [participant("ada")]);
  const course = teacherCourseSchema.parse(buildTeacherCourse(header, [first, second], [member("bilal"), member("ada"), member("new", " ")], now));

  assert.deepEqual(course.students.map(({ name, marks }) => [name, marks.map(({ assignmentId, score, status }) => [assignmentId, score, status])]), [
    ["ada", [["one", 4, "marked"], ["two", null, "not_taken"]]],
    ["bilal", [["one", 8, "edited"]]],
    ["new@example.test", []],
  ]);
  const results = buildClassView(first, now);
  assert.equal(course.assignments[0].median, results.median);
  assert.deepEqual(course.assignments[0].distribution, results.distribution);
  assert.deepEqual(course.assignments.map(({ middleHalf }) => middleHalf), [{ low: 6, high: 9 }, null]);
});

test("topics keep their assignment and count only students who were asked", () => {
  const course = buildTeacherCourse(header, [assignment("one", [participant("ada", 4), participant("bilal")])], [], now);
  const view = buildClassView(assignment("one", [participant("ada", 4), participant("bilal")]), now);
  assert.equal(course.topics.length, view.topics.length);
  for (const topic of course.topics) {
    const expected = view.topics.find(({ id }) => id === topic.id)!;
    assert.equal(topic.assignmentTitle, "Assignment one");
    assert.equal(topic.notUnderstood, expected.notUnderstood);
    assert.equal(topic.assessed, expected.understood + expected.partly + expected.notUnderstood);
  }
});

test("interviews are counted on the teacher's local day for the last 14 days", () => {
  const { interviewsPerDay, courses } = teacherCoursesSchema.parse(buildTeacherCourses([{
    ...header,
    assignments: [assignment("one", [
      participant("ada", 4, new Date("2026-12-15T20:00:00Z")), // 16 December in Karachi
      participant("bilal", 6, new Date("2026-12-15T10:00:00Z")),
      participant("chen", 6, new Date("2026-12-03T10:00:00Z")),
      participant("old", 6, new Date("2026-12-02T10:00:00Z")),
      participant("none"),
    ])],
  }], now, timeZone));
  assert.equal(interviewsPerDay.length, 14);
  assert.deepEqual([interviewsPerDay[0], ...interviewsPerDay.slice(-2)],
    [{ date: "2026-12-03", count: 1 }, { date: "2026-12-15", count: 1 }, { date: "2026-12-16", count: 1 }]);
  assert.equal(courses[0].assignments[0].taken, 4);
  assert.equal(courses[0].joinRequests, 2);
});

test("a teacher without courses gets empty days, not an error", () => {
  const empty = teacherCoursesSchema.parse(buildTeacherCourses([], now, timeZone));
  assert.deepEqual(empty.courses, []);
  assert.ok(empty.interviewsPerDay.every(({ count }) => count === 0));
});

test("courses are filtered by owner, and another teacher's course is refused before any student is read", async () => {
  const wheres: unknown[] = [];
  const fail = async () => assert.fail("Student data must not be read.");
  const db = {
    classroom: {
      async findMany({ where }: { where: unknown }) { wheres.push(where); return []; },
      async findFirst({ where }: { where: { ownerId: string } }) { return where.ownerId === "owner" ? { id: "ds" } : null; },
      findUniqueOrThrow: fail,
    },
    assignment: { findMany: fail },
    classroomMembership: { findMany: fail },
  } as unknown as TeacherResultsDeps["db"];
  const service = createTeacherResultsService({ db, now: () => now, timeZone, canTeach: async () => false });
  await service.getCourses({ userId: "teacher" });
  assert.deepEqual(wheres, [{ ownerId: "teacher", memberships: { some: { userId: "teacher", role: "TEACHER", status: "ACTIVE" } } }]);
  await assert.rejects(service.getCourse({ classroomId: "ds", userId: "someone" }), { code: "FORBIDDEN" });
  await assert.rejects(service.getCourse({ classroomId: "ds", userId: "owner" }), { code: "FORBIDDEN" });
});

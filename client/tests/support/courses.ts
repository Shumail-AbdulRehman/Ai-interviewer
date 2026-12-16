import type { CourseMark, CourseStudent, TeacherCourse, TeacherCourses } from "../../src/lib/courseTypes.ts";
import type { StudentInterviewCard, TeacherAssignmentSummary } from "../../src/lib/vivaTypes.ts";

export function assignment(id: string, overrides: Partial<TeacherAssignmentSummary> = {}): TeacherAssignmentSummary {
  return {
    id, classroomId: "c1", title: id, interviewFrom: "2026-12-15", interviewTo: "2026-12-17", deadline: "2026-12-17T20:00:00Z", deadlinePassed: false,
    participants: 10, taken: 4, inInterview: 0, notTaken: 6, belowFive: 0, toCheck: 0, topicCount: 5, prepareStatus: "READY", done: 4, total: 10, missed: 0,
    median: null, state: "open", ...overrides,
  };
}

export function course(id: string, overrides: Partial<TeacherCourses["courses"][number]> = {}): TeacherCourses["courses"][number] {
  return { id, name: id, courseCode: null, timezone: "Asia/Karachi", students: 10, joinRequests: 0, attention: [], assignments: [], ...overrides };
}

export function mark(assignmentId: string, score: number | null, status: CourseMark["status"] = score === null ? "missed_deadline" : "marked"): CourseMark {
  return { assignmentId, score, status, attemptId: score === null ? null : `${assignmentId}-attempt`, needsReview: false, takenAt: null };
}

export function student(name: string, marks: CourseMark[]): CourseStudent {
  return { userId: name, membershipId: `m-${name}`, name, email: `${name.toLowerCase()}@example.test`, joinedAt: "2026-09-01T00:00:00Z", marks };
}

export function titled(...titles: string[]): TeacherCourse["assignments"] {
  return titles.map(title => ({ id: title, title, median: null, distribution: Array<number>(11).fill(0), middleHalf: null }));
}

export function card(id: string, state: StudentInterviewCard["state"], overrides: Partial<StudentInterviewCard> = {}): StudentInterviewCard {
  return {
    assignment: { id, title: id, course: "Data Structures", classroomId: "c1" }, slotStartsAt: null, opensAt: "2026-12-10T04:00:00Z", closesAt: "2026-12-18T18:59:00Z",
    state, isRetake: state === "retake_open", durationSec: null, ...overrides,
  };
}

import type { TeacherCourse, TeacherCourses } from "../contracts/courseDto.js";
import { buildClassView, scoreDistribution, isTakenAttempt, summarizeTeacherAssignment, type TeacherAssignmentRow, type TeacherParticipantRow } from "./classView.js";
import { buildTeacherHome } from "./teacherHome.js";

export const interviewDays = 14;

export type CourseRow = { id: string; name: string; courseCode: string | null; timezone: string; students: number; joinRequests: number };
export type CourseMember = { membershipId: string; userId: string; fullName: string | null; email: string; joinedAt: Date };
export type CourseAssignmentRow = Omit<TeacherAssignmentRow, "participants"> & {
  participants: readonly (TeacherParticipantRow & { studentId: string })[];
};

function quartile(sorted: readonly number[], share: number) {
  const position = (sorted.length - 1) * share;
  const low = Math.floor(position);
  const value = sorted[low] + ((sorted[low + 1] ?? sorted[low]) - sorted[low]) * (position - low);
  return Math.round(value * 10) / 10;
}

/** The last days up to today, as calendar dates in the given time zone. */
function recentDates(now: Date, dateOf: (date: Date) => string) {
  const today = new Date(dateOf(now));
  return Array.from({ length: interviewDays }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - (interviewDays - 1 - index));
    return date.toISOString().slice(0, 10);
  });
}

export function buildTeacherCourses(
  courses: readonly (CourseRow & { assignments: readonly TeacherAssignmentRow[] })[],
  now: Date,
  timeZone: string,
): TeacherCourses {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const perDay = new Map(recentDates(now, date => format.format(date)).map(date => [date, 0]));
  for (const { assignments } of courses) {
    const attempts = assignments.flatMap(({ participants }) => participants)
      .flatMap(({ grants }) => grants).flatMap(grant => grant.attempts);
    for (const attempt of attempts) {
      if (!attempt.startedAt || !isTakenAttempt(attempt)) continue;
      const date = format.format(attempt.startedAt);
      const count = perDay.get(date);
      if (count !== undefined) perDay.set(date, count + 1);
    }
  }
  return {
    courses: courses.map(({ assignments, ...course }) => ({ ...course, ...buildTeacherHome(assignments, now) })),
    interviewsPerDay: [...perDay].map(([date, count]) => ({ date, count })),
  };
}

/** Assignments come oldest first, so a student's marks read in the order they were taken. */
export function buildTeacherCourse(
  course: CourseRow,
  assignments: readonly CourseAssignmentRow[],
  members: readonly CourseMember[],
  now: Date,
): TeacherCourse {
  const summaries = assignments.map(assignment => {
    const { header, scores, participants } = summarizeTeacherAssignment(assignment, now);
    const rows = new Map(participants.map(({ row }, index) => [assignment.participants[index].studentId, row]));
    return { assignment, header, scores, rows };
  });

  return {
    course,
    assignments: summaries.map(({ header, scores }) => ({
      id: header.id,
      title: header.title,
      median: header.median,
      distribution: scoreDistribution(scores),
      middleHalf: scores.length ? { low: quartile(scores, 0.25), high: quartile(scores, 0.75) } : null,
    })),
    topics: summaries.flatMap(({ assignment, header }) => buildClassView(assignment, now).topics.map(topic => ({
      id: topic.id,
      name: topic.name,
      assignmentId: header.id,
      assignmentTitle: header.title,
      notUnderstood: topic.notUnderstood,
      assessed: topic.understood + topic.partly + topic.notUnderstood,
    }))),
    students: members.map(({ membershipId, userId, fullName, email, joinedAt }) => ({
      userId,
      membershipId,
      name: fullName?.trim() || email,
      email,
      joinedAt: joinedAt.toISOString(),
      marks: summaries.flatMap(({ header, rows }) => {
        const row = rows.get(userId);
        if (!row) return [];
        const { attemptId, status, score, needsReview, takenAt } = row;
        return [{ assignmentId: header.id, attemptId, status, score, needsReview, takenAt }];
      }),
    })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

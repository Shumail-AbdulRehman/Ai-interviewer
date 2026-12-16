import type { AttentionItem } from "./attentionModel.ts";
import type { TeacherCourses } from "./courseTypes.ts";
import type { TeacherAssignmentSummary } from "./vivaTypes.ts";

type Course = TeacherCourses["courses"][number];

export function isOpenAssignment({ state }: Pick<TeacherAssignmentSummary, "state">) {
  return state === "open" || state === "running" || state === "scheduled" || state === "preparing";
}

export function courseTotals(courses: readonly Course[]) {
  const assignments = courses.flatMap(course => course.assignments);
  return {
    students: courses.reduce((total, { students }) => total + students, 0),
    open: assignments.filter(isOpenAssignment).length,
    inInterview: assignments.reduce((total, { inInterview }) => total + inInterview, 0),
    toCheck: assignments.reduce((total, { toCheck }) => total + toCheck, 0),
  };
}

export type CourseTask =
  | { type: "attention"; course: Course; item: AttentionItem; title: string }
  | { type: "join"; course: Course; count: number };

const urgency: AttentionItem["kind"][] = ["review", "marking_failed", "prepare_failed", "missed_deadline"];

/** The most useful work first, across every course. */
export function courseTasks(courses: readonly Course[]): CourseTask[] {
  const attention = courses.flatMap(course => course.attention.filter(({ kind }) => kind !== "ready").map(item => ({
    type: "attention" as const, course, item,
    title: course.assignments.find(({ id }) => id === item.assignmentId)?.title ?? "Assignment",
  })));
  return [
    ...attention.toSorted((a, b) => urgency.indexOf(a.item.kind) - urgency.indexOf(b.item.kind)),
    ...courses.filter(({ joinRequests }) => joinRequests > 0).map(course => ({ type: "join" as const, course, count: course.joinRequests })),
  ];
}

/** Assignments arrive newest first. A trend reads oldest first. */
export function courseRow({ assignments }: Pick<Course, "assignments">) {
  const open = assignments.filter(isOpenAssignment);
  const current = open.filter(({ state }) => state !== "preparing");
  const marks = assignments.flatMap(({ median }) => median === null ? [] : [median]).toReversed();
  return {
    open: open.length,
    taken: current.reduce((total, { taken }) => total + taken, 0),
    participants: current.reduce((total, { participants }) => total + participants, 0),
    marks,
    latest: marks.at(-1) ?? null,
    lastClosed: assignments.filter(({ state }) => state === "finished").map(({ deadline }) => deadline).toSorted().at(-1) ?? null,
  };
}

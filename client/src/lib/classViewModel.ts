import type { ClassView, StudentRow } from "./vivaTypes.ts";

export type StudentFilter = "all" | "review" | "missed" | "belowFive";
export type StudentSort = "score" | "name";

const matches: Record<StudentFilter, (student: StudentRow) => boolean> = {
  all: () => true,
  review: ({ needsReview }) => needsReview,
  missed: ({ status }) => status === "missed_deadline",
  belowFive: ({ score }) => score !== null && score < 5,
};

export function visibleStudents(students: readonly StudentRow[], filter: StudentFilter, sort: StudentSort) {
  return students.filter(matches[filter]).sort((left, right) => {
    const nameOrder = left.name.localeCompare(right.name);
    if (sort === "name" || left.score === right.score) return nameOrder;
    return (left.score ?? Infinity) - (right.score ?? Infinity);
  });
}

type Topic = ClassView["topics"][number];

export function topicCountsLabel({ name, understood, partly, notUnderstood }: Topic) {
  return `${name}: ${understood} understood, ${partly} partly, ${notUnderstood} not understood`;
}

export function classViewPollInterval(view: ClassView | undefined) {
  return view?.students.some(({ status }) => status === "in_interview" || status === "marking") ? 30_000 : false;
}

import { isOpenAssignment } from "./coursesModel.ts";
import type { TeacherAssignmentSummary } from "./vivaTypes.ts";

export type AssignmentFilter = "all" | "open" | "closed";

export function assignmentFilterOptions(assignments: readonly TeacherAssignmentSummary[]) {
  const open = assignments.filter(isOpenAssignment).length;
  return [
    { value: "all", label: "All", count: assignments.length },
    { value: "open", label: "Open", count: open },
    { value: "closed", label: "Closed", count: assignments.length - open },
  ] as const;
}

export function shownAssignments(assignments: readonly TeacherAssignmentSummary[], filter: AssignmentFilter, search: string) {
  const term = search.trim().toLocaleLowerCase();
  return assignments.filter(assignment =>
    (filter === "all" || isOpenAssignment(assignment) === (filter === "open"))
    && (!term || assignment.title.toLocaleLowerCase().includes(term)));
}

const states: Record<TeacherAssignmentSummary["state"], string> = {
  preparing: "Preparing", scheduled: "Scheduled", open: "Open", running: "Open", finished: "Closed", failed: "Not prepared",
};

export function assignmentState({ state }: Pick<TeacherAssignmentSummary, "state">) {
  return { label: states[state], open: state === "open" || state === "running" };
}

import { matchPath } from "react-router-dom";
import { vivaPaths } from "./vivaRoutes.ts";

export type LoadingShape = "overview" | "table" | "results" | "report" | "cards" | "steps" | "form" | "student" | "plain";

const places: readonly [path: string, shape: LoadingShape, title?: string][] = [
  [vivaPaths.teacher, "overview", "All courses"],
  [vivaPaths.course, "overview"],
  [vivaPaths.courseAssignments, "table", "Assignments"],
  [vivaPaths.courseStudents, "table", "Students"],
  [vivaPaths.newAssignment, "form", "New assignment"],
  [vivaPaths.preparing, "steps", "Getting it ready"],
  [vivaPaths.topics, "cards", "What students are asked about"],
  [vivaPaths.assignment, "results"],
  [vivaPaths.report, "report"],
  [vivaPaths.student, "student"],
  [vivaPaths.joinCourse, "plain", "Join a course"],
  [vivaPaths.studentCourse, "student"],
  ["/join/:classCode", "plain", "Join a course"],
  ["/classrooms/new", "form", "New course"],
];

/** What the page at an address looks like before its data is there, so nothing jumps when the data arrives. */
export function loadingPlace(pathname: string): { shape: LoadingShape; title?: string } {
  const found = places.find(([path]) => matchPath(path, pathname));
  return found ? { shape: found[1], title: found[2] } : { shape: "plain" };
}

/** Getting ready and the interview itself have no sidebar around them. */
export function hasSidebar(pathname: string) {
  return !pathname.startsWith("/student/interviews/");
}

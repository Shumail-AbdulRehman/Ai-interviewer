import { generatePath, matchRoutes, type Params } from "react-router-dom";
import type { ShellRole } from "./shellModel.ts";

export const vivaPaths = {
  teacher: "/teacher",
  course: "/teacher/courses/:classroomId",
  courseAssignments: "/teacher/courses/:classroomId/assignments",
  courseStudents: "/teacher/courses/:classroomId/students",
  newAssignment: "/teacher/assignments/new",
  preparing: "/teacher/assignments/:id/preparing",
  assignment: "/teacher/assignments/:id",
  topics: "/teacher/assignments/:id/topics",
  report: "/teacher/attempts/:attemptId",
  student: "/student",
  studentCourse: "/student/courses/:classroomId",
  joinCourse: "/student/join",
  getReady: "/student/interviews/:assignmentId/ready",
  liveInterview: "/student/interviews/:assignmentId/live",
} as const;

export const vivaRoutes = {
  teacher: (search = "") => vivaPaths.teacher + search,
  course: (classroomId: string) => generatePath(vivaPaths.course, { classroomId }),
  courseAssignments: (classroomId: string) => generatePath(vivaPaths.courseAssignments, { classroomId }),
  courseStudents: (classroomId: string) => generatePath(vivaPaths.courseStudents, { classroomId }),
  newAssignment: (search = "") => vivaPaths.newAssignment + search,
  preparing: (id: string, search = "") => generatePath(vivaPaths.preparing, { id }) + search,
  assignment: (id: string, search = "") => generatePath(vivaPaths.assignment, { id }) + search,
  topics: (id: string, search = "") => generatePath(vivaPaths.topics, { id }) + search,
  report: (attemptId: string, search = "") => generatePath(vivaPaths.report, { attemptId }) + search,
  student: (search = "") => vivaPaths.student + search,
  studentCourse: (classroomId: string) => generatePath(vivaPaths.studentCourse, { classroomId }),
  joinCourse: () => vivaPaths.joinCourse,
  getReady: (assignmentId: string) => generatePath(vivaPaths.getReady, { assignmentId }),
  liveInterview: (assignmentId: string) => generatePath(vivaPaths.liveInterview, { assignmentId }),
};

export function roleHome(role: ShellRole, search = "") {
  if (role === "STUDENT") return vivaRoutes.student(search);
  return courseFromSearch(search) ?? vivaRoutes.teacher(search);
}

/** Older links named the course in the query. */
export function courseFromSearch(search: string) {
  const classroomId = new URLSearchParams(search).get("classroomId");
  return classroomId ? vivaRoutes.course(classroomId) : undefined;
}

/** Assignment and report addresses carry the course, so the sidebar can open it without another request. */
export function courseSearch(classroomId: string, extra?: Record<string, string>) {
  return `?${new URLSearchParams({ classroomId, ...extra })}`;
}

type LegacyRoute = {
  path: string;
  target: (params: Params, search: string) => string;
};

const assignmentTarget: LegacyRoute["target"] = ({ id }, search) =>
  id ? vivaRoutes.assignment(id, search) : vivaRoutes.teacher(search);

export const legacyVivaRoutes: Record<ShellRole, LegacyRoute[]> = {
  TEACHER: [
    { path: "/classrooms/:id", target: ({ id }) => id ? vivaRoutes.course(id) : vivaRoutes.teacher() },
    { path: "/classrooms/:id/roster", target: ({ id }) => id ? vivaRoutes.courseStudents(id) : vivaRoutes.teacher() },
    {
      path: "/classrooms/:classroomId/assignments/new",
      target: ({ classroomId }, search) => {
        const query = new URLSearchParams(search);
        if (classroomId) query.set("classroomId", classroomId);
        return vivaRoutes.newAssignment(query.size ? `?${query}` : "");
      },
    },
    { path: "/assignments/:id/edit", target: assignmentTarget },
    { path: "/assignments/:id/results", target: assignmentTarget },
    {
      path: "/attempts/:id",
      target: ({ id }, search) => id ? vivaRoutes.report(id, search) : vivaRoutes.teacher(search),
    },
  ],
  STUDENT: [
    { path: "/student/assignments", target: studentTarget },
    { path: "/student/assignments/:id", target: studentTarget },
    { path: "/student/attempts/:id/result", target: studentTarget },
    { path: "/student/interviews", target: studentTarget },
    { path: "/student/interviews/:attemptId", target: studentTarget },
  ],
};

function studentTarget(_params: Params, search: string) {
  return vivaRoutes.student(search);
}

export function legacyVivaRedirect(
  role: ShellRole,
  { pathname, search = "", hash = "" }: { pathname: string; search?: string; hash?: string },
): string | undefined {
  const match = matchRoutes(legacyVivaRoutes[role], pathname)?.[0];
  if (match) return match.route.target(match.params, search) + hash;
}

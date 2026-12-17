import type { QueryKey } from "@tanstack/react-query";

const all = ["viva"] as const;
const courses = () => [...all, "courses"] as const;
const classes = () => [...all, "class"] as const;

export const vivaKeys = {
  all,
  createAssignment: (classroomId: string) => [...all, "createAssignment", classroomId] as const,
  uploadPdf: (assignmentId: string) => [...all, "uploadPdf", assignmentId] as const,
  startPrepare: (assignmentId: string) => [...all, "startPrepare", assignmentId] as const,
  prepare: (assignmentId: string) => [...all, "prepare", assignmentId] as const,
  // Every count and mark of a course sits under this key, so one invalidation refreshes them all.
  courses,
  course: (classroomId: string) => [...courses(), classroomId, "marks"] as const,
  home: (classroomId: string) => [...courses(), classroomId, "home"] as const,
  classes,
  class: (assignmentId: string) => [...classes(), assignmentId] as const,
  topics: (assignmentId: string) => [...all, "topics", assignmentId] as const,
  report: (attemptId: string) => [...all, "report", attemptId] as const,
  recording: (attemptId: string) => [...all, "recording", attemptId] as const,
  setScore: (attemptId: string) => [...all, "setScore", attemptId] as const,
  resolveReview: (attemptId: string) => [...all, "resolveReview", attemptId] as const,
  giveRetakes: (assignmentId: string) => [...all, "giveRetakes", assignmentId] as const,
  retryMarking: (attemptId: string) => [...all, "retryMarking", attemptId] as const,
  studentInterviews: () => [...all, "studentInterviews"] as const,
  join: (assignmentId: string) => [...all, "join", assignmentId] as const,
} satisfies Record<string, QueryKey | ((id: string) => QueryKey)>;

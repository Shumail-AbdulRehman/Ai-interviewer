import type { StudentRow, TeacherHome } from "./vivaTypes.ts";

export type CourseHeader = {
  id: string;
  name: string;
  courseCode: string | null;
  timezone: string;
  students: number;
  joinRequests: number;
};

export type TeacherCourses = {
  courses: (CourseHeader & TeacherHome)[];
  interviewsPerDay: { date: string; count: number }[];
};

export type CourseMark = Pick<StudentRow, "attemptId" | "status" | "score" | "needsReview" | "takenAt"> & { assignmentId: string };

export type CourseStudent = {
  userId: string;
  membershipId: string;
  name: string;
  email: string;
  joinedAt: string;
  marks: CourseMark[];
};

/** Assignments and marks come oldest first. */
export type TeacherCourse = {
  course: CourseHeader;
  assignments: {
    id: string;
    title: string;
    median: number | null;
    distribution: number[];
    middleHalf: { low: number; high: number } | null;
  }[];
  topics: {
    id: string;
    name: string;
    assignmentId: string;
    assignmentTitle: string;
    notUnderstood: number;
    assessed: number;
  }[];
  students: CourseStudent[];
};

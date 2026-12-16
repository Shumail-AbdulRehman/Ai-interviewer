import { z } from "zod";
import { studentRowSchema, teacherHomeSchema } from "./dto.js";

const id = z.string().min(1);
const count = z.int().nonnegative();
const mark = z.number().min(0).max(10).multipleOf(0.1);
const dateTime = z.iso.datetime({ offset: true });

const courseHeader = z.strictObject({
  id,
  name: z.string(),
  courseCode: z.string().nullable(),
  timezone: z.string(),
  students: count,
  joinRequests: count,
});

export const teacherCoursesSchema = z.strictObject({
  courses: z.array(courseHeader.extend(teacherHomeSchema.shape)),
  interviewsPerDay: z.array(z.strictObject({ date: z.iso.date(), count })),
});

export const teacherCourseParamsSchema = z.strictObject({ classroomId: id });
export const teacherCourseSchema = z.strictObject({
  course: courseHeader,
  assignments: z.array(z.strictObject({
    id,
    title: z.string(),
    median: mark.nullable(),
    distribution: z.array(count).length(11),
    // The middle half of the class, null until somebody has a mark.
    middleHalf: z.strictObject({ low: mark, high: mark }).nullable(),
  })),
  topics: z.array(z.strictObject({
    id,
    name: z.string(),
    assignmentId: id,
    assignmentTitle: z.string(),
    notUnderstood: count,
    assessed: count,
  })),
  students: z.array(z.strictObject({
    userId: id,
    membershipId: id,
    name: z.string(),
    email: z.string(),
    joinedAt: dateTime,
    marks: z.array(studentRowSchema.pick({ attemptId: true, status: true, score: true, needsReview: true, takenAt: true })
      .extend({ assignmentId: id })),
  })),
});

export type TeacherCourses = z.infer<typeof teacherCoursesSchema>;
export type TeacherCourse = z.infer<typeof teacherCourseSchema>;

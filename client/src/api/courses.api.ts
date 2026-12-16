import { apiGet } from "./platform.api";
import { request } from "./viva.api";
import type { TeacherCourse, TeacherCourses } from "../lib/courseTypes";

export function getTeacherCourses(): Promise<TeacherCourses> {
  return request(() => apiGet<TeacherCourses>("/teacher/courses"));
}

export function getTeacherCourse(classroomId: string): Promise<TeacherCourse> {
  return request(() => apiGet<TeacherCourse>(`/teacher/courses/${encodeURIComponent(classroomId)}`));
}

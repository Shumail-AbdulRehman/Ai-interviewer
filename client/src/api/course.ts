import { useQuery } from "@tanstack/react-query";
import { getTeacherCourse } from "./courses.api";
import { getTeacherHome } from "./viva.api";
import { teacherHomePollInterval } from "../lib/teacherHomeModel";
import { vivaKeys } from "../lib/vivaQueryKeys";

/** Assignments and what needs the teacher. Refreshes by itself while interviews can happen. */
export function useCourseHome(classroomId: string) {
  return useQuery({
    queryKey: vivaKeys.home(classroomId),
    queryFn: () => getTeacherHome(classroomId),
    refetchInterval: ({ state }) => teacherHomePollInterval(state.data),
  });
}

/** Every student's marks in one course. */
export function useCourseMarks(classroomId: string) {
  return useQuery({ queryKey: vivaKeys.course(classroomId), queryFn: () => getTeacherCourse(classroomId) });
}

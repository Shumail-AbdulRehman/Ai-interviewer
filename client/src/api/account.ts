import { useQuery } from "@tanstack/react-query";
import { getTeacherCourses } from "./courses.api";
import { apiGet } from "./platform.api";
import { getStudentInterviews } from "./viva.api";
import type { ShellRole } from "../lib/shellModel";
import { teacherHomePollInterval } from "../lib/teacherHomeModel";
import { vivaKeys } from "../lib/vivaQueryKeys";

/** How long and how often a student may lose the connection in one interview. */
export type OfflineLimits = { totalSec: number; returns: number };
export type Account = { accountRole: ShellRole; email: string; fullName?: string | null; onboardingRequired: boolean; recordingDays?: number | null; offlineLimits?: OfflineLimits };
export type Classroom = { id: string; name: string; courseCode?: string | null; timezone?: string };

export function useAccount() {
  return useQuery({ queryKey: ["me"], queryFn: () => apiGet<{ data: Account }>("/user/me"), retry: 1, select: ({ data }) => data });
}

/** The courses a student belongs to. */
export function useStudentCourses() {
  return useQuery({
    queryKey: ["classrooms"],
    queryFn: () => apiGet<{ data: { role: ShellRole; classroom: Classroom }[] }>("/classrooms"),
    select: ({ data }) => data.filter(({ role }) => role === "STUDENT").map(({ classroom }) => classroom),
  });
}

export function useTeacherCourses() {
  return useQuery({
    queryKey: vivaKeys.courses(),
    queryFn: getTeacherCourses,
    refetchInterval: ({ state }) => {
      const assignments = state.data?.courses.flatMap(course => course.assignments) ?? [];
      return teacherHomePollInterval({ attention: [], assignments });
    },
  });
}

/** A page that lists interviews keeps them fresh. The sidebar reads the same data. */
export function useStudentInterviews({ live = false } = {}) {
  return useQuery({
    queryKey: vivaKeys.studentInterviews(),
    queryFn: getStudentInterviews,
    staleTime: live ? 0 : undefined,
    refetchInterval: query => live && query.state.data?.length ? 30_000 : false,
  });
}

export function useTeacherCourseInfo(classroomId: string | undefined) {
  return useTeacherCourses().data?.courses.find(({ id }) => id === classroomId);
}

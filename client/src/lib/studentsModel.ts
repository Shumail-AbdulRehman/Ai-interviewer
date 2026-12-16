import { studentScores } from "./courseModel.ts";
import type { CourseMark, CourseStudent, TeacherCourse } from "./courseTypes.ts";
import { csvText } from "./classSummary.ts";

export type StudentsFilter = "all" | "low";

export function latestIsLow(student: Pick<CourseStudent, "marks">) {
  const latest = studentScores(student).at(-1);
  return latest !== undefined && latest < 5;
}

export function shownStudents(students: readonly CourseStudent[], filter: StudentsFilter, search: string) {
  const term = search.trim().toLocaleLowerCase();
  return students.filter(student => (filter === "all" || latestIsLow(student))
    && (!term || student.name.toLocaleLowerCase().includes(term) || student.email.toLocaleLowerCase().includes(term)));
}

export function averageMark(student: Pick<CourseStudent, "marks">) {
  const scores = studentScores(student);
  return scores.length ? scores.reduce((total, score) => total + score, 0) / scores.length : null;
}

const words: Record<CourseMark["status"], string> = {
  marked: "Not yet", edited: "Not yet", not_taken: "Not yet", in_interview: "Now", missed_deadline: "Missed",
  marking: "Marking", marking_failed: "Not marked", retake_open: "Retake",
};

/** One cell of the marks grid. */
export function markCell(mark: CourseMark | undefined) {
  if (!mark) return { text: "Not added", tone: "na" as const };
  if (mark.score === null) return { text: words[mark.status], tone: "na" as const };
  return { text: mark.score.toFixed(1), tone: mark.score >= 8 ? "hi" as const : mark.score < 5 ? "lo" as const : "" as const };
}

export function courseMarksCsv({ assignments, students }: Pick<TeacherCourse, "assignments" | "students">) {
  const head = ["Student", "Email", ...assignments.map(({ title }) => title), "Average"].map(csvText).join(",");
  return [head, ...students.map(student => {
    const marks = new Map(student.marks.map(mark => [mark.assignmentId, mark]));
    const average = averageMark(student);
    return [csvText(student.name), csvText(student.email),
      ...assignments.map(({ id }) => marks.get(id)?.score?.toFixed(1) ?? ""), average?.toFixed(1) ?? ""].join(",");
  })].join("\r\n");
}

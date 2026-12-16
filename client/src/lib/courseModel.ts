import type { CourseStudent, TeacherCourse } from "./courseTypes.ts";
import { share } from "./chartModel.ts";

export function studentScores({ marks }: Pick<CourseStudent, "marks">) {
  return marks.flatMap(({ score }) => score === null ? [] : [score]);
}

/** Students whose latest mark is below 5, lowest first. */
export function studentsToHelp(course: Pick<TeacherCourse, "students" | "assignments">, longest = 4) {
  const titles = new Map(course.assignments.map(({ id, title }) => [id, title]));
  return course.students.flatMap(student => {
    const scores = studentScores(student);
    const latest = scores.at(-1);
    if (latest === undefined || latest >= 5) return [];
    const missed = student.marks.filter(({ status }) => status === "missed_deadline").at(-1);
    const best = Math.max(...scores);
    const note = missed ? `Missed ${titles.get(missed.assignmentId) ?? "an assignment"}`
      : best > latest ? `Down from ${best.toFixed(1)}`
        : scores.length > 1 && latest > Math.min(...scores) ? `Up from ${Math.min(...scores).toFixed(1)}` : scores.length > 1 ? "No change yet" : "First interview";
    const attemptId = student.marks.findLast(({ score }) => score !== null)?.attemptId ?? null;
    return [{ userId: student.userId, name: student.name, scores, latest, note, attemptId }];
  }).toSorted((a, b) => a.latest - b.latest || a.name.localeCompare(b.name)).slice(0, longest);
}

/** Share of the asked students who did not understand. A topic needs three students, so one answer is not a pattern. */
export function hardestTopics(topics: TeacherCourse["topics"], longest = 5, fewest = 3) {
  return topics.filter(({ assessed, notUnderstood }) => assessed >= fewest && notUnderstood > 0)
    .map(topic => ({ ...topic, percent: share(topic.notUnderstood, topic.assessed) }))
    .toSorted((a, b) => b.percent - a.percent || b.assessed - a.assessed)
    .slice(0, longest);
}

export function marksLine(assignments: TeacherCourse["assignments"]) {
  return assignments.flatMap(({ id, title, median, middleHalf }) =>
    median === null || !middleHalf ? [] : [{ id, title, median, ...middleHalf }]);
}

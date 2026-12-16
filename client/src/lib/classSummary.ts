import { visibleStudents } from "./classViewModel.ts";
import type { ClassView, StudentRow } from "./vivaTypes.ts";

type Topic = ClassView["topics"][number];
type Summary = { lead: string; gap: { topic: string; detail: string } | null };

const topicList = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

function assessedCount(topic: Topic) {
  return topic.understood + topic.partly + topic.notUnderstood;
}

function weaknessDetail({ commonMistake, notUnderstood, partly }: Topic) {
  if (commonMistake) {
    const { count, text } = commonMistake;
    const mistake = text.trim();
    const punctuation = /[.!?]$/.test(mistake) ? "" : ".";
    return `${studentCount(count)} shared this mistake: ${mistake}${punctuation}`;
  }
  if (notUnderstood > 0) return `${studentCount(notUnderstood)} did not yet show understanding.`;
  return `${studentCount(partly)} showed partial understanding.`;
}

export function classSummary({ interviewed, topics }: Pick<ClassView, "interviewed" | "topics">): Summary {
  const assessed = topics.filter(topic => assessedCount(topic) > 0);
  const weakest = assessed.find(topic => topic.notUnderstood > 0 || topic.partly > 0);
  if (assessed.length === 0) {
    return { lead: "No topic marks yet. The class summary will appear after interviews are marked.", gap: null };
  }

  const evenlyStrong = weakest && assessed.length > 1 && assessed.every(topic =>
    topic.understood > interviewed / 2 && !topic.commonMistake &&
    topic.understood * assessedCount(weakest) === weakest.understood * assessedCount(topic),
  );
  if (!weakest || evenlyStrong) {
    return { lead: "The class showed strong understanding across the assessed topics.", gap: null };
  }

  const understood = assessed.filter(topic => topic.understood > interviewed / 2).map(topic => topic.name);
  return {
    lead: understood.length ? `Most interviewed students understood ${topicList.format(understood)}.` : "",
    gap: { topic: weakest.name, detail: weaknessDetail(weakest) },
  };
}

export function studentCount(count: number) {
  return `${count} ${count === 1 ? "student" : "students"}`;
}

export type ClassFilter = "all" | "marked" | "review" | "not_taken" | "belowFive";

export function classFilter(value: string | null): ClassFilter {
  switch (value) {
    case "marked":
    case "review":
    case "not_taken":
    case "belowFive":
      return value;
    default:
      return "all";
  }
}

export function classStudents(students: readonly StudentRow[], filter: ClassFilter, search: string) {
  const term = search.trim().toLocaleLowerCase();
  const matching = students.filter(({ status, score, name, roll }) => {
    if (filter === "not_taken" && status !== "not_taken" && status !== "missed_deadline") return false;
    if (filter === "marked" && score === null && status !== "marked" && status !== "edited") return false;
    return !term || name.toLocaleLowerCase().includes(term) || roll?.toLocaleLowerCase().includes(term);
  });
  return visibleStudents(matching, filter === "review" || filter === "belowFive" ? filter : "all", "score");
}

export function csvText(value: string) {
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function marksCsv(students: readonly Pick<StudentRow, "name" | "roll" | "takenAt" | "score">[]) {
  return [
    "Student,Roll number,Taken,Score out of 10",
    ...students.map(({ name, roll, takenAt, score }) =>
      [csvText(name), csvText(roll ?? ""), csvText(takenAt ?? ""), score?.toFixed(1) ?? ""].join(",")),
  ].join("\r\n");
}

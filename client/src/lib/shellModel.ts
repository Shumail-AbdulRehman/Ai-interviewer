import type { TeacherCourses } from "./courseTypes.ts";
import type { StudentInterviewCard } from "./vivaTypes.ts";

export type ShellRole = "TEACHER" | "STUDENT";

export function initials(name: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const initialsFrom = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return initialsFrom.map((word) => Array.from(word)[0].toUpperCase()).join("");
}

/** Two letters for a course: the first two words, without joining words and punctuation. */
export function courseLetters(name: string): string {
  const words = (name.match(/[\p{L}\p{N}]+/gu) ?? []).filter(word => !/^(and|of|the|to|in|for|with|an?)$/i.test(word));
  const letters = words.length > 1 ? [words[0], words[1]].map(word => Array.from(word)[0]) : Array.from(words[0] ?? "").slice(0, 2);
  return letters.join("").toUpperCase();
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** Everything a teacher has to act on in a course. An assignment that is simply ready is news, not a task. */
export function courseTaskCount({ attention, joinRequests }: Pick<TeacherCourses["courses"][number], "attention" | "joinRequests">) {
  return attention.reduce((total, { kind, count }) => total + (kind === "ready" ? 0 : count), joinRequests);
}

const canTake = new Set<StudentInterviewCard["state"]>(["open", "retake_open", "in_progress"]);

export function isOpenInterview({ state }: Pick<StudentInterviewCard, "state">) {
  return canTake.has(state);
}

export function openInterviewCount(cards: readonly StudentInterviewCard[], classroomId: string) {
  return cards.filter(card => card.assignment.classroomId === classroomId && isOpenInterview(card)).length;
}

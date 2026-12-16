import { plural } from "./shellModel.ts";
import type { TeacherHome } from "./vivaTypes.ts";

export type AttentionItem = TeacherHome["attention"][number];

const names = new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" });

function nameList(list: readonly string[]) {
  return list.length > 4 ? `${list.slice(0, 3).join(", ")} and ${list.length - 3} more` : names.format(list);
}

/** What happened, where, and what the button says. */
export function attentionText(item: AttentionItem, title: string) {
  const { kind, count } = item;
  const who = item.names.length ? `. ${nameList(item.names)}` : "";
  const one = count === 1;
  switch (kind) {
    case "missed_deadline": return { lead: one ? "student missed the deadline" : "students missed the deadline", detail: title + who, action: "Give retake" };
    case "review": return { lead: one ? "mark to check" : "marks to check", detail: `${title}. The examiner was less sure about ${one ? "this one" : "these"}.`, action: one ? "Check mark" : "Check marks" };
    case "marking_failed": return { lead: one ? "interview could not be marked" : "interviews could not be marked", detail: title + who, action: "Mark again" };
    case "prepare_failed": return { lead: "assignment could not be prepared", detail: title, action: "See why" };
    case "ready": return { lead: "assignment is open", detail: `${title}. Nobody has taken it yet.`, action: "See topics" };
  }
}

export function joinRequestText(count: number) {
  return `${plural(count, "student")} asked to join`;
}

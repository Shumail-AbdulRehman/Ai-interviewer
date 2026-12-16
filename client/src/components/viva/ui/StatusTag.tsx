import type { StudentRow } from "@/lib/vivaTypes";

const appearances = {
  marked: ["Marked", ""],
  edited: ["Marked, you edited", ""],
  not_taken: ["Not taken yet", ""],
  in_interview: ["Interviewing now", "blue"],
  marking: ["Marking", ""],
  marking_failed: ["Marking failed", "red"],
  missed_deadline: ["Missed deadline", "red"],
  retake_open: ["Retake open", "blue"],
} satisfies Record<StudentRow["status"], [string, string]>;

export function StatusTag({ status, needsReview, label }: { status: StudentRow["status"]; needsReview?: boolean; label?: string }) {
  const [text, tone] = needsReview && (status === "marked" || status === "edited") ? ["Check this mark", "amber"] : appearances[status];
  return <span className={`st ${tone}`}>{label?.trim() || text}</span>;
}

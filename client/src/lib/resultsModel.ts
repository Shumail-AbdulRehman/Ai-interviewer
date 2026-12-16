import { dateKey, shortDateTime } from "./dates.ts";
import { studentCount } from "./classSummary.ts";
import type { ClassView, StudentRow } from "./vivaTypes.ts";

export function isClosed({ deadlinePassed, state }: ClassView["header"]) {
  return deadlinePassed || state === "finished";
}

/** The one line under the title. */
export function windowText(header: ClassView["header"], timeZone?: string) {
  const when = shortDateTime(header.deadline, timeZone);
  if (isClosed(header)) return `Closed ${when}`;
  return header.state === "open" || header.state === "running" ? `Open until ${when}` : `Deadline ${when}`;
}

const dayMs = 24 * 60 * 60 * 1000;

/**
 * Interviews per calendar day, from the first one to the deadline. Days still to come are marked.
 * A long window keeps its most recent days, with room for the next two.
 */
export function interviewDays(students: readonly Pick<StudentRow, "takenAt">[], deadline: string, now: number, timeZone?: string, longest = 7) {
  const taken = students.flatMap(({ takenAt }) => takenAt ? [dateKey(takenAt, timeZone)] : []).toSorted();
  if (taken.length === 0) return [];
  const today = dateKey(new Date(now), timeZone);
  const lastTaken = taken[taken.length - 1];
  const deadlineDay = dateKey(deadline, timeZone);
  const soon = dateKey(new Date(now + 2 * dayMs), timeZone);
  const end = [lastTaken, deadlineDay < soon ? deadlineDay : soon].toSorted()[1];
  const days = [];
  for (let time = Date.parse(end); days.length < longest; time -= dayMs) {
    const date = new Date(time).toISOString().slice(0, 10);
    if (date < taken[0]) break;
    days.unshift({ date, count: taken.filter(day => day === date).length, today: date === today, later: date > today });
  }
  return days;
}

export function lengthText(seconds: number | null) {
  if (seconds === null) return "None";
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function stillToFinish({ notTaken, inInterview }: ClassView["header"], closed: boolean) {
  const left = notTaken + inInterview;
  if (closed) return notTaken ? `${studentCount(notTaken)} did not take it` : "Everyone took it";
  return left ? `${studentCount(left)} still to finish` : "Everyone has taken it";
}

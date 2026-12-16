import { dateKey, minutesText, shortDate, shortDateTime } from "./dates.ts";
import { interviewButton, interviewCountdown, nextInterview } from "./myInterviewModel.ts";
import { isOpenInterview, plural } from "./shellModel.ts";
import type { StudentInterviewCard } from "./vivaTypes.ts";

export type InterviewFilter = "all" | "open" | "past";
export type Step = "done" | "open" | "missed" | "waiting";

/** An interview a student can start or rejoin at this moment. */
export function canStart(card: StudentInterviewCard, now: number) {
  return isOpenInterview(card) && !interviewButton(card, now).disabled;
}

export function stepOf(card: StudentInterviewCard, now: number): Step {
  if (card.state === "done") return "done";
  if (canStart(card, now)) return "open";
  return card.state === "preparing" ? "waiting" : "missed";
}

function isPast(card: StudentInterviewCard, now: number) {
  const step = stepOf(card, now);
  return step === "done" || step === "missed";
}

export function heroCard(cards: readonly StudentInterviewCard[], now: number) {
  return nextInterview(cards.filter(card => canStart(card, now)));
}

function timeLeftText(closesAt: string, now: number) {
  const minutes = Math.max(1, Math.floor((Date.parse(closesAt) - now) / 60_000));
  if (minutes >= 2880) return `in ${Math.floor(minutes / 1440)} days`;
  if (minutes >= 1440) return "in 1 day";
  return minutes >= 60 ? `in ${plural(Math.floor(minutes / 60), "hour")}` : `in ${plural(minutes, "minute")}`;
}

/** The line under the greeting. */
export function homeLead(cards: readonly StudentInterviewCard[], now: number) {
  const open = cards.filter(card => canStart(card, now));
  if (open.length === 0) return cards.some(card => stepOf(card, now) === "waiting") ? "Nothing is open right now. Your next interview is on its way." : "Nothing is open right now.";
  const closing = open.toSorted((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt))[0];
  const when = timeLeftText(closing.closesAt, now);
  return open.length === 1 ? `You have 1 interview open. It closes ${when}.` : `You have ${open.length} interviews open. The next one closes ${when}.`;
}

const order: Step[] = ["done", "open", "waiting", "missed"];

export function progressOf(cards: readonly StudentInterviewCard[], now: number) {
  const steps = cards.map(card => stepOf(card, now)).toSorted((a, b) => order.indexOf(a) - order.indexOf(b));
  const count = (step: Step) => steps.filter(item => item === step).length;
  const label = [
    `${count("done")} finished`, count("open") && `${count("open")} open`, count("missed") && `${count("missed")} missed`, count("waiting") && `${count("waiting")} not open yet`,
  ].filter(Boolean).join(", ");
  return { steps, done: count("done"), total: steps.length, label };
}

export function progressByCourse(cards: readonly StudentInterviewCard[], now: number) {
  return [...new Set(cards.map(({ assignment }) => assignment.classroomId))]
    .map(id => {
      const list = courseInterviews(cards, id);
      return { id, name: list[0].assignment.course, ...progressOf(list, now) };
    })
    .toSorted((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

const dayMs = 24 * 60 * 60 * 1000;

/** Ten days from today, with a bar for each open interview that ends on its deadline. */
export function comingUp(cards: readonly StudentInterviewCard[], now: number, timeZone?: string, length = 10) {
  const today = Date.parse(dateKey(new Date(now), timeZone));
  const days = Array.from({ length }, (_, index) => {
    const date = new Date(today + index * dayMs);
    return { key: date.toISOString().slice(0, 10), day: date.getUTCDate(), weekend: [0, 6].includes(date.getUTCDay()) };
  });
  const bars = cards.filter(card => canStart(card, now))
    .toSorted((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt))
    .map(card => {
      const span = Math.round((Date.parse(dateKey(card.closesAt, timeZone)) - today) / dayMs) + 1;
      return { id: card.assignment.id, title: card.assignment.title, when: shortDateTime(card.closesAt, timeZone), span: Math.min(length, Math.max(1, span)) };
    });
  return { days, bars };
}

/** Minutes of the latest finished interviews, oldest first. */
export function interviewLengths(cards: readonly StudentInterviewCard[], longest = 6) {
  return cards.filter(({ state, durationSec }) => state === "done" && durationSec !== null)
    .toSorted((a, b) => Date.parse(b.closesAt) - Date.parse(a.closesAt))
    .slice(0, longest).toReversed()
    .map(({ assignment, durationSec }) => ({ id: assignment.id, title: assignment.title, minutes: Math.max(1, Math.round((durationSec ?? 0) / 60)) }));
}

export function filterOptions(cards: readonly StudentInterviewCard[], now: number) {
  return [
    { value: "all", label: "All", count: cards.length },
    { value: "open", label: "Open", count: cards.filter(card => canStart(card, now)).length },
    { value: "past", label: "Past", count: cards.filter(card => isPast(card, now)).length },
  ] as const;
}

const listOrder: Step[] = ["open", "waiting", "done", "missed"];

export function shownInterviews(cards: readonly StudentInterviewCard[], filter: InterviewFilter, now: number) {
  return cards.filter(card => filter === "all" || (filter === "open" ? canStart(card, now) : isPast(card, now)))
    .toSorted((a, b) => Math.min(2, listOrder.indexOf(stepOf(a, now))) - Math.min(2, listOrder.indexOf(stepOf(b, now)))
      || (isPast(a, now) ? Date.parse(b.closesAt) - Date.parse(a.closesAt) : Date.parse(a.closesAt) - Date.parse(b.closesAt)));
}

/** What one row of the list says. A mark never shows here. */
export function rowText(card: StudentInterviewCard, now: number) {
  const { state, closesAt, opensAt, durationSec } = card;
  if (state === "done") return { detail: durationSec === null ? "You finished this one" : `Took ${minutesText(durationSec)}`, status: "Sent to teacher" as const, action: null };
  if (canStart(card, now)) {
    if (state === "in_progress") return { detail: interviewCountdown(card, now) ?? "In progress", status: null, action: "Rejoin" as const };
    return { detail: `${state === "retake_open" ? "Your teacher gave you a retake. Open" : "Open"} until ${shortDateTime(closesAt)}`, status: null, action: state === "retake_open" ? "Start retake" as const : "Get ready" as const };
  }
  if (state === "preparing") {
    return { detail: opensAt ? interviewCountdown(card, now) ?? "Opens soon" : "Your teacher is still preparing this one", status: "Not open yet" as const, action: null };
  }
  if (state === "in_progress") return { detail: "The interview ended before you came back", status: "Closed" as const, action: null };
  return { detail: `Closed ${shortDate(closesAt)}. Your teacher can give you a retake`, status: "Missed" as const, action: null };
}

export function firstNameOf(fullName: string | null | undefined) {
  return fullName?.trim().split(/\s+/)[0] || null;
}

export function courseInterviews(cards: readonly StudentInterviewCard[], classroomId: string) {
  return cards.filter(({ assignment }) => assignment.classroomId === classroomId);
}

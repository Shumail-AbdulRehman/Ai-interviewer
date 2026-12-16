import type { StudentInterviewCard } from "./vivaTypes.ts";

const minuteMs = 60_000;
const slotTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export const resultsMessage = "Your teacher will receive the results";

function isJoinable(state: StudentInterviewCard["state"]) {
  return state === "open" || state === "retake_open" || state === "in_progress";
}

export function nextInterview(cards: readonly StudentInterviewCard[]) {
  const scheduled = cards
    .filter(({ state, opensAt }) => isJoinable(state) || (state === "preparing" && opensAt !== null))
    .sort((a, b) => Number(isJoinable(b.state)) - Number(isJoinable(a.state))
      || Date.parse(a.slotStartsAt ?? a.closesAt) - Date.parse(b.slotStartsAt ?? b.closesAt));

  return scheduled[0];
}

export function interviewBoundary(card: StudentInterviewCard) {
  if (card.state === "preparing" && card.opensAt) return Date.parse(card.opensAt);
  if (card.state === "in_progress" && card.rejoinUntil) return Date.parse(card.rejoinUntil);
  return Date.parse(card.closesAt);
}

export function interviewCountdown(card: StudentInterviewCard, now: number) {
  if (card.state === "preparing" && card.opensAt) {
    const minutes = Math.ceil((Date.parse(card.opensAt) - now) / minuteMs);
    if (minutes <= 0) return "Opening soon";

    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    const duration = [hours ? `${hours} h` : "", remainder ? `${remainder} min` : ""].filter(Boolean);
    return `Opens in ${duration.join(" ")}`;
  }

  if (!isJoinable(card.state)) return null;

  const boundary = interviewBoundary(card);
  const rejoining = card.state === "in_progress";
  if (now >= boundary) return rejoining ? "Rejoin window closed" : "Join window closed";

  const closingTime = slotTime.format(boundary);
  return rejoining ? `Rejoin by ${closingTime}` : `Open now, closes at ${closingTime}`;
}

export function interviewButton(card: StudentInterviewCard, now: number) {
  return {
    label: card.state === "in_progress" ? "Rejoin" : "Join interview",
    disabled: !isJoinable(card.state) || now >= interviewBoundary(card),
  };
}

import { canStart } from "./studentHomeModel.ts";
import type { StudentInterviewCard } from "./vivaTypes.ts";

/**
 * How the live page opens. The browser only plays sound after a click, so an address opened directly
 * goes to the sound check, and a reload in the middle of an interview asks for one click.
 */
export function liveEntry({ card, checked, clicked, now }: { card: StudentInterviewCard | undefined; checked: boolean; clicked: boolean; now: number }) {
  const rejoin = card?.state === "in_progress" && canStart(card, now);
  if (clicked && (checked || rejoin)) return "start";
  return rejoin ? "ask" : "check";
}

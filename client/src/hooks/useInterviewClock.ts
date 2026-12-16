import { useEffect, useState } from "react";
import { interviewBoundary } from "@/lib/myInterviewModel";
import type { StudentInterviewCard } from "@/lib/vivaTypes";

const refreshMs = 30_000;

/** The time now, moving on every half minute and exactly when an interview opens or closes. Then it asks for fresh data. */
export function useInterviewClock(cards: readonly StudentInterviewCard[] | undefined, updatedAt: number, refetch: () => unknown) {
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    if (!cards?.length) return;
    const boundaries = cards.filter(card => card.state !== "closed" && card.state !== "done"
      && (card.state !== "preparing" || card.opensAt !== null)).map(interviewBoundary);
    if (!boundaries.length) return;

    let lastTick = Date.now();
    let timer: number;
    const scheduleTick = () => {
      const boundary = Math.min(...boundaries.filter(time => time > lastTick));
      timer = window.setTimeout(() => {
        const time = Date.now();
        setClock(time);
        if (time >= boundary) void refetch();
        lastTick = time;
        scheduleTick();
      }, Math.max(0, Math.min(refreshMs, boundary - Date.now())));
    };
    scheduleTick();
    return () => window.clearTimeout(timer);
  }, [cards, refetch]);
  return Math.max(clock, updatedAt);
}

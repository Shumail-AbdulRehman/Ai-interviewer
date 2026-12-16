import { barHeights, labelledBar } from "@/lib/chartModel";
import { tipProps } from "./ChartTip";

export type DayBar = { key: string; label: string; count: number; tip: readonly string[]; now?: boolean };

/** Thin bars over a short axis, for counts per day or minutes per interview. */
export function DayBars({ bars, height = 170, labelAll = false }: { bars: readonly DayBar[]; height?: number; labelAll?: boolean }) {
  const counts = bars.map(({ count }) => count);
  const heights = barHeights(counts);
  const labelled = labelledBar(counts);
  return (
    <>
      <div className="cols-c" style={{ height }}>
        {bars.map(({ key, count, tip }, index) => (
          <span key={key} {...tipProps(...tip)}>
            {(labelAll || index === labelled) && count > 0 && count}
            <i className={count ? undefined : "f"} style={count ? { height: `${heights[index]}%` } : undefined} />
          </span>
        ))}
      </div>
      <div className="cols-x" aria-hidden="true">
        {bars.map(({ key, label, now }) => <span key={key} className={now ? "now" : undefined}>{label}</span>)}
      </div>
    </>
  );
}

import { barHeights } from "@/lib/chartModel";
import { tipProps } from "./ChartTip";

const students = (count: number) => `${count} ${count === 1 ? "student" : "students"}`;

/** Whole marks from 0 to 10. `mine` picks out one student's bar. */
export function Histogram({ distribution, mine }: { distribution: readonly number[]; mine?: number | null }) {
  const heights = barHeights(distribution, 90);
  const own = mine == null ? null : Math.floor(mine);
  return (
    <>
      <div className="hist" role="group" aria-label="How many students got each mark">
        {distribution.map((count, mark) => (
          <i key={mark} {...tipProps(mark === 10 ? "Mark 10" : `Mark ${mark} to ${mark}.9`, students(count))}
            className={own === null ? mark < 5 ? "l" : undefined : mark === own ? mark < 5 ? "l" : undefined : "dim"}
            style={{ height: `${heights[mark]}%` }}>
            {count > 0 && <span>{count}</span>}
          </i>
        ))}
      </div>
      <div className="ax" aria-hidden="true">{distribution.map((_, mark) => <span key={mark}>{mark}</span>)}</div>
    </>
  );
}

export function MiniHistogram({ distribution }: { distribution: readonly number[] }) {
  const heights = barHeights(distribution, 100);
  return (
    <span className="mini" role="img" aria-label={`Marks from 0 to 10: ${distribution.join(", ")}`}>
      {heights.map((height, mark) => <i key={mark} className={mark < 5 ? "r" : undefined} style={{ height: `${height}%` }} />)}
    </span>
  );
}

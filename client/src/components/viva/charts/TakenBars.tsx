import { shortLabel } from "@/lib/chartModel";
import { tipProps } from "./ChartTip";

export type TakenBar = { id: string; title: string; taken: number; missed: number; total: number };

export function TakenBars({ rows }: { rows: readonly TakenBar[] }) {
  return (
    <>
      <ul className="sb">
        {rows.map(({ id, title, taken, missed, total }) => {
          const rest = Math.max(0, total - taken - missed);
          return (
            <li key={id}>
              <span className="t" title={title}>{shortLabel(title, 16)}</span>
              <span className="bar3" {...tipProps(title, `${taken} taken`, `${missed} missed`, `${rest} not taken yet`)}>
                {taken > 0 && <i className="a" style={{ flex: taken }} />}
                {missed > 0 && <i className="b" style={{ flex: missed }} />}
                {(rest > 0 || total === 0) && <i className="c" style={{ flex: rest || 1 }} />}
              </span>
              <em>{taken} of {total}</em>
            </li>
          );
        })}
      </ul>
      <div className="lg mt-auto pt-[18px]">
        <span><i className="bg-blue" />Taken</span>
        <span><i className="bg-red" />Missed</span>
        <span><i className="bg-tile" />Not yet</span>
      </div>
    </>
  );
}

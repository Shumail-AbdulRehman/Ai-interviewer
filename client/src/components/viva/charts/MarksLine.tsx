import { useLayoutEffect, useRef, useState } from "react";
import { markPoints, markY, shortLabel, shownLabels, type LineBox } from "@/lib/chartModel";
import { tipProps } from "./ChartTip";

export type MarksPoint = { id: string; title: string; median: number; low: number; high: number };

const height = 232;

/** The median of each assignment over the middle half of the class. */
export function MarksLine({ points }: { points: readonly MarksPoint[] }) {
  const holder = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useLayoutEffect(() => {
    const element = holder.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const box: LineBox = { width, height, left: 26, right: 44, top: 14, bottom: 30 };
  const medians = markPoints(points.map(({ median }) => median), box);
  const highs = markPoints(points.map(({ high }) => high), box);
  const lows = markPoints(points.map(({ low }) => low), box);
  const labels = shownLabels(points.length, width);
  const last = points.length - 1;
  const lowest = points.reduce((best, point, index) => point.median < points[best].median ? index : best, 0);
  const path = (list: { x: number; y: number }[]) => list.map(({ x, y }) => `${x},${y}`).join(" ");

  return (
    <div ref={holder} className="min-w-0 overflow-hidden" style={{ height }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label="Median mark of each assignment">
        {[0, 5, 10].map(mark => (
          <g key={mark} aria-hidden="true">
            <line x1={box.left} x2={width - box.right + 14} y1={markY(mark, box)} y2={markY(mark, box)} stroke="var(--line)" />
            <text x={box.left - 9} y={markY(mark, box) + 4} textAnchor="end" className="tk">{mark}</text>
          </g>
        ))}
        {points.length > 1 && <polygon points={path([...highs, ...lows.toReversed()])} fill="var(--blue)" opacity=".1" />}
        <polyline points={path(medians)} fill="none" stroke="var(--blue)" strokeWidth="2" strokeLinejoin="round" />
        {points.map(({ id, title, median, low, high }, index) => {
          const { x, y } = medians[index];
          const atEnd = index === last;
          return (
            <g key={id}>
              {points.length === 1 && <line x1={x} x2={x} y1={highs[0].y} y2={lows[0].y} stroke="var(--blue)" strokeWidth="14" opacity=".1" />}
              <g className="pt" {...tipProps(title, `Median ${median.toFixed(1)}`, `Middle half of the class: ${low.toFixed(1)} to ${high.toFixed(1)}`)}>
                <rect x={x - 26} y={box.top} width="52" height={height - box.top} fill="transparent" />
                <circle cx={x} cy={y} r="5" fill="var(--blue)" stroke="var(--white)" strokeWidth="2" />
              </g>
              {labels[index] && (
                <text aria-hidden="true" x={atEnd && last > 0 ? width : index === 0 && last > 0 ? x - 8 : x} y={height - 6} className="tk"
                  textAnchor={last === 0 ? "middle" : atEnd ? "end" : index === 0 ? "start" : "middle"}>{shortLabel(title)}</text>
              )}
              {(atEnd || index === lowest) && (
                <text aria-hidden="true" x={atEnd ? x + 12 : x} y={atEnd ? y + 5 : y - 13} textAnchor={atEnd ? "start" : "middle"} className="vl">
                  {median.toFixed(1)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

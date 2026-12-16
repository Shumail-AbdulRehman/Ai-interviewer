import { trendPoints, trendY } from "@/lib/chartModel";

/** One student's or one course's marks in order, with a faint line at 5. */
export function Trend({ marks, width = 92, height = 40 }: { marks: readonly number[]; width?: number; height?: number }) {
  if (marks.length === 0) return null;
  const points = trendPoints(marks, width, height);
  const end = points[points.length - 1];
  return (
    <svg className="block" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`Marks in order: ${marks.map(mark => mark.toFixed(1)).join(", ")}`}>
      <line x1="0" x2={width} y1={trendY(5, height)} y2={trendY(5, height)} stroke="var(--line-strong)" />
      <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke="var(--ink-2)" strokeWidth="2"
        strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={end.x} cy={end.y} r="4.5" fill={marks[marks.length - 1] < 5 ? "var(--red)" : "var(--blue)"} stroke="var(--white)" strokeWidth="2" />
    </svg>
  );
}

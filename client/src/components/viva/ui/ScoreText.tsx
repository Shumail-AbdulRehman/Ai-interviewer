import type { ReactNode } from "react";

export function ScoreText({ score, fallback = "Not yet", outOf = false }: { score: number | null; fallback?: ReactNode; outOf?: boolean }) {
  if (score === null) return <span className="faint">{fallback}</span>;
  return <span className={score < 5 ? "sc low" : "sc"}>{score.toFixed(1)}{outOf && <small> / 10</small>}</span>;
}

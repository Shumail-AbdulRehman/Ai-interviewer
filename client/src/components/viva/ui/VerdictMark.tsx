import type { VerdictKind } from "@/lib/designTokens";

const marks = {
  understood: ["Understood", "u"],
  partly: ["Partly", "p"],
  not: ["Not understood", "x"],
  not_asked: ["Not asked", ""],
} satisfies Record<VerdictKind, [string, string]>;

export function VerdictMark({ verdict, name }: { verdict: VerdictKind; name?: string }) {
  const [label, shape] = marks[verdict];
  return <span role="img" aria-label={name ? `${name}: ${label.toLowerCase()}` : label} title={name ? `${name}: ${label}` : label} className={`v ${shape}`} />;
}

export function VerdictLabel({ verdict }: { verdict: VerdictKind }) {
  const [label, shape] = marks[verdict];
  return <span className="vt"><span aria-hidden="true" className={`v ${shape}`} />{label}</span>;
}

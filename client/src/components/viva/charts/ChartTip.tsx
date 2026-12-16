import { useEffect, useRef, useState } from "react";

type Tip = { lines: string[]; left: number; top: number; bottom: number };

/** One tooltip for every chart. A mark opts in with `tipProps`. */
export function tipProps(...lines: string[]) {
  return { "data-tip": lines.join("\n"), tabIndex: 0, role: "img", "aria-label": lines.join(", ") } as const;
}

export function ChartTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const show = (event: Event) => {
      const mark = event.target instanceof Element ? event.target.closest("[data-tip]") : null;
      const text = mark?.getAttribute("data-tip");
      if (!mark || !text) return setTip(null);
      const { left, width, top, bottom } = (mark.querySelector("circle") ?? mark).getBoundingClientRect();
      setTip({ lines: text.split("\n"), left: left + width / 2, top, bottom });
    };
    const hide = () => setTip(null);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") hide(); };
    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("focusout", hide);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!tip) return null;
  const [title, ...rest] = tip.lines;
  const above = tip.top > 110;
  return (
    <div ref={box} className="tip" aria-hidden="true" style={{
      left: `clamp(8px, ${tip.left}px, calc(100vw - 8px))`,
      top: above ? tip.top - 10 : tip.bottom + 10,
      translate: `${tip.left < 140 ? "0" : tip.left > window.innerWidth - 140 ? "-100%" : "-50%"} ${above ? "-100%" : "0"}`,
    }}>
      <b>{title}</b>
      {rest.map(line => <div key={line}>{line}</div>)}
    </div>
  );
}

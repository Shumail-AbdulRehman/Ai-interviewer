import type { ReactNode } from "react";
import { Spinner } from "./Spinner";

type Props = {
  tone?: "blue" | "amber" | "red" | "neutral";
  title: ReactNode;
  children?: ReactNode;
  spinning?: boolean;
  actions?: ReactNode;
  className?: string;
};

export function Notice({ tone = "neutral", title, children, spinning = false, actions, className = "" }: Props) {
  return (
    <div role={tone === "red" ? "alert" : "status"} className={`note ${tone} ${className}`}>
      {spinning && <Spinner />}
      <div className="g">
        <b>{title}</b>
        {children != null && <div className="mut">{children}</div>}
      </div>
      {actions}
    </div>
  );
}

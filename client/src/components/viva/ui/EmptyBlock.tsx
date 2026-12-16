import type { ReactNode } from "react";

export function EmptyBlock({ title, children, action, heading: Heading = "h2" }: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  heading?: "h2" | "h3";
}) {
  return (
    <div className="empty">
      <Heading>{title}</Heading>
      {children && <p className="mut">{children}</p>}
      {action && <div className="acts">{action}</div>}
    </div>
  );
}

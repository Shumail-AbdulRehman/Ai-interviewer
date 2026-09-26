import type { ReactNode } from "react";
type Props = { children: ReactNode; error?: boolean; action?: ReactNode };
export default function Feedback({ children, error = false, action }: Props) { return <div role={error ? "alert" : "status"} className={error ? "ui-notice-error" : "ui-notice"}><div>{children}</div>{action && <div className="mt-2">{action}</div>}</div>; }

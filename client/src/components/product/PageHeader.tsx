import type { ReactNode } from "react";

type Props = { title: string; description?: string; overline?: string; action?: ReactNode; children?: ReactNode };
export default function PageHeader({ title, description, overline, action, children }: Props) {
  return <header className="flex flex-wrap items-end justify-between gap-5">
    <div>{overline && <p className="ui-kicker mb-2">{overline}</p>}<h1 className="ui-page-title">{title}</h1>{description && <p className="ui-meta mt-3 max-w-2xl">{description}</p>}{children}</div>
    {action && <div>{action}</div>}
  </header>;
}

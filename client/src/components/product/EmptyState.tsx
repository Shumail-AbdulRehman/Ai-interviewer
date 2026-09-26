import type { ReactNode } from "react";
type Props = { title: string; description: string; action?: ReactNode };
export default function EmptyState({ title, description, action }: Props) { return <div className="border-t border-[var(--ui-rule)] py-12"><h2 className="ui-section-title">{title}</h2><p className="ui-meta mt-2 max-w-xl">{description}</p>{action && <div className="mt-5">{action}</div>}</div>; }

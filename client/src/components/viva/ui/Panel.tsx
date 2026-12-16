import { useId, type ReactNode } from "react";

/** A bordered card with a title, one grey line under it and something on the right. */
export function Panel({ title, note, aside, children, className = "" }: {
  title: ReactNode;
  note?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section className={`pan ${className}`} aria-labelledby={id}>
      <header>
        <div><h2 id={id}>{title}</h2>{note && <p>{note}</p>}</div>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function Stats({ items }: { items: readonly { label: string; value: ReactNode; note?: ReactNode }[] }) {
  return (
    <div className="kp">
      {items.map(({ label, value, note }) => (
        <div key={label}><span>{label}</span><b>{value}{note && <small> {note}</small>}</b></div>
      ))}
    </div>
  );
}

import type { ReactNode } from "react";
import { LuChevronLeft } from "react-icons/lu";
import { Link, type LinkProps } from "react-router-dom";
import { Button } from "./Button";
import { Notice } from "./Notice";

/** The white sheet beside the sidebar. */
export function Page({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return <main id="content" tabIndex={-1} aria-busy={busy || undefined} className="main">{children}</main>;
}

export function BackLink({ to, children }: { to: LinkProps["to"]; children: ReactNode }) {
  return <Link className="back" to={to}><LuChevronLeft aria-hidden="true" className="i" />{children}</Link>;
}

/** Where you are on the left, what you can do on the right. */
export function PageTop({ back, place, actions }: {
  back?: { label: string; to: LinkProps["to"] };
  place?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="top">
      {back ? <BackLink to={back.to}>{back.label}</BackLink> : <span className="faint">{place}</span>}
      {actions && <div className="acts">{actions}</div>}
    </div>
  );
}

export function PageError({ title, place, back, message, retrying, onRetry }: {
  title: string;
  place?: ReactNode;
  back?: { label: string; to: LinkProps["to"] };
  message: ReactNode;
  retrying?: boolean;
  onRetry?: () => void;
}) {
  return (
    <Page>
      <PageTop place={place} back={back} />
      <h1 tabIndex={-1}>{title}</h1>
      <Notice tone="red" title="This page could not be loaded" actions={onRetry && (
        <Button size="sm" disabled={retrying} onClick={onRetry}>Try again</Button>
      )}>{message}</Notice>
    </Page>
  );
}

export function NotFound() {
  return (
    <Page>
      <div className="top" />
      <h1 tabIndex={-1}>Page not found</h1>
      <p className="lead">This address does not lead anywhere, or the page is not yours to see.</p>
      <Button to="/" className="mt-6">Go home</Button>
    </Page>
  );
}

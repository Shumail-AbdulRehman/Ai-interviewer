import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="ui-auth">
    <aside className="ui-auth-context"><Link to="/" className="app-wordmark">AI Interviewer</Link><div><p className="ui-kicker">Assignment interviews</p><h2 className="mt-3 max-w-[15ch] font-serif text-[clamp(38px,4vw,58px)] leading-[1.1] tracking-[-.035em]">Understanding, in your own words.</h2><p className="mt-5 text-base leading-7 text-[var(--ui-secondary)]">Students submit their work and explain their decisions. Teachers review the evidence behind each finding.</p></div><p className="ui-meta">A focused workspace for classroom assessment.</p></aside>
    <div className="ui-auth-form-side"><div className="ui-auth-form"><Link to="/" className="app-wordmark mb-10 inline-block lg:hidden">AI Interviewer</Link>{children}</div></div>
  </div>;
}

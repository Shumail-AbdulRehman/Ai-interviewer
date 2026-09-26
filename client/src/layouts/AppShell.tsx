import { useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/api/platform.api";
import LogoutButton from "@/components/LogoutButton";
import { FiMenu, FiX } from "react-icons/fi";

type Me = { data: { accountRole: "TEACHER" | "STUDENT"; email: string; onboardingRequired: boolean } };

export default function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const mobileMenu = useRef<HTMLElement>(null);
  const location = useLocation();
  const me = useQuery({ queryKey: ["me"], queryFn: () => apiGet<Me>("/user/me"), retry: 1 });
  const role = me.data?.data.accountRole;
  const links = role === "TEACHER"
    ? [{ to: "/", label: "Classrooms" }]
    : [{ to: "/", label: "Overview" }, { to: "/student/assignments", label: "Assignments" }];

  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const menu = mobileMenu.current;
    const content = document.getElementById("app-content");
    if (content) content.inert = true;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => Array.from(menu?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []);
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMenuOpen(false); menuButton.current?.focus(); return; }
      if (event.key !== "Tab") return;
      const items = focusable();
      const first = items[0]; const last = items.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); if (content) content.inert = false; document.body.style.overflow = oldOverflow; };
  }, [menuOpen]);

  if (me.isPending) return <main className="app-centered-status" role="status">Loading your workspace…</main>;
  if (me.isError) return <main className="app-centered-status"><div><h1>Could not load your workspace</h1><p>Check your connection and try again.</p><button className="ui-button" onClick={() => void me.refetch()}>Retry</button></div></main>;
  if (me.data.data.onboardingRequired) return <Navigate to="/onboarding" replace state={{ from: location.pathname + location.search }} />;
  if (location.pathname.startsWith("/student/interviews/")) return <Outlet />;

  const nav = <nav aria-label="Primary navigation" className="app-nav">{links.map(({ to, label }) => <NavLink key={to} to={to} end={to === "/"} onClick={() => setMenuOpen(false)} className={({ isActive }) => `app-nav-link${isActive ? " is-active" : ""}`}>{label}</NavLink>)}</nav>;
  const account = <div className="app-account"><div className="app-account-meta"><span className="app-account-role">{role === "TEACHER" ? "Teacher" : "Student"}</span><span className="app-account-email" title={me.data.data.email}>{me.data.data.email}</span></div><LogoutButton /></div>;
  return <div className="app-shell">
    <a href="#app-content" className="app-skip">Skip to content</a>
    <header className="app-header"><div className="app-header-inner"><Link to="/" className="app-wordmark">AI Interviewer</Link>{nav}{account}<button ref={menuButton} type="button" className="app-mobile-toggle" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="mobile-nav" onClick={() => setMenuOpen(value => !value)}>{menuOpen ? <FiX aria-hidden="true" size={20} /> : <FiMenu aria-hidden="true" size={20} />}</button></div></header>
    {menuOpen && <><button type="button" className="app-menu-scrim" tabIndex={-1} aria-label="Close navigation" onClick={() => { setMenuOpen(false); menuButton.current?.focus(); }} /><aside id="mobile-nav" ref={mobileMenu} role="dialog" aria-modal="true" aria-label="Navigation" className="app-mobile-menu"><div className="app-menu-head"><Link to="/" className="app-wordmark" onClick={() => setMenuOpen(false)}>AI Interviewer</Link><button type="button" className="app-mobile-toggle" style={{ display: "inline-flex", marginLeft: 0 }} aria-label="Close navigation" onClick={() => { setMenuOpen(false); menuButton.current?.focus(); }}><FiX aria-hidden="true" size={20} /></button></div>{nav}{account}</aside></>}
    <div id="app-content" className="app-page" tabIndex={-1}><Outlet /></div>
  </div>;
}

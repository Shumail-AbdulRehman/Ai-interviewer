import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet, messageFor } from "@/api/platform.api";

type Item = { id: string; status: string; assignment: { id: string; title: string; opensAt: string; dueAt: string; classroom: { name: string; courseCode?: string | null } }; submission: { status: string } | null };
const labels: Record<string, string> = { UPCOMING: "Upcoming", SUBMISSION_REQUIRED: "Solution needed", INTERVIEW_AVAILABLE: "Interview available", RETAKE_AVAILABLE: "Retake available", IN_PROGRESS: "Interview in progress", COMPLETED: "Completed", MISSED: "Window closed" };
const priorities: Record<string, number> = { IN_PROGRESS: 0, INTERVIEW_AVAILABLE: 1, RETAKE_AVAILABLE: 2, SUBMISSION_REQUIRED: 3, UPCOMING: 4, COMPLETED: 5, MISSED: 6 };
const finished = (item: Item) => item.status === "COMPLETED" || item.status === "MISSED";
const action = (item: Item) => item.status === "IN_PROGRESS" ? "Continue" : item.status === "SUBMISSION_REQUIRED" ? "View solution" : item.status === "INTERVIEW_AVAILABLE" || item.status === "RETAKE_AVAILABLE" ? "Prepare interview" : "View assignment";
const date = (value: string) => new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));

export default function StudentAssignments() {
  const [showFinished, setShowFinished] = useState(false);
  const assignments = useQuery({ queryKey: ["student-assignments"], queryFn: () => apiGet<{ data: Item[] }>("/student/assignments"), retry: 1 });
  if (assignments.isPending) return <main className="ui-page" role="status"><h1 className="ui-page-title">Assignments</h1><div className="mt-8 h-16 animate-pulse bg-[var(--ui-subtle)]" /><div className="mt-2 h-16 animate-pulse bg-[var(--ui-subtle)]" /></main>;
  if (assignments.isError) return <main className="ui-page"><h1 className="ui-page-title">Could not load assignments</h1><p className="mt-3 text-[var(--ui-secondary)]">{messageFor(assignments.error)}</p><button className="ui-button mt-6" onClick={() => void assignments.refetch()}>Retry</button></main>;
  const items = [...assignments.data.data].sort((a, b) => (priorities[a.status] ?? 9) - (priorities[b.status] ?? 9) || Date.parse(a.assignment.dueAt) - Date.parse(b.assignment.dueAt));
  const activeCount = items.filter(item => !finished(item)).length;
  const visible = items.filter(item => showFinished || !finished(item));
  const grouped = new Map<string, { name: string; code: string | null; items: Item[] }>();
  for (const item of visible) {
    const course = item.assignment.classroom;
    const key = `${course.courseCode || ""}:${course.name}`;
    if (!grouped.has(key)) grouped.set(key, { name: course.name, code: course.courseCode || null, items: [] });
    grouped.get(key)!.items.push(item);
  }
  return <main className="ui-page"><header className="border-b border-[var(--ui-rule)] pb-6"><Link to="/" className="ui-link">← Overview</Link><div className="mt-5 flex flex-wrap items-end justify-between gap-4"><div><h1 className="ui-page-title">Assignments</h1><p className="ui-meta mt-2">{activeCount ? `${activeCount} active ${activeCount === 1 ? "assignment" : "assignments"}` : "Your coursework in one place"}</p></div>{items.some(finished) && <label className="flex min-h-11 items-center gap-2 text-sm font-medium"><input type="checkbox" checked={showFinished} onChange={event => setShowFinished(event.target.checked)} className="accent-[var(--ui-accent)]" />Show completed and closed</label>}</div></header>
    {!items.length ? <section className="py-12"><h2 className="ui-section-title">No assignments yet</h2><p className="mt-2 max-w-[55ch] text-[var(--ui-secondary)]">Your teacher’s published assignments will appear here after you join their classroom.</p></section> : !visible.length ? <section className="py-12"><h2 className="ui-section-title">All coursework is finished</h2><p className="mt-2 text-[var(--ui-secondary)]">Show completed and closed assignments to review them.</p></section> : [...grouped.values()].map(group => <section key={`${group.code}:${group.name}`} className="mt-9" aria-label={group.name}><div className="flex flex-wrap items-baseline gap-3 border-b border-[var(--ui-rule)] pb-3"><h2 className="ui-section-title">{group.name}</h2>{group.code && <span className="ui-meta"><bdi>{group.code}</bdi></span>}<span className="ui-meta ml-auto">{group.items.length} {group.items.length === 1 ? "assignment" : "assignments"}</span></div><ul>{group.items.map(item => <li key={item.id} className="grid gap-2 border-b border-[var(--ui-rule)] py-4 sm:grid-cols-[minmax(0,1fr)_11rem_8.5rem] sm:items-center sm:gap-5"><div className="min-w-0"><Link to={`/student/assignments/${item.assignment.id}`} className="text-base font-semibold text-[var(--ui-ink)] underline-offset-4 hover:text-[var(--ui-accent)] hover:underline" dir="auto">{item.assignment.title}</Link><p className="ui-meta mt-1 tabular-nums">{item.status === "UPCOMING" ? "Opens" : "Due"} {date(item.status === "UPCOMING" ? item.assignment.opensAt : item.assignment.dueAt)}</p></div><span className="text-sm text-[var(--ui-secondary)]">{labels[item.status] || item.status}</span><Link to={`/student/assignments/${item.assignment.id}`} className="ui-link flex min-h-11 items-center sm:justify-end">{action(item)} →</Link></li>)}</ul></section>)}
  </main>;
}

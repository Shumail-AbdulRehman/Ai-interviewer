import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { FiArrowLeft, FiSearch } from "react-icons/fi";
import { apiGet, messageFor } from "@/api/platform.api";

type Attempt = { id: string; attemptNumber: number; status: string; evaluation: { status: string } | null };
type Row = { id: string; student: { id: string; email: string; fullName: string | null }; status: string; submission: { status: string } | null; attempts: Attempt[]; primaryAttemptId: string | null };
type Results = { data: Row[]; assignment: { id: string; title: string; classroomId: string; dueAt: string }; pagination: { page: number; pageSize: number; total: number } };
const statusLabel = (status: string) => ({ COMPLETED: "Completed", MISSED: "Did not interview", SUBMISSION_REQUIRED: "Solution needed", INTERVIEW_AVAILABLE: "Ready to interview", RETAKE_AVAILABLE: "Retake available", IN_PROGRESS: "In progress", UPCOMING: "Upcoming", QUEUED: "Queued", PROCESSING: "Processing", READY: "Ready", FAILED: "Failed", CREATED: "Starting" }[status] || status.replaceAll("_", " ").toLowerCase());
const selectedAttempt = (row: Row, requestedId?: string) => row.attempts.find(item => item.id === requestedId) || row.attempts.find(item => item.id === row.primaryAttemptId) || row.attempts[0];

export default function AssignmentResults() {
  const { id = "" } = useParams();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const search = params.get("search") || "";
  const interview = params.get("interview") || "ALL";
  const evaluation = params.get("evaluation") || "ALL";
  const [input, setInput] = useState(search);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Results>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => { setInput(search); }, [search]);
  useEffect(() => {
    let active = true;
    apiGet<Results>(`/assignments/${id}/results?page=${page}&pageSize=25&search=${encodeURIComponent(search)}&interview=${encodeURIComponent(interview)}&evaluation=${encodeURIComponent(evaluation)}`)
      .then(value => { if (active) { setResult(value); setError(""); } })
      .catch(cause => { if (active) setError(messageFor(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, page, search, interview, evaluation, refresh]);
  const updateFilters = (changes: { search?: string; interview?: string; evaluation?: string; page?: string }) => {
    setLoading(true);
    setParams({ search: changes.search ?? search, interview: changes.interview ?? interview, evaluation: changes.evaluation ?? evaluation, page: changes.page ?? "1" });
  };
  const submit = (event: React.FormEvent) => { event.preventDefault(); if (input.trim() === search && page === 1) { setLoading(true); setRefresh(value => value + 1); } else updateFilters({ search: input.trim() }); };
  const returnTo = `${location.pathname}${location.search}`;
  const renderAttempt = (row: Row) => {
    const attempt = selectedAttempt(row, chosen[row.id]);
    if (!attempt) return <span className="ui-meta">No attempt</span>;
    const isPrimary = attempt.id === row.primaryAttemptId;
    return <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {row.attempts.length > 1 ? <label className="sr-only" htmlFor={`attempt-${row.id}`}>Attempt for {row.student.fullName || row.student.email}</label> : null}
      {row.attempts.length > 1 ? <select id={`attempt-${row.id}`} className="ui-field min-h-11 max-w-full text-sm" value={attempt.id} onChange={event => setChosen(current => ({ ...current, [row.id]: event.target.value }))}>{row.attempts.map(item => <option key={item.id} value={item.id}>Attempt {item.attemptNumber}{item.id === row.primaryAttemptId ? " · Primary" : ""}</option>)}</select> : <span>Attempt {attempt.attemptNumber}</span>}
      <span className="ui-meta">{isPrimary ? "Primary" : row.primaryAttemptId ? "Other attempt" : "Latest"} · {statusLabel(attempt.status)}</span>
    </div>;
  };
  const renderReview = (row: Row) => { const attempt = selectedAttempt(row, chosen[row.id]); return attempt ? <Link className="ui-link inline-flex min-h-11 items-center" to={`/attempts/${attempt.id}`} state={{ returnTo }}>Review attempt {attempt.attemptNumber}</Link> : <span className="ui-meta">No attempt yet</span>; };
  const renderEvaluation = (row: Row) => { const attempt = selectedAttempt(row, chosen[row.id]); return attempt?.evaluation ? statusLabel(attempt.evaluation.status) : "Not available"; };
  return <main className="ui-page ui-page-wide">
    <Link to={result ? `/classrooms/${result.assignment.classroomId}` : "/"} className="ui-link inline-flex min-h-11 items-center gap-2"><FiArrowLeft aria-hidden="true" /> Classroom</Link>
    <header className="mt-5 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--ui-rule)] pb-6"><div><p className="ui-meta">Assignment results</p><h1 className="ui-page-title mt-1" dir="auto">{result?.assignment.title || "Student results"}</h1></div>{result && <p className="ui-meta tabular-nums">{result.pagination.total} students match</p>}</header>
    <div className="mt-6"><form onSubmit={submit} role="search" className="flex flex-wrap items-end gap-3"><label className="min-w-[220px] flex-1 sm:max-w-sm"><span className="mb-1 block text-sm font-medium">Search students</span><span className="relative block"><FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ui-muted)]" aria-hidden="true" /><input className="ui-field w-full pl-10" value={input} onChange={event => setInput(event.target.value)} placeholder="Name or email" /></span></label><button className="ui-button-secondary min-h-11" type="submit">Search</button></form>
      <div className="mt-4 flex flex-wrap gap-3"><label className="text-sm font-medium">Interview status<select className="ui-field mt-1 block min-w-40" value={interview} onChange={event => updateFilters({ interview: event.target.value })}><option value="ALL">All</option><option value="NOT_STARTED">Not started</option><option value="IN_PROGRESS">In progress</option><option value="COMPLETED">Completed</option></select></label><label className="text-sm font-medium">Evaluation status<select className="ui-field mt-1 block min-w-40" value={evaluation} onChange={event => updateFilters({ evaluation: event.target.value })}><option value="ALL">All</option><option value="QUEUED">Queued</option><option value="PROCESSING">Processing</option><option value="READY">Ready</option><option value="FAILED">Failed</option></select></label></div>
      {(interview !== "ALL" || evaluation !== "ALL") && <p className="ui-meta mt-3">Filters match any attempt. The table shows the primary attempt when one is selected, otherwise the latest. Choose another attempt in its row to review it.</p>}
    </div>
    {error && <div role="alert" className="ui-notice-error mt-6">{error} <button className="ui-link ml-2" onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>Retry</button></div>}
    <section aria-label="Student results" className="mt-7">
      {loading && <p role="status" className="ui-meta py-8">Loading student results…</p>}
      {!loading && !error && !result?.data.length && <div className="border-t border-[var(--ui-rule)] py-10"><h2 className="ui-section-title">No students found</h2><p className="ui-meta mt-2">Try a different search or filter.</p></div>}
      {!loading && !error && Boolean(result?.data.length) && <>
        <div className="hidden overflow-x-auto md:block"><table className="w-full table-fixed border-collapse text-left text-sm"><thead><tr className="border-b border-[var(--ui-control-border)] text-[var(--ui-secondary)]"><th scope="col" className="w-[24%] px-3 py-3 font-semibold">Student</th><th scope="col" className="w-[15%] px-3 py-3 font-semibold">Solution</th><th scope="col" className="w-[26%] px-3 py-3 font-semibold">Interview</th><th scope="col" className="w-[15%] px-3 py-3 font-semibold">Evaluation</th><th scope="col" className="w-[20%] px-3 py-3 font-semibold">Review</th></tr></thead><tbody>{result?.data.map(row => <tr key={row.id} className="border-b border-[var(--ui-rule)] align-middle"><th scope="row" className="px-3 py-4 font-normal"><span className="block font-semibold" dir="auto">{row.student.fullName || row.student.email}</span><span className="ui-meta block break-all"><bdi>{row.student.email}</bdi></span></th><td className="px-3 py-4">{row.submission ? statusLabel(row.submission.status) : "Not submitted"}</td><td className="px-3 py-4">{renderAttempt(row)}<span className="ui-meta mt-1 block">Student: {statusLabel(row.status)}</span></td><td className="px-3 py-4">{renderEvaluation(row)}</td><td className="px-3 py-4">{renderReview(row)}</td></tr>)}</tbody></table></div>
        <div className="md:hidden">{result?.data.map(row => <article key={row.id} className="border-t border-[var(--ui-rule)] py-5"><h2 className="text-base font-semibold" dir="auto">{row.student.fullName || row.student.email}</h2><p className="ui-meta break-all"><bdi>{row.student.email}</bdi></p><dl className="mt-3 grid grid-cols-[100px_minmax(0,1fr)] items-start gap-x-3 gap-y-2 text-sm"><dt className="ui-meta">Solution</dt><dd>{row.submission ? statusLabel(row.submission.status) : "Not submitted"}</dd><dt className="ui-meta">Interview</dt><dd>{renderAttempt(row)}<span className="ui-meta mt-1 block">Student: {statusLabel(row.status)}</span></dd><dt className="ui-meta">Evaluation</dt><dd>{renderEvaluation(row)}</dd></dl><div className="mt-3">{renderReview(row)}</div></article>)}</div>
      </>}
    </section>
    {result && result.pagination.total > result.pagination.pageSize && <nav aria-label="Results pages" className="mt-6 flex items-center justify-end gap-3 text-sm"><button disabled={page <= 1} className="ui-button-secondary min-h-11 disabled:opacity-40" onClick={() => updateFilters({ page: String(page - 1) })}>Previous</button><span className="ui-meta tabular-nums">Page {page} of {Math.ceil(result.pagination.total / result.pagination.pageSize)}</span><button disabled={page * result.pagination.pageSize >= result.pagination.total} className="ui-button-secondary min-h-11 disabled:opacity-40" onClick={() => updateFilters({ page: String(page + 1) })}>Next</button></nav>}
  </main>;
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiDelete, apiGet, apiPost, messageFor } from "@/api/platform.api";
import ConfirmDialog from "@/components/product/ConfirmDialog";

type JoinRequest = { id: string; status: string; requestedAt: string; student: { email: string; fullName?: string | null } };
type Member = { id: string; joinedAt: string; user: { id: string; email: string; fullName?: string | null } };
type MemberResponse = { data: Member[]; pagination: { total: number; page: number; pageSize: number } };

export default function ClassroomRoster() {
  const { id = "" } = useParams();
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [members, setMembers] = useState<MemberResponse>();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [toRemove, setToRemove] = useState<Member | null>(null);
  const requestsHeading = useRef<HTMLHeadingElement>(null);
  const membersHeading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pending, roster] = await Promise.all([
        apiGet<{ data: JoinRequest[] }>(`/classrooms/${id}/join-requests`),
        apiGet<MemberResponse>(`/classrooms/${id}/members?page=${page}&pageSize=25`),
      ]);
      setRequests(pending.data.filter(request => request.status === "PENDING"));
      setMembers(roster);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setLoading(false);
    }
  }, [id, page]);
  useEffect(() => { void load(); }, [load]);

  const review = async (requestId: string, action: "approve" | "reject") => {
    setWorking(requestId); setError(""); setNotice("");
    try {
      await apiPost(`/classrooms/join-requests/${requestId}/${action}`);
      setNotice(action === "approve" ? "Student approved." : "Request rejected.");
      await load();
      requestAnimationFrame(() => requestsHeading.current?.focus());
    } catch (cause) { setError(messageFor(cause)); }
    finally { setWorking(""); }
  };
  const remove = async () => {
    if (!toRemove) return;
    setWorking(toRemove.id); setError(""); setNotice("");
    try {
      await apiDelete(`/classrooms/${id}/members/${toRemove.id}`);
      setNotice("Student removed from the classroom.");
      setToRemove(null);
      await load();
      requestAnimationFrame(() => membersHeading.current?.focus());
    } catch (cause) { setError(messageFor(cause)); }
    finally { setWorking(""); setToRemove(null); }
  };

  return <main className="ui-page mx-auto max-w-[1200px]">
    <nav aria-label="Breadcrumb" className="ui-meta mb-6"><Link className="ui-link" to="/">Classrooms</Link><span aria-hidden="true" className="mx-2">/</span><Link className="ui-link" to={`/classrooms/${id}`}>Classroom</Link><span aria-hidden="true" className="mx-2">/</span>Students</nav>
    <header className="border-b border-[var(--ui-rule)] pb-6"><h1 className="ui-page-title">Students</h1><p className="mt-3 text-[var(--ui-secondary)]">Approve requests and manage access to this classroom.</p></header>
    <nav aria-label="Classroom sections" className="mt-1 flex gap-8 border-b border-[var(--ui-rule)] text-sm font-semibold"><Link to={`/classrooms/${id}`} className="flex min-h-12 items-center text-[var(--ui-secondary)] hover:text-[var(--ui-accent)]">Assignments</Link><Link to={`/classrooms/${id}/roster`} aria-current="page" className="flex min-h-12 items-center border-b-2 border-[var(--ui-accent)] text-[var(--ui-accent)]">Students <span className="ml-2 font-normal text-[var(--ui-muted)]">{members?.pagination.total ?? "—"}</span></Link></nav>
    {error && <div role="alert" className="ui-notice-error mt-6">{error} <button type="button" className="ui-link ml-2" onClick={() => void load()}>Retry</button></div>}
    {notice && <p role="status" className="ui-notice mt-6">{notice}</p>}
    {loading ? <div className="mt-8 space-y-4" role="status" aria-label="Loading students"><div className="h-12 animate-pulse bg-[var(--ui-subtle)]" /><div className="h-20 animate-pulse bg-[var(--ui-subtle)]" /><div className="h-20 animate-pulse bg-[var(--ui-subtle)]" /></div> : <>
      <section className="mt-9" aria-labelledby="requests-heading"><div className="flex items-baseline gap-3"><h2 ref={requestsHeading} tabIndex={-1} id="requests-heading" className="ui-section-title">Join requests</h2><span className="ui-meta">{requests.length} pending</span></div>
        {requests.length ? <div className="ui-list mt-4">{requests.map(request => <article key={request.id} className="ui-row flex flex-wrap px-4 py-4 items-center justify-between gap-4"><div className="min-w-0"><h3 className="break-words text-base font-semibold" dir="auto">{request.student.fullName || request.student.email}</h3><p className="ui-meta mt-1 break-all"><bdi>{request.student.email}</bdi> · Requested <time dateTime={request.requestedAt}>{new Date(request.requestedAt).toLocaleString()}</time></p></div><div className="flex gap-2"><button type="button" disabled={Boolean(working)} className="ui-button" onClick={() => void review(request.id, "approve")}>{working === request.id ? "Working…" : "Approve"}</button><button type="button" disabled={Boolean(working)} className="ui-button-secondary" onClick={() => void review(request.id, "reject")}>Reject</button></div></article>)}</div> : <p className="mt-4 border-t border-[var(--ui-rule)] py-5 text-[var(--ui-secondary)]">No pending join requests.</p>}
      </section>
      <section className="mt-11" aria-labelledby="members-heading"><div className="flex items-baseline gap-3"><h2 ref={membersHeading} tabIndex={-1} id="members-heading" className="ui-section-title">Active students</h2><span className="ui-meta">{members?.pagination.total ?? 0} total</span></div>
        {members?.data.length ? <div className="ui-list mt-4"><div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_170px_90px] gap-4 border-b border-[var(--ui-rule)] px-4 py-3 text-sm font-semibold text-[var(--ui-secondary)] md:grid"><span>Name</span><span>Email</span><span>Joined</span><span>Action</span></div>{members.data.map(member => <article key={member.id} className="ui-row grid gap-x-4 gap-y-1 px-4 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_170px_90px] md:items-center"><strong className="min-w-0 break-words text-base" dir="auto">{member.user.fullName || member.user.email}</strong><span className="ui-meta min-w-0 break-all"><bdi>{member.user.email}</bdi></span><time className="ui-meta tabular-nums" dateTime={member.joinedAt}>Joined {new Date(member.joinedAt).toLocaleDateString()}</time><details className="relative justify-self-start"><summary className="ui-button-quiet cursor-pointer list-none">Actions</summary><div className="absolute right-0 z-30 min-w-44 border border-[var(--ui-rule)] bg-[var(--ui-paper)] p-1 shadow-[0_8px_28px_rgb(34_35_32_/_12%)]"><button type="button" disabled={Boolean(working)} className="flex min-h-11 w-full items-center px-3 text-left text-sm font-semibold text-[var(--ui-danger)] hover:bg-[var(--ui-danger-soft)]" onClick={() => setToRemove(member)}>Remove student</button></div></details></article>)}</div> : <p className="mt-4 border-t border-[var(--ui-rule)] py-5 text-[var(--ui-secondary)]">No active students yet. Generate an invite link from the Assignments page.</p>}
        {(members?.pagination.total ?? 0) > 25 && <nav aria-label="Roster pages" className="mt-5 flex flex-wrap items-center justify-end gap-3 text-sm"><button type="button" className="ui-button-secondary" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><span className="ui-meta tabular-nums">Page {page} of {Math.ceil((members?.pagination.total ?? 0) / 25)}</span><button type="button" className="ui-button-secondary" disabled={page * 25 >= (members?.pagination.total ?? 0)} onClick={() => setPage(value => value + 1)}>Next</button></nav>}
      </section>
    </>}
    <ConfirmDialog open={Boolean(toRemove)} title="Remove student?" description={`${toRemove?.user.fullName || toRemove?.user.email || "This student"} will lose access to this classroom and its assignments.`} confirmLabel="Remove student" destructive busy={Boolean(working)} onConfirm={() => void remove()} onCancel={() => setToRemove(null)} />
  </main>;
}

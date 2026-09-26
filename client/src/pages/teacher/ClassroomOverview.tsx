import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost, messageFor } from "@/api/platform.api";
import ConfirmDialog from "@/components/product/ConfirmDialog";

type Data = { data: { role: string; classroom: { id: string; name: string; courseCode?: string | null; description?: string | null; joinCodeLast4?: string; _count?: { memberships: number; joinRequests: number }; assignments: Array<{ id: string; title: string; status: string; dueAt: string }> } } };

export default function ClassroomOverview() {
  const { id = "" } = useParams();
  const [invite, setInvite] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [rotating, setRotating] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const classroom = useQuery({ queryKey: ["classroom", id], queryFn: () => apiGet<Data>(`/classrooms/${id}`), retry: 1 });

  const rotate = async () => {
    setRotating(true);
    setInviteError("");
    setInviteMessage("");
    try {
      const response = await apiPost<{ data: { invitePath: string } }>(`/classrooms/${id}/join-code/rotate`);
      const link = `${window.location.origin}${response.data.invitePath}`;
      setInvite(link);
      setConfirmRotate(false);
      try {
        await navigator.clipboard.writeText(link);
        setInviteMessage("New invite link copied.");
      } catch {
        setInviteMessage("New invite link generated. Copy it from the field below.");
      }
      void classroom.refetch();
    } catch (cause) {
      setInviteError(messageFor(cause));
    } finally {
      setRotating(false);
      setConfirmRotate(false);
    }
  };

  const copyInvite = async () => {
    if (!invite) return;
    try { await navigator.clipboard.writeText(invite); setInviteMessage("Invite link copied."); setInviteError(""); }
    catch { setInviteError("Select and copy the link from the field below."); }
  };

  if (classroom.isPending) return <main className="ui-page mx-auto max-w-[1200px]" role="status" aria-label="Loading classroom"><div className="h-10 w-72 animate-pulse bg-[var(--ui-subtle)]" /><div className="mt-12 h-56 animate-pulse bg-[var(--ui-subtle)]" /></main>;
  if (classroom.isError) return <main className="ui-page mx-auto max-w-[1200px]"><Link to="/" className="ui-link">← Classrooms</Link><h1 className="ui-page-title mt-7">Could not load classroom</h1><p className="mt-3 text-[var(--ui-secondary)]">{messageFor(classroom.error)}</p><button type="button" className="ui-button-secondary mt-6" onClick={() => void classroom.refetch()}>Retry</button></main>;

  const data = classroom.data.data;
  const assignments = data.classroom.assignments || [];
  const counts = data.classroom._count;
  return <main className="ui-page mx-auto max-w-[1200px]">
    <nav aria-label="Breadcrumb" className="ui-meta mb-6"><Link className="ui-link" to="/">Classrooms</Link><span aria-hidden="true" className="mx-2">/</span><span>{data.classroom.name}</span></nav>
    <header className="flex flex-wrap items-start justify-between gap-5 border-b border-[var(--ui-rule)] pb-6">
      <div className="min-w-0"><p className="ui-meta mb-2 font-semibold text-[var(--ui-accent)]"><bdi>{data.classroom.courseCode || "Classroom"}</bdi></p><h1 className="ui-page-title break-words" dir="auto">{data.classroom.name}</h1>{data.classroom.description && <p className="mt-3 max-w-[70ch] whitespace-pre-wrap text-[var(--ui-secondary)]" dir="auto">{data.classroom.description}</p>}</div>
      <Link className="ui-button shrink-0" to={`/classrooms/${id}/assignments/new`}>New assignment</Link>
    </header>
    <nav aria-label="Classroom sections" className="mt-1 flex gap-8 border-b border-[var(--ui-rule)] text-sm font-semibold">
      <Link to={`/classrooms/${id}`} aria-current="page" className="flex min-h-12 items-center border-b-2 border-[var(--ui-accent)] text-[var(--ui-accent)]">Assignments <span className="ml-2 font-normal text-[var(--ui-muted)]">{assignments.length}</span></Link>
      <Link to={`/classrooms/${id}/roster`} className="flex min-h-12 items-center text-[var(--ui-secondary)] hover:text-[var(--ui-accent)]">Students <span className="ml-2 font-normal text-[var(--ui-muted)]">{counts?.memberships ?? "—"}</span>{Boolean(counts?.joinRequests) && <span className="ml-2 rounded bg-[var(--ui-warning-soft)] px-1.5 py-0.5 text-xs text-[var(--ui-warning)]">{counts?.joinRequests} requests</span>}</Link>
    </nav>

    <section className="mt-9" aria-labelledby="assignments-heading">
      <div className="flex items-baseline justify-between gap-4"><h2 id="assignments-heading" className="ui-section-title">Assignments</h2><span className="ui-meta">{assignments.length} total</span></div>
      {assignments.length ? <div className="ui-list mt-4">
        <div className="hidden grid-cols-[minmax(0,1fr)_110px_180px_180px] gap-4 border-b border-[var(--ui-rule)] px-4 py-3 text-sm font-semibold text-[var(--ui-secondary)] md:grid"><span>Assignment</span><span>State</span><span>Due</span><span>Action</span></div>
        {assignments.map(assignment => <article key={assignment.id} className="ui-row grid gap-x-4 gap-y-2 px-4 py-4 md:grid-cols-[minmax(0,1fr)_110px_180px_180px] md:items-center">
          <div className="min-w-0"><h3 className="break-words text-base font-semibold" dir="auto">{assignment.title}</h3><p className="ui-meta mt-1 md:hidden">Due {new Date(assignment.dueAt).toLocaleString()}</p></div>
          <span className="ui-status w-fit">{assignment.status === "DRAFT" ? "Draft" : assignment.status === "PUBLISHED" ? "Published" : assignment.status.toLowerCase()}</span>
          <time className="ui-meta hidden tabular-nums md:block" dateTime={assignment.dueAt}>{new Date(assignment.dueAt).toLocaleString()}</time>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold"><Link className="ui-link" to={assignment.status === "DRAFT" ? `/assignments/${assignment.id}/edit` : `/assignments/${assignment.id}/results`}>{assignment.status === "DRAFT" ? "Edit draft" : "Results"}</Link>{assignment.status !== "DRAFT" && <Link className="ui-link" to={`/assignments/${assignment.id}/edit`}>Details</Link>}</div>
        </article>)}
      </div> : <div className="mt-4 border-t border-[var(--ui-rule)] py-10"><h3 className="text-lg font-semibold">No assignments yet</h3><p className="mt-2 text-[var(--ui-secondary)]">Start a draft to add the assignment material and prepare an interview rubric.</p><Link to={`/classrooms/${id}/assignments/new`} className="ui-link mt-4 inline-flex min-h-11 items-center font-semibold">Create an assignment →</Link></div>}
    </section>

    <section className="mt-12 border-t border-[var(--ui-rule)] pt-6" aria-labelledby="invite-heading">
      <details className="group"><summary id="invite-heading" className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-semibold marker:hidden">Invite students <span aria-hidden="true" className="text-[var(--ui-muted)] group-open:rotate-90">›</span></summary>
        <div className="max-w-[640px] pb-4 pt-2"><p className="text-sm text-[var(--ui-secondary)]">Students request access through this link. You approve each request before they join.</p>{data.classroom.joinCodeLast4 && <p className="ui-meta mt-2">Current link ends in <bdi>{data.classroom.joinCodeLast4}</bdi>. Generating a new link disables it.</p>}
          <button type="button" disabled={rotating} className="ui-button-secondary mt-5" onClick={() => setConfirmRotate(true)}>{rotating ? "Generating…" : data.classroom.joinCodeLast4 ? "Generate new invite link" : "Generate invite link"}</button>
          {invite && <div className="mt-5"><label htmlFor="invite-link" className="block text-sm font-semibold">New invite link</label><div className="mt-2 flex flex-wrap gap-2"><input id="invite-link" readOnly value={invite} onFocus={event => event.target.select()} className="ui-field min-w-0 flex-1" /><button type="button" className="ui-button-secondary" onClick={() => void copyInvite()}>Copy link</button></div></div>}
          {inviteMessage && <p role="status" className="mt-3 text-sm text-[var(--ui-success)]">{inviteMessage}</p>}{inviteError && <p role="alert" className="ui-notice-error mt-3">{inviteError}</p>}
        </div>
      </details>
    </section>
    <ConfirmDialog open={confirmRotate} title="Generate a new invite link?" description="The current link will stop working. Students who have already joined keep their access." confirmLabel="Generate new link" busy={rotating} destructive={Boolean(data.classroom.joinCodeLast4)} onConfirm={() => void rotate()} onCancel={() => setConfirmRotate(false)} />
  </main>;
}

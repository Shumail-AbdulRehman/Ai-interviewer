import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { apiGet, apiPost, messageFor } from "@/api/platform.api";
import Feedback from "@/components/product/Feedback";

type Preview = { data: { classroom: { name: string; courseCode?: string | null; description?: string | null }; state: "ALREADY_MEMBER" | "PENDING" | "CAN_REQUEST" } };
type RequestResult = { data: { status: "PENDING" | "ALREADY_MEMBER" } };

export default function JoinClassroom() {
  const { classCode = "" } = useParams();
  const queryClient = useQueryClient();
  const accountRole = queryClient.getQueryData<{ data: { accountRole: "TEACHER" | "STUDENT" } }>(["me"])?.data.accountRole;
  const [preview, setPreview] = useState<Preview["data"]>();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setInvalid(false);
    setPreview(undefined);
    apiGet<Preview>(`/classrooms/join-preview/${encodeURIComponent(classCode)}`)
      .then(response => { if (active) setPreview(response.data); })
      .catch(cause => {
        if (!active) return;
        const message = messageFor(cause);
        setInvalid(axios.isAxiosError(cause) && cause.response?.data?.code === "INVALID_JOIN_LINK");
        setError(message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [classCode, retry]);

  const request = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await apiPost<RequestResult>("/classrooms/join-requests", { code: classCode, note: note.trim() || undefined });
      setPreview(value => value ? { ...value, state: response.data.status === "ALREADY_MEMBER" ? "ALREADY_MEMBER" : "PENDING" } : value);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusy(false);
    }
  };

  return <main className="ui-page ui-page-narrow">
    <Link to="/" className="ui-link text-sm">← Back to workspace</Link>
    <div className="mt-8 border-t border-[var(--ui-rule)] pt-8">
      <p className="ui-kicker">Class invitation</p>
      {loading && <div role="status" className="mt-8"><div className="ui-skeleton h-4 w-32" /><div className="ui-skeleton mt-4 h-9 w-3/4" /><p className="ui-meta mt-6">Checking invitation…</p></div>}
      {preview && <>
        <p className="ui-meta mt-7 font-semibold uppercase tracking-wide">{preview.classroom.courseCode || "Classroom"}</p>
        <h1 tabIndex={-1} className="ui-page-title mt-2">{preview.classroom.name}</h1>
        {preview.classroom.description && <p className="mt-4 max-w-[65ch] whitespace-pre-wrap text-[var(--ui-secondary)]">{preview.classroom.description}</p>}
        <hr className="ui-rule my-8" />
        {preview.state === "ALREADY_MEMBER" && <section role="status"><h2 className="ui-section-title">You’re already in this class</h2><p className="ui-meta mt-2">Your assignments are available in your workspace.</p><Link className="ui-button mt-6" to="/student/assignments">View assignments</Link></section>}
        {preview.state === "PENDING" && <section role="status"><h2 className="ui-section-title">Request sent</h2><p className="ui-meta mt-2">Your teacher needs to approve it before you can access class work.</p><Link className="ui-link mt-6 inline-block" to="/">Back to workspace</Link></section>}
        {preview.state === "CAN_REQUEST" && (accountRole === "TEACHER" ? <section><h2 className="ui-section-title">Student account required</h2><p className="ui-meta mt-2">Class invitations are for students. You’re signed in with a teacher account.</p><Link className="ui-link mt-6 inline-block" to="/">Return to your workspace</Link></section> : <section><h2 className="ui-section-title">Request access</h2><p className="ui-meta mt-2">Your teacher will review your request before you can see assignments.</p><form onSubmit={request} className="mt-7 max-w-[540px]"><label htmlFor="join-note" className="block text-sm font-semibold">Note to teacher <span className="font-normal text-[var(--ui-muted)]">(optional)</span></label><textarea id="join-note" className="ui-field mt-2" rows={3} maxLength={300} value={note} onChange={event => setNote(event.target.value)} /><p className="ui-meta mt-2">Up to 300 characters.</p>{error && <div className="mt-5"><Feedback error>{error}</Feedback></div>}<button type="submit" disabled={busy} className="ui-button mt-6">{busy ? "Sending request…" : "Request to join"}</button></form></section>)}
      </>}
      {!loading && !preview && <section><h1 tabIndex={-1} className="ui-page-title mt-5">{invalid ? "This invitation is unavailable" : "Could not check this invitation"}</h1><p className="ui-meta mt-4">{invalid ? "The link may have expired or your teacher may have replaced it. Ask your teacher for a new invitation." : "Check your connection and try again. Your invitation will stay in the address bar."}</p>{!invalid && <button type="button" className="ui-button mt-6" onClick={() => setRetry(value => value + 1)}>Retry</button>}{invalid && <Link className="ui-link mt-6 inline-block" to="/">Back to workspace</Link>}</section>}
    </div>
  </main>;
}

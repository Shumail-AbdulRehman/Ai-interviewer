import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { FiArrowLeft, FiChevronDown, FiDownload } from "react-icons/fi";
import { apiGet, apiPost, messageFor } from "@/api/platform.api";

type Attempt = { id: string; attemptNumber: number; status: string; startedAt: string | null; endedAt: string | null; submissionVersion: number; participantId: string; primaryAttemptId: string | null; student: { email: string; fullName: string | null }; assignment: { id: string; title: string }; snapshotFiles: Array<{ id: string; name: string; bytes: number }>; objectives: Array<{ id: string; label: string }>; evaluationStatus: string | null };
type Message = { id: string; sequence: number; role: "USER" | "ASSISTANT"; kind: string; content: string; createdAt: string };
type Dimension = { objectiveId: string; level: string; summary: string; evidenceSequences: number[] };
type Evaluation = { status: string; failureCode: string | null; result: { overallLevel: string; confidence: string; dimensions: Dimension[]; strengths: string[]; missingConcepts: string[]; misconceptions: string[]; manualReviewFlags: string[] } | null };
type Panel = "review" | "transcript" | "files";
const readable = (value: string) => value.replaceAll("_", " ").toLowerCase();
const localTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";

export default function AttemptDetail() {
  const { id = "" } = useParams();
  const location = useLocation();
  const returnTo = typeof location.state?.returnTo === "string" && /^\/assignments\/[^/?#]+\/results(?:\?[^#]*)?$/.test(location.state.returnTo) ? location.state.returnTo : "";
  const [attempt, setAttempt] = useState<Attempt>();
  const [detailError, setDetailError] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [transcriptError, setTranscriptError] = useState("");
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [evaluationError, setEvaluationError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retakeOpen, setRetakeOpen] = useState(false);
  const [retakeDate, setRetakeDate] = useState("");
  const [panel, setPanel] = useState<Panel>("review");
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const [returnFinding, setReturnFinding] = useState("");
  const focusPending = useRef<string | null>(null);
  const load = useCallback(async () => {
    const [detail, transcript, report] = await Promise.allSettled([
      apiGet<{ data: Attempt }>(`/attempts/${id}`),
      apiGet<{ data: { messages: Message[] } }>(`/attempts/${id}/transcript`),
      apiGet<{ data: Evaluation | null }>(`/attempts/${id}/evaluation`),
    ]);
    if (detail.status === "fulfilled") { setAttempt(detail.value.data); setDetailError(""); } else setDetailError(messageFor(detail.reason));
    if (transcript.status === "fulfilled") { setMessages(transcript.value.data.messages); setTranscriptError(""); } else setTranscriptError(messageFor(transcript.reason));
    if (report.status === "fulfilled") { setEvaluation(report.value.data); setEvaluationError(""); } else setEvaluationError(messageFor(report.reason));
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!focusPending.current) return;
    const target = focusPending.current;
    const frame = requestAnimationFrame(() => {
      const element = document.getElementById(target);
      if (element) {
        element.focus({ preventScroll: true });
        element.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
        focusPending.current = null;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [panel, highlighted, returnFinding]);
  const selectPrimary = async () => { if (busy) return; setBusy(true); setActionError(""); try { await apiPost(`/attempts/${id}/select-primary`, { attemptId: id }); setNotice("This is now the primary attempt."); await load(); } catch (cause) { setActionError(messageFor(cause)); } finally { setBusy(false); } };
  const retryEvaluation = async () => { if (busy) return; setBusy(true); setActionError(""); try { await apiPost(`/attempts/${id}/evaluation/retry`); setNotice("Evaluation queued again."); await load(); } catch (cause) { setActionError(messageFor(cause)); } finally { setBusy(false); } };
  const downloadFile = async (assetId: string) => { try { const response = await apiGet<{ data: { url: string } }>(`/attempts/${id}/files/${assetId}/download`); window.location.assign(response.data.url); } catch (cause) { setActionError(messageFor(cause)); } };
  const grantRetake = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!attempt || !retakeDate || busy) return;
    const closesAt = new Date(retakeDate);
    if (!Number.isFinite(closesAt.getTime()) || closesAt.getTime() <= Date.now()) { setActionError("Choose a future closing time."); return; }
    setBusy(true); setActionError("");
    try { await apiPost(`/participants/${attempt.participantId}/retakes`, { opensAt: new Date().toISOString(), closesAt: closesAt.toISOString(), reason: "Teacher-approved retake" }); setNotice("Retake access granted."); setRetakeOpen(false); setRetakeDate(""); } catch (cause) { setActionError(messageFor(cause)); } finally { setBusy(false); }
  };
  const focusEvidence = (sequence: number, findingId: string) => { setPanel("transcript"); setHighlighted(sequence); setReturnFinding(findingId); focusPending.current = `message-${sequence}`; };
  const backToFinding = () => { setPanel("review"); focusPending.current = returnFinding; setHighlighted(null); };
  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, current: Panel) => {
    const tabs: Panel[] = ["review", "transcript", "files"];
    const key = event.key;
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(key)) return;
    event.preventDefault();
    const next = key === "Home" ? 0 : key === "End" ? tabs.length - 1 : (tabs.indexOf(current) + (key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setPanel(tabs[next]);
    document.getElementById(`tab-${tabs[next]}`)?.focus();
  };
  if (!attempt && !detailError) return <main className="ui-page ui-page-wide" role="status">Loading attempt review…</main>;
  if (!attempt) return <main className="ui-page mx-auto max-w-[1320px] px-4 py-8"><h1 className="ui-page-title">Attempt unavailable</h1><div role="alert" className="ui-notice-error mt-5">{detailError}</div><button className="ui-button-secondary mt-5" onClick={() => void load()}>Try again</button></main>;
  const objectives = new Map(attempt.objectives?.map(item => [item.id, item.label]) || []);
  const evidenceIds = new Set(messages.filter(message => message.role === "USER").map(message => message.sequence));
  const evaluationReady = evaluation?.status === "READY" && evaluation.result;
  return <main className="ui-page ui-page-wide">
    <Link to={returnTo || `/assignments/${attempt.assignment.id}/results`} className="ui-link inline-flex min-h-11 items-center gap-2"><FiArrowLeft aria-hidden="true" /> Assignment results</Link>
    <header className="mt-5 flex flex-wrap items-start justify-between gap-5 border-b border-[var(--ui-rule)] pb-6"><div><p className="ui-meta" dir="auto">{attempt.assignment.title} / Attempt {attempt.attemptNumber}</p><h1 className="ui-page-title mt-1" dir="auto">{attempt.student.fullName || attempt.student.email}</h1><p className="ui-meta mt-2">{readable(attempt.status)} · Submitted solution v{attempt.submissionVersion} · <bdi>{attempt.student.email}</bdi></p></div><details className="relative"><summary className="ui-button-secondary inline-flex min-h-11 cursor-pointer list-none items-center gap-2">Attempt actions <FiChevronDown aria-hidden="true" /></summary><div className="absolute right-0 z-30 mt-2 w-60 border border-[var(--ui-control-border)] bg-[var(--ui-paper)] p-2 shadow-[0_8px_28px_rgb(34_35_32_/_12%)]">{attempt.status === "COMPLETED" && attempt.primaryAttemptId !== attempt.id && <button disabled={busy} onClick={() => void selectPrimary()} className="ui-button-quiet w-full disabled:opacity-50" style={{ justifyContent: "flex-start" }}>Select as primary</button>}<button disabled={busy} onClick={() => setRetakeOpen(value => !value)} className="ui-button-quiet w-full disabled:opacity-50" style={{ justifyContent: "flex-start" }}>Grant retake</button></div></details></header>
    <div className="mt-3 flex flex-wrap gap-3 text-sm"><span className="ui-status">Attempt {attempt.attemptNumber}</span>{attempt.primaryAttemptId === attempt.id && <span className="ui-status">Primary attempt</span>}{attempt.startedAt && <span className="ui-meta">Started {new Date(attempt.startedAt).toLocaleString()}</span>}</div>
    {detailError && <div role="alert" className="ui-notice-error mt-4">Could not refresh attempt details: {detailError}</div>}
    {actionError && <div role="alert" className="ui-notice-error mt-4">{actionError}</div>}
    {notice && <p role="status" className="ui-notice mt-4">{notice}</p>}
    {retakeOpen && <form onSubmit={grantRetake} className="mt-6 max-w-xl border-t border-b border-[var(--ui-rule)] py-5"><h2 className="ui-section-title">New interview window</h2><p className="ui-meta mt-1">Access starts now. The existing attempt remains available.</p><label className="mt-4 block text-sm font-medium">Retake closes at ({localTimezone})<input required type="datetime-local" className="ui-field mt-2 block w-full" value={retakeDate} onChange={event => setRetakeDate(event.target.value)} /></label><div className="mt-4 flex gap-2"><button type="submit" disabled={busy || !retakeDate} className="ui-button disabled:opacity-50">{busy ? "Granting…" : "Grant access"}</button><button type="button" onClick={() => setRetakeOpen(false)} className="ui-button-secondary">Cancel</button></div></form>}
    <div className="mt-7 flex border-b border-[var(--ui-rule)] min-[1100px]:hidden" role="tablist" aria-label="Review sections">{(["review", "transcript", "files"] as const).map(item => <button key={item} id={`tab-${item}`} role="tab" tabIndex={panel === item ? 0 : -1} aria-controls={item === "files" ? "solution-files" : `panel-${item}`} aria-selected={panel === item} onKeyDown={event => onTabKeyDown(event, item)} onClick={() => setPanel(item)} className={`min-h-11 flex-1 border-b-2 px-3 text-sm font-semibold capitalize ${panel === item ? "border-[var(--ui-accent)] text-[var(--ui-accent)]" : "border-transparent text-[var(--ui-secondary)]"}`}>{item === "review" ? "Review" : item === "transcript" ? "Transcript" : `Files (${attempt.snapshotFiles?.length || 0})`}</button>)}</div>
    <div className="mt-6 min-[1100px]:grid min-[1100px]:grid-cols-[380px_minmax(480px,1fr)] min-[1100px]:gap-8">
      <section id="panel-review" role="tabpanel" aria-labelledby="review-heading" className={`${panel === "review" ? "block" : "hidden"} min-w-0 min-[1100px]:block`}><h2 id="review-heading" className="ui-section-title">Understanding review</h2>
        {evaluationError && <div role="alert" className="ui-notice-error mt-4">Evaluation could not load. <button className="ui-link" onClick={() => void load()}>Try again</button></div>}
        {!evaluationError && (!evaluation || !evaluationReady) && <div className="mt-5 border-t border-[var(--ui-rule)] py-5"><h3 className="font-semibold">{evaluation?.status === "FAILED" ? "Evaluation needs attention" : evaluation?.status === "PROCESSING" ? "Evaluation in progress" : evaluation?.status === "QUEUED" ? "Evaluation queued" : "Evaluation not available yet"}</h3><p className="ui-meta mt-2">The interview record and transcript remain available.</p>{evaluation?.status === "FAILED" ? <button disabled={busy} onClick={() => void retryEvaluation()} className="ui-button-secondary mt-4 disabled:opacity-50">{busy ? "Queuing…" : "Retry evaluation"}</button> : <button onClick={() => void load()} className="ui-link mt-4 min-h-11">Refresh status</button>}</div>}
        {evaluationReady && <><div className="mt-5 border-t border-[var(--ui-rule)] pt-5"><p className="ui-meta">Overall level</p><p className="mt-1 text-xl font-semibold capitalize">{readable(evaluation.result!.overallLevel)}</p><p className="ui-meta mt-2 capitalize">Confidence: {readable(evaluation.result!.confidence)}</p></div><div className="mt-6">{evaluation.result!.dimensions.map((dimension, index) => { const findingId = `finding-${index}`; return <section id={findingId} tabIndex={-1} key={`${dimension.objectiveId}-${index}`} className="border-t border-[var(--ui-rule)] py-5 focus:bg-[var(--ui-accent-soft)] focus:outline-none"><h3 className="text-base font-semibold" dir="auto">{index + 1}. {objectives.get(dimension.objectiveId) || `Assessment criterion ${index + 1}`}</h3><p className="mt-1 text-sm font-medium capitalize text-[var(--ui-secondary)]">{readable(dimension.level)}</p><p className="mt-3 text-sm leading-6" dir="auto">{dimension.summary}</p>{dimension.evidenceSequences.length ? <div className="mt-3 flex flex-wrap gap-2">{dimension.evidenceSequences.map(sequence => evidenceIds.has(sequence) ? <button key={sequence} onClick={() => focusEvidence(sequence, findingId)} className="ui-link min-h-11 px-1 text-sm">Answer {String(sequence).padStart(2, "0")}</button> : <span key={sequence} className="ui-meta">Answer {String(sequence).padStart(2, "0")} unavailable</span>)}</div> : <p className="ui-meta mt-3">No supporting answer cited</p>}</section>; })}</div>{([ ["Strengths", evaluation.result!.strengths], ["Missing concepts", evaluation.result!.missingConcepts], ["Misconceptions", evaluation.result!.misconceptions], ["Review flags", evaluation.result!.manualReviewFlags] ] as const).map(([heading, items]) => items.length ? <section key={heading} className="border-t border-[var(--ui-rule)] py-5"><h3 className="font-semibold">{heading}</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6">{items.map((item, index) => <li key={`${heading}-${index}`} dir="auto">{item}</li>)}</ul></section> : null)}</>}
        <div className="mt-4 hidden border-t border-[var(--ui-rule)] pt-5 min-[1100px]:block"><h3 className="font-semibold">Solution files</h3><p className="ui-meta mt-1">{attempt.snapshotFiles?.length || 0} files captured when this interview began</p><a className="ui-link mt-2 inline-flex min-h-11 items-center" href="#solution-files">View files</a></div>
      </section>
      <section id="panel-transcript" role="tabpanel" aria-labelledby="transcript-heading" className={`${panel === "transcript" ? "block" : "hidden"} min-w-0 min-[1100px]:block min-[1100px]:border-l min-[1100px]:border-[var(--ui-rule)] min-[1100px]:pl-8`}><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="transcript-heading" className="ui-section-title">Interview transcript</h2><span className="ui-meta tabular-nums">{messages.length} messages</span></div>{returnFinding && highlighted !== null && <button onClick={backToFinding} className="ui-link mt-2 inline-flex min-h-11 items-center gap-2 min-[1100px]:hidden"><FiArrowLeft aria-hidden="true" /> Back to finding</button>}
        {transcriptError && <div role="alert" className="ui-notice-error mt-4">Transcript could not load. <button className="ui-link" onClick={() => void load()}>Try again</button></div>}
        {!transcriptError && !messages.length && <p className="ui-meta mt-5">No transcript has been saved for this attempt.</p>}
        {!transcriptError && messages.map(message => <article id={`message-${message.sequence}`} tabIndex={-1} key={message.id} className={`border-t border-[var(--ui-rule)] py-5 focus:outline-2 focus:outline-[var(--ui-focus)] ${highlighted === message.sequence ? "bg-[var(--ui-accent-soft)] px-3" : ""}`}><div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm font-semibold">{message.role === "USER" ? "Student" : "Interviewer"} · {String(message.sequence).padStart(2, "0")}</span><time dateTime={message.createdAt} className="ui-meta tabular-nums">{new Date(message.createdAt).toLocaleTimeString()}</time></div><p dir="auto" className="mt-3 whitespace-pre-wrap break-words text-base leading-8">{message.content}</p></article>)}
      </section>
      <section id="solution-files" role="tabpanel" aria-labelledby="files-heading" className={`${panel === "files" ? "block" : "hidden"} min-w-0 min-[1100px]:col-span-2 min-[1100px]:mt-8 min-[1100px]:block min-[1100px]:border-t min-[1100px]:border-[var(--ui-rule)] min-[1100px]:pt-6`}><h2 id="files-heading" className="ui-section-title">Submitted solution files</h2><p className="ui-meta mt-1">Files captured when this interview began.</p>{attempt.snapshotFiles?.length ? <ul className="mt-3 max-w-3xl divide-y divide-[var(--ui-rule)]">{attempt.snapshotFiles.map(file => <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><span className="block break-all text-sm font-medium"><bdi>{file.name}</bdi></span><span className="ui-meta tabular-nums">{(file.bytes / 1024 / 1024).toFixed(2)} MB</span></div><button className="ui-link inline-flex min-h-11 items-center gap-2" onClick={() => void downloadFile(file.id)}><FiDownload aria-hidden="true" /> Download</button></li>)}</ul> : <p className="ui-meta mt-4">No solution files were recorded for this attempt.</p>}</section>
    </div>
  </main>;
}

import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost, messageFor } from "@/api/platform.api";
import ConfirmDialog from "@/components/product/ConfirmDialog";
import { useAssignmentInterviewVoice, type VoiceState } from "@/hooks/useAssignmentInterviewVoice";

type Attempt = { assignmentId: string; status: string; attemptNumber: number; finishBy: string | null; reservationExpiresAt: string | null; resumeUntil: string | null; interviewsAvailable: boolean };
type Assignment = { status: string; interviewsAvailable: boolean; assignment: { title: string; targetDurationMinutes: number; maxDurationMinutes: number }; submission: { version: number } | null };
const labels: Record<VoiceState, string> = { PREFLIGHT: "Audio check", READY: "Ready to start", CONNECTING: "Connecting to your interview…", THINKING: "Preparing the next question…", AI_SPEAKING: "Interviewer speaking · Microphone off", LISTENING: "Your turn. Take a moment, then answer.", USER_SPEAKING: "Listening to your answer", RECONNECTING: "Connection interrupted. Previously saved answers are preserved.", COMPLETING: "Saving your interview…", COMPLETED: "Your interview was submitted", ENDED: "Interview ended" };
const speaking = (state: VoiceState) => state === "LISTENING" || state === "USER_SPEAKING";

function Countdown({ deadline, fallback }: { deadline: string | null; fallback: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!deadline) return; const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, [deadline]);
  if (!deadline) return <>Up to {fallback} minutes</>;
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
  return <>{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")} remaining</>;
}

export default function StudentInterview() {
  const { attemptId = "" } = useParams();
  const isNew = attemptId === "preflight";
  const [preflightAssignmentId] = useState(() => new URLSearchParams(window.location.search).get("assignmentId") || "");
  const [activeAttemptId, setActiveAttemptId] = useState(isNew ? "" : attemptId);
  const [starting, setStarting] = useState(false);
  const startLock = useRef(false);
  const [startError, setStartError] = useState("");
  const attempt = useQuery({ queryKey: ["student-attempt", activeAttemptId], queryFn: () => apiGet<{ data: Attempt }>(`/student/attempts/${activeAttemptId}`), enabled: !!activeAttemptId, retry: 1 });
  const assignmentId = (isNew ? preflightAssignmentId : attempt.data?.data.assignmentId) || "";
  const assignment = useQuery({ queryKey: ["student-assignment", assignmentId], queryFn: () => apiGet<{ data: Assignment }>(`/student/assignments/${assignmentId}`), enabled: !!assignmentId, retry: 1 });
  const voice = useAssignmentInterviewVoice(activeAttemptId);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [heardTone, setHeardTone] = useState(false);
  const [started, setStarted] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [longWait, setLongWait] = useState(false);
  const [ending, setEnding] = useState(false);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { setLongWait(false); if (voice.state !== "THINKING" && voice.state !== "COMPLETING") return; const timer = window.setTimeout(() => setLongWait(true), 8000); return () => window.clearTimeout(timer); }, [voice.state]);

  if ((!isNew && attempt.isPending) || (assignment.isPending && !!assignmentId)) return <main className="ui-page" role="status"><div className="h-9 w-2/3 animate-pulse bg-[var(--ui-subtle)]" /><div className="mt-8 h-64 animate-pulse bg-[var(--ui-subtle)]" /></main>;
  if ((!isNew && attempt.isError) || assignment.isError || !assignmentId) return <main className="ui-page ui-page-narrow"><Link className="ui-link" to="/student/assignments">← Assignments</Link><h1 className="ui-page-title mt-6">Could not load interview</h1><p className="mt-3 text-[var(--ui-secondary)]">{!assignmentId ? "Assignment link is incomplete." : messageFor(attempt.error || assignment.error)}</p><button className="ui-button mt-6" onClick={() => { if (!isNew) void attempt.refetch(); void assignment.refetch(); }}>Retry</button></main>;
  const record: Attempt | undefined = isNew ? { assignmentId, status: "CREATED", attemptNumber: 1, finishBy: null, reservationExpiresAt: null, resumeUntil: null, interviewsAvailable: assignment.data?.data.interviewsAvailable ?? false } : attempt.data?.data;
  if (!record) return null;
  const begin = async () => {
    if (startLock.current) return;
    startLock.current = true; setStarting(true); setStartError("");
    try {
      let id = activeAttemptId;
      if (!id) { const response = await apiPost<{ data: { attemptId: string } }>(`/student/assignments/${assignmentId}/attempts`); id = response.data.attemptId; setActiveAttemptId(id); window.history.replaceState(window.history.state, "", `/student/interviews/${encodeURIComponent(id)}`); }
      setStarted(true); await voice.connect(id);
    } catch (cause) { setStartError(messageFor(cause)); }
    finally { startLock.current = false; setStarting(false); }
  };
  const title = assignment.data?.data.assignment.title || "Assignment interview";
  const completed = record.status === "COMPLETED" || voice.state === "COMPLETED";
  const expired = record.status === "CREATED" && !!record.reservationExpiresAt && Date.parse(record.reservationExpiresAt) <= now;
  const resumeExpired = !started && record.status === "IN_PROGRESS" && !!record.resumeUntil && Date.parse(record.resumeUntil) <= now;
  const terminal = ["ABANDONED", "TECHNICAL_FAILURE", "EXPIRED", "CANCELLED"].includes(record.status);
  const resumable = record.status === "IN_PROGRESS" && !resumeExpired;
  const activeRoom = started && !["PREFLIGHT", "READY", "ENDED", "COMPLETED"].includes(voice.state);

  if (completed) return <main className="ui-page ui-page-narrow min-h-dvh"><article className="mt-10 border-t-2 border-[var(--ui-ink)] pt-6"><p className="ui-meta">{title} · Attempt {record.attemptNumber}</p><h1 className="ui-page-title mt-4">Your interview was submitted</h1><p className="mt-4 max-w-[55ch] leading-7 text-[var(--ui-secondary)]">Your teacher can review your interview.</p><Link className="ui-button mt-8" to="/student/assignments">Back to assignments</Link></article></main>;
  if ((!record.interviewsAvailable && !resumable) || terminal || expired || resumeExpired || voice.state === "ENDED") {
    const heading = voice.state === "ENDED" ? "Interview ended" : terminal ? record.status === "TECHNICAL_FAILURE" ? "Interview stopped after a technical problem" : "This interview has ended" : expired ? "This reservation expired" : resumeExpired ? "The resume window has closed" : "Interviews are temporarily unavailable";
    const explanation = voice.state === "ENDED" ? "Your teacher can see the interview activity already saved. Contact them if you need another attempt." : expired ? "Your solution is still saved. Return to the assignment to start again if its window is open." : terminal || resumeExpired ? "Previously saved answers remain available to your teacher. Ask about a retake if needed." : "Your submitted solution remains saved. Return to your assignment for updates.";
    return <main className="ui-page ui-page-narrow min-h-dvh"><article className="mt-10 border-t-2 border-[var(--ui-ink)] pt-6"><p className="ui-meta">{title} · Attempt {record.attemptNumber}</p><h1 className="ui-page-title mt-4">{heading}</h1><p className="mt-4 max-w-[55ch] leading-7 text-[var(--ui-secondary)]">{explanation}</p>{voice.error && <p role="alert" className="ui-notice-error mt-5">{voice.error}</p>}<Link className="ui-button-secondary mt-8" to={`/student/assignments/${record.assignmentId}`}>Back to assignment</Link></article></main>;
  }

  return <main className="min-h-dvh bg-[var(--ui-canvas)] text-[var(--ui-ink)]"><div className="mx-auto flex min-h-dvh max-w-[1200px] flex-col px-4 py-5 sm:px-6 lg:px-10 lg:py-7"><header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--ui-rule)] pb-5"><div className="min-w-0"><h1 dir="auto" className="text-lg font-semibold sm:text-xl">{title}</h1><p className="ui-meta mt-1">Attempt {record.attemptNumber}</p></div><div className="flex flex-wrap items-center gap-4 sm:gap-6"><span className="text-sm font-medium tabular-nums text-[var(--ui-secondary)]"><Countdown deadline={voice.finishBy || record.finishBy} fallback={assignment.data?.data.assignment.maxDurationMinutes || 15} /></span>{activeRoom && <button className="ui-button-quiet text-[var(--ui-danger)]" onClick={() => setConfirmEnd(true)}>End interview</button>}</div></header>
    {!activeRoom ? <section className="mx-auto w-full max-w-[760px] flex-1 py-8 sm:py-10"><Link to={`/student/assignments/${record.assignmentId}`} className="ui-link">← Back to assignment</Link><h2 className="ui-page-title mt-6">Check your audio</h2><p className="mt-3 max-w-[65ch] text-[var(--ui-secondary)]">Choose a quiet place and check your microphone and speaker. The interview usually takes about {assignment.data?.data.assignment.targetDurationMinutes || 10} minutes.</p><p className="ui-meta mt-3">Solution revision {assignment.data?.data.submission?.version ?? "submitted"}. Your teacher can review the saved transcript. The microphone stays off while the interviewer speaks.</p>
      <ol className="mt-8 border-t border-[var(--ui-rule)]"><li className="grid gap-4 border-b border-[var(--ui-rule)] py-6 sm:grid-cols-[32px_minmax(0,1fr)]"><span className="text-lg font-semibold">1</span><div><h3 className="ui-section-title">Microphone</h3><p className="ui-meta mt-1">Allow access, then speak for two seconds so the level can be checked.</p><label className="mt-4 block text-sm font-semibold">Input device<select className="ui-field mt-2" value={voice.inputId} onChange={event => voice.setInputId(event.target.value)}><option value="">System default</option>{voice.inputs.filter(item => item.id).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><div className="mt-4 flex flex-wrap items-center gap-4"><button className="ui-button-secondary" onClick={() => void voice.prepare()}>{voice.calibrated ? "Check again" : "Allow microphone"}</button><span className="text-sm text-[var(--ui-secondary)]">{voice.calibrated && voice.micDetected ? "Microphone ready" : voice.calibrated ? "No clear input detected; check again" : "Waiting for check"}</span></div><div className="mt-4 h-1.5 max-w-64 overflow-hidden rounded bg-[var(--ui-subtle)]" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(voice.level * 1000))}><div className="h-full bg-[var(--ui-accent)]" style={{ width: `${Math.min(100, voice.level * 1000)}%` }} /></div></div></li>
      <li className="grid gap-4 border-b border-[var(--ui-rule)] py-6 sm:grid-cols-[32px_minmax(0,1fr)]"><span className="text-lg font-semibold">2</span><div><h3 className="ui-section-title">Speaker</h3><p className="ui-meta mt-1">Play the test tone, then confirm you heard it.</p><label className="mt-4 block text-sm font-semibold">Output device<select className="ui-field mt-2" value={voice.outputId} onChange={event => { voice.setOutputId(event.target.value); setHeardTone(false); }}><option value="">System default</option>{voice.outputs.filter(item => item.id).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><p className="ui-meta mt-2">If your browser cannot select a speaker, use your system audio settings.</p><button className="ui-button-secondary mt-4" onClick={() => void voice.testSpeaker()}>Play test tone</button><label className="mt-4 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={heardTone} onChange={event => setHeardTone(event.target.checked)} disabled={!voice.speakerTested} className="accent-[var(--ui-accent)]" />I heard the tone</label></div></li></ol>
      {voice.notice && <p className="ui-notice mt-5">{voice.notice}</p>}{(voice.error || startError) && <p role="alert" className="ui-notice-error mt-5">{voice.error || startError}</p>}<div className="mt-7 flex flex-wrap items-center gap-4"><button className="ui-button" disabled={!voice.calibrated || !voice.micDetected || !voice.speakerTested || !heardTone || starting || voice.state === "CONNECTING"} onClick={() => void begin()}>{starting ? "Starting…" : record.status === "IN_PROGRESS" ? "Resume interview" : "Start interview"}</button><span className="ui-meta">Starting uses an interview attempt.</span></div></section> :
    <section className="mx-auto flex w-full max-w-[840px] flex-1 flex-col py-7"><div className="flex flex-wrap items-center gap-x-5 gap-y-2"><p role="status" className="text-sm font-semibold text-[var(--ui-accent)]">{labels[voice.state]}</p><span className="ui-meta">Microphone {speaking(voice.state) ? "on" : "off"}</span><div className="h-1.5 w-24 overflow-hidden rounded bg-[var(--ui-subtle)]" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={speaking(voice.state) ? Math.min(100, Math.round(voice.level * 1000)) : 0}><div className="h-full bg-[var(--ui-accent)]" style={{ width: `${speaking(voice.state) ? Math.min(100, voice.level * 1000) : 0}%` }} /></div></div>{longWait && <p className="ui-meta mt-3">This is taking longer than usual. Keep this page open.</p>}
      <div className="mt-7 flex-1"><p className="ui-meta">Interviewer question</p><p dir="auto" className="mt-4 max-w-[48ch] text-[22px] font-medium leading-[1.7] sm:text-[26px] sm:leading-[1.55]">{voice.question || (voice.state === "RECONNECTING" ? "Reconnect to continue your question." : "The interviewer is preparing your first question.")}</p></div><section className="mt-7 border-t border-[var(--ui-rule)] pt-5" aria-labelledby="saved-answer"><h2 id="saved-answer" className="text-sm font-semibold">Latest saved answer</h2><p dir="auto" className="mt-3 max-w-[70ch] min-h-10 whitespace-pre-wrap text-base leading-7 text-[var(--ui-secondary)]">{voice.answer || "Your transcribed answer will appear after you finish speaking."}</p></section>
      {voice.notice && <p className="ui-notice mt-5">{voice.notice}</p>}{voice.error && <p role="alert" className="ui-notice-error mt-5">{voice.error}</p>}<div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ui-rule)] pt-5"><p className="ui-meta">Microphone: {voice.inputs.find(item => item.id === voice.inputId)?.label || "System default"}</p><div className="flex flex-wrap gap-3">{voice.hasPlaybackIssue && <button className="ui-button-secondary" onClick={() => void voice.retryPlayback()}>Retry playback</button>}{voice.state === "RECONNECTING" && <button className="ui-button" onClick={() => void voice.connect()}>Resume interview</button>}{voice.state === "USER_SPEAKING" && <button className="ui-button" onClick={voice.finishAnswer}>Finish answer</button>}</div></div></section>}
    <ConfirmDialog open={confirmEnd} title="End this interview?" description="Ending early records an incomplete attempt. You may need a teacher-granted retake to interview again." confirmLabel="End interview" cancelLabel="Keep interviewing" busy={ending} destructive onConfirm={() => { if (ending) return; setEnding(true); void voice.endInterview().finally(() => { setEnding(false); setConfirmEnd(false); }); }} onCancel={() => setConfirmEnd(false)} />
  </div></main>;
}

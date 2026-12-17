import { useEffect, useState, type CSSProperties } from "react";
import { LuPause, LuRepeat } from "react-icons/lu";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { useStudentInterviews } from "@/api/account";
import { MicrophoneLevel } from "@/components/viva/SetupCheck";
import { SpokenText } from "@/components/viva/SpokenText";
import { Brand, BrandMark, Button, ConfirmDialog, Opening } from "@/components/viva/ui";
import { useInterviewClock } from "@/hooks/useInterviewClock";
import { useVivaVoice } from "@/hooks/useVivaVoice";
import { liveEntry } from "@/lib/liveEntry";
import { interviewEnding, listeningFault, liveGuidance, lostConnection, topicProgressLabel } from "@/lib/liveViewModel";
import { vivaRoutes } from "@/lib/vivaRoutes";

function Talking() {
  return <i className="talk" aria-hidden="true">{[.4, .9, .6, 1, .5].map(height => <i key={height} style={{ "--l": height } as CSSProperties} />)}</i>;
}

function Thinking() {
  return <i className="dots" aria-hidden="true"><i /><i /><i /></i>;
}

function LostConnection({ voice }: { voice: Parameters<typeof lostConnection>[0] }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  const lost = lostConnection(voice, now);
  return lost && (
    <div className="my-auto max-w-[24em] py-6">
      <p className="text-[44px] leading-none font-semibold tracking-tight" role="timer" aria-label="Time left to come back">{lost.timeLeft}</p>
      <p className="mt-4 text-[19px]">left to come back. The interview clock has stopped.</p>
      <p className="mut mt-3">Check your Wi-Fi, or use mobile data. We keep trying to reconnect.</p>
      <p className="mut mt-1">{lost.returns}</p>
    </div>
  );
}

export function LiveInterviewScreen({ title, voice, onRetry }: {
  title: string;
  voice: Omit<ReturnType<typeof useVivaVoice>, "start">;
  onRetry: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const { phase, question, questionId, questionFinal, caption, topicIndex, topicCount, endReason, elapsedSec } = voice;
  const { status, turn, inConversation, examinerDetail, yourDetail, placeholder, timeCue, canRequestRepeat, canRequestTime } = liveGuidance(voice);
  const progress = topicProgressLabel(topicIndex, topicCount);
  const reconnecting = phase === "reconnecting" && topicCount > 0;
  const onStage = inConversation || phase === "closing" || reconnecting;
  const fault = listeningFault(voice.error?.code);
  const back = <Button variant={phase === "ended" ? "primary" : "secondary"} size="lg" to={vivaRoutes.student()}>Back to your interviews</Button>;

  if (phase === "ended") {
    const ending = interviewEnding(endReason, elapsedSec, topicCount, voice.error?.code);
    return (
      <main className="end min-h-dvh!">
        <div role="status">
          {ending.done && <span className="bigmark" aria-hidden="true"><i /><i /></span>}
          <h1 tabIndex={-1}>{ending.title}</h1>
          <p>{ending.detail}</p>
          {back}
        </div>
      </main>
    );
  }

  return (
    <div className="live" data-turn={onStage && !reconnecting ? turn : "think"}>
      <header className="bar">
        <div className="flex min-w-0 items-center"><Brand /><h1 tabIndex={-1} className="title truncate text-[15px]! tracking-normal!">{title}</h1></div>
        <div className="prog">
          {progress && <>
            <span className="tn">{progress}</span>
            <span className="seg5" aria-hidden="true">{Array.from({ length: topicCount }, (_, index) => <i key={index} className={index < topicIndex ? "d" : index === topicIndex ? "n" : undefined} />)}</span>
          </>}
          {onStage && phase !== "closing" && <Button size="sm" variant="quiet" onClick={() => setLeaving(true)}>Leave</Button>}
        </div>
      </header>
      <p role="status" className="sr">{status}</p>
      <div aria-live="polite" aria-atomic="true" className="sr">{onStage && questionFinal && <SpokenText key={questionId} text={question} />}</div>
      {onStage ? (
        <main className="stage">
          <div className="floor" aria-hidden="true" />
          <section className="half exm" aria-label="Examiner">
            <div className="who">
              {turn === "examiner" && !reconnecting ? <Talking /> : turn === "think" && <Thinking />}
              {reconnecting ? <span className="font-semibold! whitespace-normal text-inherit!">{status}</span> : <>Examiner {examinerDetail && <span>{examinerDetail}</span>}</>}
            </div>
            <p dir="auto" className={`q${question.length > 110 ? " long" : ""}`}><SpokenText text={question} /></p>
            <div className="ctl">{timeCue && <span className="cue" role="status">{timeCue}</span>}</div>
          </section>
          <section className="half yo" aria-label="You">
            <div className="who">
              {turn === "you" && !reconnecting ? <><Talking />Your turn {yourDetail && <span>{yourDetail}</span>}</> : "You"}
              <span className="ml-auto"><MicrophoneLevel level={voice.micLevel} /></span>
            </div>
            {reconnecting && voice.returnBy !== null ? <LostConnection voice={voice} /> : <div className={`ans${caption ? "" : " ph"}`}><p dir="auto">{caption ? <SpokenText text={caption} /> : placeholder}</p></div>}
            <div className="ctl">
              {inConversation && <>
                <Button disabled={!canRequestRepeat} onClick={voice.requestRepeat}><LuRepeat aria-hidden="true" className="i" />Repeat question</Button>
                <Button disabled={!canRequestTime} onClick={voice.requestTime}><LuPause aria-hidden="true" className="i" />I need a moment</Button>
              </>}
            </div>
          </section>
        </main>
      ) : (
        <main className="end min-h-0!">
          {phase === "error" ? (
            <div>
              <h2 className="text-[32px]">{status}</h2>
              <p className="mt-3">{fault ?? (voice.error?.code === "MICROPHONE_FAILED" ? "Check your microphone, then try again." : "Nothing you said is lost. Try again, or go back and rejoin.")}</p>
              <div className="acts">{!fault && <Button variant="primary" size="lg" onClick={onRetry}>Try again</Button>}{back}</div>
            </div>
          ) : (
            <div className="text-center"><span className="joining" aria-hidden="true"><BrandMark /></span><p>{status}</p></div>
          )}
        </main>
      )}
      <ConfirmDialog open={leaving && onStage} title="Leave the interview?" description="It ends here, and what you said so far is sent to your teacher. You can’t start again."
        cancelLabel="Keep going" confirmLabel="Leave and submit" onCancel={() => setLeaving(false)} onConfirm={() => { setLeaving(false); voice.leave(); }} />
    </div>
  );
}

function LiveSession({ assignmentId, title, onRetry }: { assignmentId: string; title: string; onRetry: () => void }) {
  const { start, ...voice } = useVivaVoice({ assignmentId });
  useEffect(() => { start(); }, [start]);
  return <LiveInterviewScreen title={title} voice={voice} onRetry={onRetry} />;
}

export default function LiveInterview() {
  const { assignmentId = "" } = useParams();
  const { state } = useLocation();
  const interviews = useStudentInterviews();
  const now = useInterviewClock(interviews.data, interviews.dataUpdatedAt, interviews.refetch);
  const [retry, setRetry] = useState(0);
  const [entered, setEntered] = useState<string | null>(null);
  const card = interviews.data?.find(({ assignment }) => assignment.id === assignmentId);
  // Decided once. The list changes while the interview runs.
  const entry = entered === assignmentId ? "start" : interviews.isPending ? "wait" : liveEntry({
    card, checked: state?.soundChecked === true, clicked: navigator.userActivation?.hasBeenActive ?? true, now,
  });
  if (entry === "start" && entered !== assignmentId) setEntered(assignmentId);

  const title = card?.assignment.title ?? "Interview";
  if (entry === "wait") return <Opening>Opening your interview</Opening>;
  if (entry === "check") return <Navigate replace to={vivaRoutes.getReady(assignmentId)} />;
  if (entry === "ask") {
    return (
      <main className="end min-h-dvh!">
        <div>
          <h1 tabIndex={-1}>Your interview is still open</h1>
          <p><b>{title}</b>. Go back in where you left off.</p>
          <Button variant="primary" size="lg" onClick={() => setEntered(assignmentId)}>Rejoin</Button>
        </div>
      </main>
    );
  }
  return <LiveSession key={`${assignmentId}:${retry}`} assignmentId={assignmentId} title={title} onRetry={() => setRetry(value => value + 1)} />;
}

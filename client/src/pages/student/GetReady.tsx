import { useNavigate, useParams } from "react-router-dom";
import { useAccount, useStudentInterviews } from "@/api/account";
import { SetupCheck } from "@/components/viva/SetupCheck";
import { BackLink, Brand, Button, Notice, Opening } from "@/components/viva/ui";
import { useInterviewClock } from "@/hooks/useInterviewClock";
import { plural } from "@/lib/shellModel";
import { canStart, rowText } from "@/lib/studentHomeModel";
import { vivaRoutes } from "@/lib/vivaRoutes";

export default function GetReady() {
  const { assignmentId = "" } = useParams();
  const navigate = useNavigate();
  const interviews = useStudentInterviews({ live: true });
  const { recordingDays, offlineLimits } = useAccount().data ?? {};
  const now = useInterviewClock(interviews.data, interviews.dataUpdatedAt, interviews.refetch);
  const card = interviews.data?.find(({ assignment }) => assignment.id === assignmentId);
  const closed = card && !canStart(card, now) ? rowText(card, now) : null;

  // The same picture as the moments before and after this one.
  if (interviews.isPending) return <Opening>Opening your interview</Opening>;
  return (
    <>
      <header className="bar"><Brand to={vivaRoutes.student()} /><span className="mut sm truncate">{card?.assignment.course}</span></header>
      <main className="focus">
        <BackLink to={vivaRoutes.student()}>Your interviews</BackLink>
        {!card ? (
          <>
            <h1 tabIndex={-1}>This interview could not be opened</h1>
            {interviews.isError ? <Notice tone="red" title="Check your connection and try again." actions={<Button size="sm" onClick={() => void interviews.refetch()}>Try again</Button>} />
              : <p className="sub">It may have been removed, or it belongs to another account.</p>}
          </>
        ) : closed ? (
          <>
            <h1 tabIndex={-1}>{card.state === "done" ? "You already took this one" : card.state === "preparing" ? "It is not open yet" : "This interview has closed"}</h1>
            <p className="sub"><b>{card.assignment.title}</b>. {closed.detail}.</p>
            <Button className="mt-7" size="lg" to={vivaRoutes.student()}>Back to your interviews</Button>
          </>
        ) : card.state === "in_progress" ? (
          <>
            <h1 tabIndex={-1}>Your interview is still open</h1>
            <p className="sub"><b>{card.assignment.title}</b>. {rowText(card, now).detail}.</p>
            <Button className="mt-7" variant="primary" size="lg" to={vivaRoutes.liveInterview(assignmentId)}>Rejoin</Button>
          </>
        ) : (
          <>
            <h1 tabIndex={-1}>Check your sound first</h1>
            <p className="sub">Then you’ll start <b>{card.assignment.title}</b>.</p>
            <div className="ready">
              <SetupCheck recordingDays={recordingDays} onStart={() => void navigate(vivaRoutes.liveInterview(assignmentId), { replace: true, state: { soundChecked: true } })} />
              <aside className="how" aria-labelledby="how-it-goes">
                <h2 id="how-it-goes">How it goes</h2>
                <ul>
                  <li><h3>You talk, it listens</h3><p>Answer out loud in English, Urdu or a mix. There is nothing to type or press.</p></li>
                  <li><h3>It takes up to 15 minutes</h3><p>Most are shorter. It only goes on while there is more to talk about.</p></li>
                  <li><h3>Question not clear?</h3><p>Just say so, in your own words and language. You’ll get the same question in easier words.</p></li>
                  <li><h3>Expect “why?”</h3><p>Follow-up questions are normal. They don’t mean you were wrong.</p></li>
                  <li><h3>Ask for time</h3><p>Say “give me a moment” or “can you repeat that?” whenever you need to.</p></li>
                  {offlineLimits && <li><h3>If your internet drops</h3><p>The interview waits for you. You can come back {plural(offlineLimits.returns, "time")}, within {plural(Math.round(offlineLimits.totalSec / 60), "minute")} in total.</p></li>}
                  <li><h3>Find a quiet place</h3><p>Noise makes your answers harder to hear.</p></li>
                </ul>
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}

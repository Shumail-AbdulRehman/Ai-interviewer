import { useState } from "react";
import { LuCheck } from "react-icons/lu";
import { Link } from "react-router-dom";
import { DayBars } from "@/components/viva/charts";
import { Button, EmptyBlock, Tabs } from "@/components/viva/ui";
import { shortLabel } from "@/lib/chartModel";
import { fullDateTime, minutesText } from "@/lib/dates";
import { interviewCountdown } from "@/lib/myInterviewModel";
import { plural } from "@/lib/shellModel";
import { filterOptions, interviewLengths, rowText, shownInterviews, type InterviewFilter, type Step } from "@/lib/studentHomeModel";
import { vivaRoutes } from "@/lib/vivaRoutes";
import type { StudentInterviewCard } from "@/lib/vivaTypes";

/** Rejoining goes straight back in. Everything else checks the sound first. */
function startPath({ assignment, state }: StudentInterviewCard) {
  return state === "in_progress" ? vivaRoutes.liveInterview(assignment.id) : vivaRoutes.getReady(assignment.id);
}

export function NextInterview({ card, now }: { card: StudentInterviewCard; now: number }) {
  const { assignment, state, closesAt, estimatedDurationSec } = card;
  const rejoin = state === "in_progress";
  return (
    <section className="hero" aria-labelledby="next-interview">
      <p className="course">{assignment.course}</p>
      <h2 id="next-interview">{assignment.title}</h2>
      <p className="due">
        {rejoin ? <>Your interview is still open. <b>{interviewCountdown(card, now)}</b></>
          : <>{state === "retake_open" && "Your teacher gave you a retake. "}Take it any time before <b><time dateTime={closesAt}>{fullDateTime(closesAt)}</time></b></>}
      </p>
      <div className="row">
        <Button variant="inverse" size="lg" to={startPath(card)}>{rejoin ? "Rejoin" : "Get ready"}</Button>
        <dl>
          <div><dt>Length</dt><dd>{estimatedDurationSec === undefined ? "5 to 12 min" : `About ${minutesText(estimatedDurationSec)}`}</dd></div>
          <div><dt>Attempts</dt><dd>One</dd></div>
          <div><dt>Answer in</dt><dd>English or Urdu</dd></div>
        </dl>
      </div>
    </section>
  );
}

const shapes: Record<Step, string> = { done: "d", open: "o", missed: "m", waiting: "" };

export function StepBar({ steps, label }: { steps: readonly Step[]; label: string }) {
  return <div className="us" role="img" aria-label={label}>{steps.map((step, index) => <i key={index} className={shapes[step]} />)}</div>;
}

export function StepLegend() {
  return (
    <div className="lg mt-auto pt-[14px]">
      <span><i className="bg-blue" />Finished</span>
      <span><i className="inset-ring-2 inset-ring-blue" />Open</span>
      <span><i className="inset-ring-2 inset-ring-red" />Missed</span>
      <span><i className="bg-tile" />Not open</span>
    </div>
  );
}

export function LengthBars({ cards, height = 150 }: { cards: readonly StudentInterviewCard[]; height?: number }) {
  return (
    <DayBars labelAll height={height} bars={interviewLengths(cards).map(({ id, title, minutes }) => ({
      key: id, label: shortLabel(title, 9), count: minutes, tip: [title, plural(minutes, "minute")],
    }))} />
  );
}

export function InterviewList({ title, cards, now, withCourse = false }: {
  title: string;
  cards: readonly StudentInterviewCard[];
  now: number;
  withCourse?: boolean;
}) {
  const [filter, setFilter] = useState<InterviewFilter>("all");
  const shown = shownInterviews(cards, filter, now);
  return (
    <section className="sec mt-[38px]!" aria-labelledby="all-interviews">
      <div className="sec-h"><h2 id="all-interviews">{title}</h2><Tabs label="Show" options={filterOptions(cards, now)} value={filter} onChange={setFilter} /></div>
      {shown.length === 0 ? <EmptyBlock heading="h3" title={filter === "open" ? "Nothing is open right now" : "No past interviews yet"} /> : (
        <ul className="rows">
          {shown.map(card => {
            const { assignment } = card;
            const { detail, status, action } = rowText(card, now);
            return (
              <li key={assignment.id}>
                <div className="g">
                  <h3 className="wrap-anywhere">{assignment.title}</h3>
                  <p>{withCourse && <><Link className="hover:text-blue" to={vivaRoutes.studentCourse(assignment.classroomId)}>{assignment.course}</Link>. </>}{detail}</p>
                </div>
                {action ? <Button to={startPath(card)} aria-label={`${action}: ${assignment.title}`}>{action}</Button>
                  : <span className={`st${status === "Missed" ? " red" : ""}`}>{card.state === "done" && <LuCheck aria-hidden="true" className="i" />}{status}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

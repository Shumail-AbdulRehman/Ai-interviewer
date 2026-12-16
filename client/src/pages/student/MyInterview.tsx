import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useAccount, useStudentCourses, useStudentInterviews } from "@/api/account";
import { InterviewList, LengthBars, NextInterview, StepBar, StepLegend } from "@/components/viva/StudentInterviews";
import { Button, EmptyBlock, Notice, Page, PageError, PageSkeleton, PageTop, Panel } from "@/components/viva/ui";
import { useInterviewClock } from "@/hooks/useInterviewClock";
import { fullDate } from "@/lib/dates";
import { comingUp, firstNameOf, heroCard, homeLead, interviewLengths, progressByCourse, progressOf } from "@/lib/studentHomeModel";
import { vivaRoutes } from "@/lib/vivaRoutes";
import type { StudentInterviewCard } from "@/lib/vivaTypes";

function ComingUp({ cards, now }: { cards: readonly StudentInterviewCard[]; now: number }) {
  const { days, bars } = comingUp(cards, now);
  return (
    <Panel title="Coming up" note="Each bar ends at the deadline">
      {bars.length === 0 ? <p className="mut my-auto py-6">No deadlines in the next days.</p> : (
        <div className="gantt">
          <div className="gd" aria-hidden="true">
            {days.map(({ key, day, weekend }, index) => <span key={key} className={index === 0 ? "t" : weekend ? "we" : undefined}>{index === 0 ? "Today" : day}</span>)}
          </div>
          {bars.slice(0, 4).map(({ id, title, when, span }, index) => (
            <Link key={id} className={`gb${index === 0 ? " p" : ""}`} to={vivaRoutes.getReady(id)} style={{ "--d": span } as CSSProperties} title={title}>
              <span>{title}</span><small>{when}</small>
            </Link>
          ))}
        </div>
      )}
    </Panel>
  );
}

export default function StudentHome() {
  const account = useAccount();
  const courses = useStudentCourses();
  const { data: cards, error, isPending, isFetching, dataUpdatedAt, refetch } = useStudentInterviews({ live: true });
  const now = useInterviewClock(cards, dataUpdatedAt, refetch);
  const name = firstNameOf(account.data?.fullName);
  const title = name ? `Hi ${name}` : "Your interviews";

  if (isPending) return <PageSkeleton title={title} />;
  if (!cards) return <PageError title={title} message={error?.message} retrying={isFetching} onRetry={() => void refetch()} />;

  const next = heroCard(cards, now);
  const overall = progressOf(cards, now);
  const lengths = interviewLengths(cards);
  const noCourse = courses.data?.length === 0 && cards.length === 0;
  return (
    <Page>
      <PageTop place={fullDate(new Date(now))} />
      <h1 tabIndex={-1}>{title}</h1>
      {cards.length > 0 && <p className="lead">{homeLead(cards, now)}</p>}
      {error && <Notice tone="red" title="Your interviews could not be refreshed" actions={<Button size="sm" disabled={isFetching} onClick={() => void refetch()}>Try again</Button>} />}
      {cards.length === 0 ? (
        <div className="mt-7">
          {noCourse ? (
            <EmptyBlock title="Join your first course" action={<Button variant="primary" to={vivaRoutes.joinCourse()}>Join a course</Button>}>
              Ask your teacher for the invite link. Your interviews show up here once they approve you.
            </EmptyBlock>
          ) : <EmptyBlock title="No interviews yet">Your interviews show up here when a teacher publishes an assignment.</EmptyBlock>}
        </div>
      ) : (
        <>
          <div className="g2 mt-[22px]!">
            {next ? <NextInterview card={next} now={now} /> : <ComingUp cards={cards} now={now} />}
            <Panel title="Your progress" aside={<span className="bigk">{overall.done}<small> of {overall.total}</small></span>}>
              <ul className="un -mt-2">
                {progressByCourse(cards, now).map(({ id, name, done, total, steps, label }) => (
                  <li key={id}>
                    <div className="l"><Link className="min-w-0 hover:text-blue" to={vivaRoutes.studentCourse(id)}><b className="wrap-anywhere">{name}</b></Link><span>{done} of {total} finished</span></div>
                    <StepBar steps={steps} label={label} />
                  </li>
                ))}
              </ul>
              <StepLegend />
            </Panel>
          </div>
          {(next || lengths.length > 0) && (
            <div className={next && lengths.length > 0 ? "g2" : "mt-4"}>
              {next && <ComingUp cards={cards} now={now} />}
              {lengths.length > 0 && <Panel title="Interview length" note={lengths.length === 1 ? "Minutes" : `Minutes, your last ${lengths.length}`}><LengthBars cards={cards} /></Panel>}
            </div>
          )}
          <InterviewList title="Your interviews" cards={cards} now={now} withCourse />
        </>
      )}
    </Page>
  );
}

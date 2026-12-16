import { useParams } from "react-router-dom";
import { useStudentCourses, useStudentInterviews } from "@/api/account";
import { InterviewList, LengthBars, NextInterview, StepBar, StepLegend } from "@/components/viva/StudentInterviews";
import { EmptyBlock, NotFound, Page, PageError, PageSkeleton, PageTop, Panel, Tile } from "@/components/viva/ui";
import { useInterviewClock } from "@/hooks/useInterviewClock";
import { courseInterviews, heroCard, homeLead, interviewLengths, progressOf } from "@/lib/studentHomeModel";
import { vivaRoutes } from "@/lib/vivaRoutes";

const home = { label: "Home", to: vivaRoutes.student() };

export default function StudentCourse() {
  const { classroomId = "" } = useParams();
  const courses = useStudentCourses();
  const interviews = useStudentInterviews({ live: true });
  const now = useInterviewClock(interviews.data, interviews.dataUpdatedAt, interviews.refetch);
  const course = courses.data?.find(({ id }) => id === classroomId);

  if (courses.isPending || interviews.isPending) return <PageSkeleton title={course?.name} />;
  const failed = !courses.data ? courses : !interviews.data ? interviews : null;
  if (failed) return <PageError title="Course" back={home} message={failed.error?.message} retrying={failed.isFetching} onRetry={() => void failed.refetch()} />;
  if (!course) return <NotFound />;

  const cards = courseInterviews(interviews.data ?? [], classroomId);
  const next = heroCard(cards, now);
  const progress = progressOf(cards, now);
  return (
    <Page>
      <PageTop back={home} />
      <div className="hd">
        <Tile name={course.name} large active />
        <div className="min-w-0"><h1 tabIndex={-1} className="wrap-anywhere">{course.name}</h1>{course.courseCode && <p className="meta">{course.courseCode}</p>}</div>
      </div>
      {cards.length === 0 ? <div className="mt-7"><EmptyBlock title="No interviews yet">They show up here when your teacher publishes an assignment.</EmptyBlock></div> : (
        <>
          {!next && <p className="lead mt-4!">{homeLead(cards, now)}</p>}
          <div className={next ? "g2 mt-[22px]!" : "mt-[22px] max-w-[560px]"}>
            {next && <NextInterview card={next} now={now} />}
            <Panel title="Your progress" aside={<span className="bigk">{progress.done}<small> of {progress.total}</small></span>}>
              <StepBar {...progress} />
              <StepLegend />
              {interviewLengths(cards).length > 0 && <><h3 className="mt-[22px] text-[15px]">Interview length, minutes</h3><LengthBars cards={cards} height={104} /></>}
            </Panel>
          </div>
          <InterviewList title="Interviews" cards={cards} now={now} />
        </>
      )}
    </Page>
  );
}

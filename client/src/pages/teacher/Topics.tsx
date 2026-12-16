import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useSearchParams } from "react-router-dom";
import { getClassView, getTopics } from "@/api/viva.api";
import { SpokenText } from "@/components/viva/SpokenText";
import { Button, EmptyBlock, Notice, Page, PageError, PageSkeleton, PageTop } from "@/components/viva/ui";
import { plural } from "@/lib/shellModel";
import { orderTopics, topicSourceLabel } from "@/lib/topicsModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";
import type { ApiError, TopicGuideView } from "@/lib/vivaTypes";

const title = "What students are asked about";

function TopicSection({ topic, number }: { topic: TopicGuideView["topics"][number]; number: number }) {
  const headingId = useId();
  const questions = [topic.openingQuestion, ...(topic.otherOpeners ?? []).map(({ text }) => text)];
  return (
    <section aria-labelledby={headingId} className="pan mt-4 wrap-anywhere">
      <header>
        <div><h2 id={headingId}>{number}. {topic.name}</h2><p>{topicSourceLabel(topic.source)}</p></div>
        {topic.kind === "extra" && <span className="st">Asked if there is time</span>}
      </header>
      <div className="grid gap-x-10 gap-y-6 min-[900px]:grid-cols-2">
        <div>
          <h3 className="text-[15px]">A student should be able to explain</h3>
          <ul className="dash">{topic.understandingPoints.map(({ id, text }) => <li key={id}>{text}</li>)}</ul>
        </div>
        <div>
          <h3 className="text-[15px]">Mistakes the examiner listens for</h3>
          {topic.wrongBeliefs.length ? <ul className="dash">{topic.wrongBeliefs.map(({ id, text }) => <li key={id}>{text}</li>)}</ul>
            : <p className="faint mt-2">None listed for this topic.</p>}
        </div>
      </div>
      <div className="mt-6 rounded-(--r) bg-shell px-[18px] py-4">
        <h3 className="faint text-[13.5px]! font-medium!">{questions.length > 1 ? "First question. Each student gets one of these" : "First question"}</h3>
        {questions.map(question => (
          <p key={question} dir="auto" className="mt-2 whitespace-pre-wrap"><SpokenText text={question} /></p>
        ))}
      </div>
    </section>
  );
}

export default function Topics() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const assignment = useQuery({ queryKey: vivaKeys.class(id), queryFn: () => getClassView(id), select: ({ header }) => header });
  const guide = useQuery<TopicGuideView, ApiError>({ queryKey: vivaKeys.topics(id), queryFn: () => getTopics(id), retry: false });
  const courseId = assignment.data?.classroomId ?? params.get("classroomId");
  const back = { label: assignment.data?.title ?? "Assignment", to: vivaRoutes.assignment(id, courseId ? courseSearch(courseId) : "") };
  const topics = orderTopics(guide.data?.topics ?? []);
  const unavailable = guide.error?.code === "TOPICS_UNAVAILABLE" || (guide.isSuccess && topics.length === 0);

  if (guide.isPending) return <PageSkeleton />;
  if (!unavailable && !guide.data) return <PageError title={title} back={back} message={guide.error?.message} retrying={guide.isFetching} onRetry={() => void guide.refetch()} />;
  return (
    <Page>
      <PageTop back={back} />
      <div className="max-w-[980px]">
        <h1 tabIndex={-1}>{title}</h1>
        {unavailable ? (
          <div className="mt-7"><EmptyBlock title="The topics are not ready yet" action={<Button disabled={guide.isFetching} onClick={() => void guide.refetch()}>Check again</Button>}>They show up here when preparation finishes.</EmptyBlock></div>
        ) : (
          <>
            <p className="lead mb-7 max-w-[62ch] wrap-anywhere">{plural(topics.length, "topic")} from <bdi>{guide.data?.pdfName}</bdi>. Everyone is judged on the same points, and follow-up questions come from each student’s own answers.</p>
            {guide.isError && <Notice tone="red" title="The topics could not be refreshed">{guide.error.message}</Notice>}
            {topics.map((topic, index) => <TopicSection key={topic.id} topic={topic} number={index + 1} />)}
          </>
        )}
      </div>
    </Page>
  );
}

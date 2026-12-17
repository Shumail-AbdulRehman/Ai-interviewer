import { useEffect, useId, useRef, useState } from "react";
import { mutationOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LuMessagesSquare } from "react-icons/lu";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTeacherCourseInfo } from "@/api/account";
import { getTeacherCourse } from "@/api/courses.api";
import { getClassView, getReport, giveRetakes, resolveReview, retryMarking, setScore } from "@/api/viva.api";
import { Histogram, Trend } from "@/components/viva/charts";
import { ProbeTrail } from "@/components/viva/ProbeTrail";
import { RetakeFeedback, RetakePanel } from "@/components/viva/RetakePanel";
import { Transcript } from "@/components/viva/Transcript";
import { Button, Notice, Page, PageError, PageSkeleton, PageTop, ScoreText, VerdictLabel, VerdictMark } from "@/components/viva/ui";
import { classStudents } from "@/lib/classSummary";
import { shortDateTime } from "@/lib/dates";
import { disconnectionsText, reportPollInterval, reviewReasonLabels, scoreOverrideLimits, validateScoreOverride } from "@/lib/studentReportModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";
import type { ApiError, ClassView, GiveRetakesBody, RetakesResponse, SetScoreBody, StudentReport as Report } from "@/lib/vivaTypes";

type RefreshReport = (change: Partial<Report>) => Promise<void>;

// oxlint-disable-next-line react/only-export-components -- The report unit test exercises the same mutation as the page.
export function scoreOverrideMutation(attemptId: string, refresh: RefreshReport, onSaved: () => void) {
  return mutationOptions<void, ApiError, SetScoreBody>({
    mutationKey: vivaKeys.setScore(attemptId),
    mutationFn: body => setScore(attemptId, body),
    async onSuccess(_, body) {
      await refresh({ teacherScore: body.score, teacherReason: body.reason });
      onSaved();
    },
  });
}

function ChangeMark({ report, refresh }: { report: Report; refresh: RefreshReport }) {
  const id = useId();
  const mark = report.teacherScore ?? report.aiScore;
  const [open, setOpen] = useState(false);
  const [score, setScoreText] = useState("");
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const scoreField = useRef<HTMLInputElement>(null);
  const reasonField = useRef<HTMLInputElement>(null);
  const save = useMutation(scoreOverrideMutation(report.attempt.id, refresh, () => close()));
  const { body, errors } = validateScoreOverride(score, reason);
  const shown = submitted ? errors : undefined;
  useEffect(() => { if (open) scoreField.current?.focus(); }, [open]);

  function toggle() {
    if (open) return close();
    save.reset();
    setScoreText(mark?.toFixed(1) ?? "");
    setReason("");
    setSubmitted(false);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <>
      <button ref={trigger} type="button" className="btn w-full" aria-expanded={open} aria-controls={open ? id : undefined} disabled={save.isPending} onClick={toggle}>Change mark</button>
      {open && (
        <form id={id} noValidate className="reveal mt-4" onSubmit={event => {
          event.preventDefault();
          if (save.isPending) return;
          setSubmitted(true);
          if (body) save.mutate(body);
          else (errors?.score ? scoreField : reasonField).current?.focus();
        }}>
          <label htmlFor={`${id}-score`}>New mark</label>
          <input ref={scoreField} className="in" id={`${id}-score`} type="number" inputMode="decimal" min={scoreOverrideLimits.min} max={scoreOverrideLimits.max} step={scoreOverrideLimits.step}
            value={score} onChange={event => setScoreText(event.target.value)} aria-invalid={Boolean(shown?.score)} aria-describedby={shown?.score ? `${id}-score-error` : undefined} />
          {shown?.score && <p id={`${id}-score-error`} role="alert" className="err">{shown.score}</p>}
          <label htmlFor={`${id}-reason`} className="mt-3">Reason</label>
          <input ref={reasonField} className="in" id={`${id}-reason`} placeholder="Kept with the mark" maxLength={scoreOverrideLimits.reasonMax}
            value={reason} onChange={event => setReason(event.target.value)} aria-invalid={Boolean(shown?.reason)} aria-describedby={shown?.reason ? `${id}-reason-error` : undefined} />
          {shown?.reason && <p id={`${id}-reason-error`} role="alert" className="err">{shown.reason}</p>}
          {save.error && <p role="alert" className="err">The mark was not saved. {save.error.message}</p>}
          <Button type="submit" variant="primary" className="mt-3 w-full" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save mark"}</Button>
          {report.aiScore !== null && <p className="hint">The examiner’s {report.aiScore.toFixed(1)} stays on record.</p>}
        </form>
      )}
    </>
  );
}

function CourseMarks({ courseId, attemptId }: { courseId: string; attemptId: string }) {
  const { data } = useQuery({ queryKey: vivaKeys.course(courseId), queryFn: () => getTeacherCourse(courseId) });
  const marks = data?.students.find(({ marks }) => marks.some(mark => mark.attemptId === attemptId))?.marks.filter(({ score }) => score !== null) ?? [];
  if (!data || marks.length < 2) return null;
  const label = ({ assignmentId, score }: typeof marks[number]) => `${data.assignments.find(({ id }) => id === assignmentId)?.title ?? ""} ${score?.toFixed(1)}`;
  return (
    <div className="my-[22px]">
      <p className="sm mut mb-1">Marks in this course</p>
      <Trend marks={marks.map(({ score }) => score ?? 0)} width={264} height={76} />
      <div className="faint sm flex justify-between gap-4"><span>{label(marks[0])}</span><span className="text-right">{label(marks[marks.length - 1])}</span></div>
    </div>
  );
}

function MarkColumn({ report, classView, courseId, refresh }: { report: Report; classView?: ClassView; courseId?: string; refresh: RefreshReport }) {
  const { aiScore, teacherScore, teacherReason, topics, attempt, scoreStatus } = report;
  const score = teacherScore ?? aiScore;
  return (
    <aside aria-label="Mark">
      {score === null ? <p className="text-[26px] font-semibold tracking-tight">{attempt.markingStatus === "marking" ? "Marking…" : scoreStatus === "INCOMPLETE" ? "Not enough to mark" : "No mark yet"}</p>
        : <div className={`big${score < 5 ? " text-red" : ""}`}>{score.toFixed(1)}<small> / 10</small></div>}
      {teacherScore !== null && <p className="sm mut mt-3">You changed this mark{aiScore !== null && ` from ${aiScore.toFixed(1)}`}.{teacherReason && <> <span dir="auto">“{teacherReason}”</span></>}</p>}
      {score !== null && scoreStatus === "INCOMPLETE" && <p className="sm mut mt-3">The interview ended early, so this mark is based on fewer answers.</p>}
      {score !== null && classView && classView.median !== null && (
        <div className="mt-[22px]"><p className="sm mut">Where this mark sits in the class</p><Histogram distribution={classView.distribution} mine={score} /></div>
      )}
      <ul className="jump">
        {topics.map(({ id, name, verdict }) => <li key={id}><a href={`#topic-${id}`}><VerdictMark verdict={verdict} /><span className="min-w-0 wrap-anywhere">{name}</span></a></li>)}
        <li><a href="#transcript"><LuMessagesSquare aria-hidden="true" className="i w-[15px]!" />Full transcript</a></li>
      </ul>
      {courseId && <CourseMarks courseId={courseId} attemptId={attempt.id} />}
      {attempt.markingStatus !== "marking" && <ChangeMark report={report} refresh={refresh} />}
    </aside>
  );
}

function TopicSection({ topic, studentName }: { topic: Report["topics"][number]; studentName: string }) {
  const { id, name, verdict, finding, evidenceLine, steps } = topic;
  const weak = verdict === "not" || verdict === "partly";
  const quoted = evidenceLine && !steps.some(({ answer }) => answer?.includes(evidenceLine)) ? evidenceLine : null;
  const note = finding ?? quoted;
  return (
    <section className="topic" id={`topic-${id}`} aria-labelledby={`topic-${id}-title`}>
      <div className="topic-h"><h2 id={`topic-${id}-title`} className="wrap-anywhere">{name}</h2><VerdictLabel verdict={verdict} /></div>
      {note && <p className="mut mt-2 max-w-[62ch]">{note}</p>}
      {finding && quoted && <p className="mut mt-2 max-w-[62ch]" dir="auto">{quoted}</p>}
      {weak ? <ProbeTrail topic={topic} studentName={studentName} /> : steps.length > 0 && (
        <details className="mt-3"><summary className="link w-fit cursor-pointer">See the questions and answers</summary><ProbeTrail topic={topic} studentName={studentName} /></details>
      )}
    </section>
  );
}

function ReportContent({ report, knownCourseId }: { report: Report; knownCourseId?: string }) {
  const queryClient = useQueryClient();
  const { student, attempt, needsReview, reviewReasons, topics } = report;
  const { id, assignmentId, participantId, startedAt, durationSec, markingStatus, connectionLost } = attempt;
  const [givingRetake, setGivingRetake] = useState(false);
  const disconnected = disconnectionsText(attempt);
  const { data: classView } = useQuery({ queryKey: vivaKeys.class(assignmentId), queryFn: () => getClassView(assignmentId) });
  const courseId = classView?.header.classroomId ?? knownCourseId;
  const timeZone = useTeacherCourseInfo(courseId)?.timezone;
  const search = courseId ? courseSearch(courseId) : "";
  const reportKey = vivaKeys.report(id);

  async function refresh(change: Partial<Report>) {
    queryClient.setQueryData<Report>(reportKey, current => current && { ...current, ...change });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: reportKey }),
      queryClient.invalidateQueries({ queryKey: vivaKeys.class(assignmentId) }),
      queryClient.invalidateQueries({ queryKey: vivaKeys.courses() }),
    ]);
  }

  const review = useMutation<void, ApiError>({ mutationKey: vivaKeys.resolveReview(id), mutationFn: () => resolveReview(id), onSuccess: () => refresh({ needsReview: false }) });
  const retry = useMutation<void, ApiError>({
    mutationKey: vivaKeys.retryMarking(id), mutationFn: () => retryMarking(id), onSuccess: () => refresh({ attempt: { ...attempt, markingStatus: "marking" } }),
  });

  const retake = useMutation<RetakesResponse, ApiError, GiveRetakesBody>({
    mutationKey: vivaKeys.giveRetakes(assignmentId), mutationFn: body => giveRetakes(assignmentId, body),
    onSuccess: async () => {
      setGivingRetake(false);
      await refresh({});
    },
  });

  const rows = classStudents(classView?.students ?? [], "all", "").filter(row => row.attemptId);
  const exact = rows.findIndex(row => row.attemptId === id || row.markingAttemptId === id);
  const sameName = rows.filter(row => row.name === student.name && row.roll === student.roll);
  const current = exact >= 0 ? exact : sameName.length === 1 ? rows.indexOf(sameName[0]) : -1;
  const previousId = current > 0 ? rows[current - 1].attemptId : null;
  const nextId = current >= 0 ? rows[current + 1]?.attemptId : null;
  const firstName = student.name.includes("@") ? "Student" : student.name.trim().split(/\s+/)[0] || "Student";

  return (
    <Page>
      <PageTop back={{ label: classView?.header.title ?? "Assignment", to: vivaRoutes.assignment(assignmentId, search) }} actions={rows.length > 1 && <>
        {previousId ? <Button to={vivaRoutes.report(previousId, search)}>Previous</Button> : <Button disabled>Previous</Button>}
        {nextId ? <Button to={vivaRoutes.report(nextId, search)}>Next student</Button> : <Button disabled>Next student</Button>}
      </>} />
      <h1 tabIndex={-1} className="wrap-anywhere">{student.name}</h1>
      <p className="meta">
        {student.roll && <span>{student.roll}</span>}
        {startedAt && <time dateTime={startedAt}>{shortDateTime(startedAt, timeZone)}</time>}
        {durationSec !== null && <span>{Math.floor(durationSec / 60)} min {durationSec % 60} s</span>}
        {disconnected && <span>{disconnected}</span>}
      </p>
      {markingStatus === "marking" && <Notice tone="blue" spinning title="Marking this interview.">It takes about a minute. The transcript is below.</Notice>}
      {markingStatus === "marking_failed" && (
        <Notice tone="red" title="This interview could not be marked" actions={
          <Button size="sm" disabled={retry.isPending} onClick={() => retry.mutate()}>{retry.isPending ? "Starting…" : "Mark again"}</Button>
        }>{retry.error?.message ?? "Nothing is lost. The transcript is below."}</Notice>
      )}
      <div className="rep">
        <MarkColumn report={report} classView={classView} courseId={courseId} refresh={refresh} />
        <div className="min-w-0">
          {report.summary && <p className="sum">{report.summary}</p>}
          {needsReview && (
            <Notice tone="amber" title="Check this mark." actions={<>
              {connectionLost && participantId && !retake.data && <Button size="sm" aria-expanded={givingRetake} onClick={() => { retake.reset(); setGivingRetake(open => !open); }}>Give retake</Button>}
              <Button size="sm" disabled={review.isPending} onClick={() => review.mutate()}>{review.isPending ? "Saving…" : "Mark is fine"}</Button>
            </>}>
              {reviewReasonLabels(reviewReasons).join(" ")}{review.error && <span role="alert" className="err block">{review.error.message}</span>}
            </Notice>
          )}
          {givingRetake && participantId && (
            <div className="mt-4"><RetakePanel participantIds={[participantId]} pending={retake.isPending} error={retake.error?.message} timeZone={timeZone}
              onCancel={() => setGivingRetake(false)} onSubmit={body => retake.mutate(body)} /></div>
          )}
          {retake.data && participantId && <RetakeFeedback result={retake.data} students={[{ participantId, name: student.name }]} />}
          {markingStatus === "marked" && topics.map(topic => <TopicSection key={topic.id} topic={topic} studentName={firstName} />)}
          <Transcript report={report} studentName={firstName} />
          {report.earlierAttempts?.length > 0 && (
            <section className="topic" aria-labelledby="earlier">
              <h2 id="earlier">Earlier interviews</h2>
              <ul className="rows mt-3">
                {report.earlierAttempts.map(({ attemptId, takenAt, score }) => (
                  <li key={attemptId}><Link className="link g" to={vivaRoutes.report(attemptId, search)}>{takenAt ? shortDateTime(takenAt, timeZone) : "Earlier interview"}</Link><ScoreText score={score} fallback="No mark" /></li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </Page>
  );
}

function ReportPage({ attemptId, courseId }: { attemptId: string; courseId?: string }) {
  const result = useQuery<Report, ApiError>({
    queryKey: vivaKeys.report(attemptId),
    queryFn: () => getReport(attemptId),
    refetchInterval: query => reportPollInterval(query.state.data?.attempt.markingStatus),
  });
  if (result.isPending) return <PageSkeleton />;
  if (!result.data) {
    return <PageError title="Student report" back={{ label: "Assignments", to: courseId ? vivaRoutes.courseAssignments(courseId) : vivaRoutes.teacher() }}
      message={result.error.message} retrying={result.isFetching} onRetry={() => void result.refetch()} />;
  }
  return <ReportContent report={result.data} knownCourseId={courseId} />;
}

export default function StudentReport() {
  const { attemptId = "" } = useParams();
  const [params] = useSearchParams();
  return <ReportPage key={attemptId} attemptId={attemptId} courseId={params.get("classroomId") ?? undefined} />;
}

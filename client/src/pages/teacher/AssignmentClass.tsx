import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LuDownload } from "react-icons/lu";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTeacherCourseInfo } from "@/api/account";
import { getClassView, giveRetakes } from "@/api/viva.api";
import { DayBars, Histogram } from "@/components/viva/charts";
import { RetakeFeedback, RetakePanel } from "@/components/viva/RetakePanel";
import {
  Avatar, Button, EmptyBlock, Notice, Page, PageError, PageSkeleton, PageTop, ScoreText, StatusTag, Tabs, VerdictMark,
} from "@/components/viva/ui";
import { classFilter, classStudents, classSummary, marksCsv, studentCount, type ClassFilter } from "@/lib/classSummary";
import { classViewPollInterval, topicCountsLabel } from "@/lib/classViewModel";
import { fullDate, fullDateTime, shortDateTime } from "@/lib/dates";
import { downloadCsv } from "@/lib/download";
import { interviewDays, isClosed, lengthText, stillToFinish, windowText } from "@/lib/resultsModel";
import { plural } from "@/lib/shellModel";
import { firstFlaggedAttemptId, missedParticipantIds } from "@/lib/teacherHomeModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";
import type { ClassView, GiveRetakesBody, StudentRow } from "@/lib/vivaTypes";

const backTo = (classroomId?: string) => ({ label: "Assignments", to: classroomId ? vivaRoutes.courseAssignments(classroomId) : vivaRoutes.teacher() });

function Topics({ topics }: { topics: ClassView["topics"] }) {
  return (
    <section aria-labelledby="class-topics">
      <div className="sec-h">
        <h2 id="class-topics">What to teach again</h2>
        <div className="key">
          <span><i className="v u" />Understood</span><span><i className="v p" />Partly</span><span><i className="v x" />Not understood</span>
        </div>
      </div>
      {topics.map(topic => {
        const { id, name, understood, partly, notUnderstood, commonMistake } = topic;
        const parts = [["u", understood], ["p", partly], ["x", notUnderstood]] as const;
        return (
          <div key={id} className="tp">
            <h3 className="wrap-anywhere">{name}</h3>
            {understood + partly + notUnderstood > 0 ? (
              <div className="stack" role="img" aria-label={topicCountsLabel(topic)}>
                {parts.map(([shape, count]) => count > 0 && <i key={shape} className={shape} style={{ flex: count }}>{count}</i>)}
              </div>
            ) : <p className="faint">Nobody was asked about this yet</p>}
            {commonMistake && <p className="wrap-anywhere">{studentCount(commonMistake.count)}: {commonMistake.text}</p>}
          </div>
        );
      })}
    </section>
  );
}

function Marks({ view, timeZone, now }: { view: ClassView; timeZone?: string; now: number }) {
  const closed = isClosed(view.header);
  const days = interviewDays(view.students, view.header.deadline, now, timeZone);
  return (
    <section aria-labelledby="class-marks">
      {view.median !== null && <>
        <h2 id="class-marks">Marks out of 10</h2>
        <p className="faint mt-1">Red is below 5</p>
        <Histogram distribution={view.distribution} />
      </>}
      {days.length > 0 && <>
        <h2 className={view.median === null ? "" : "mt-10"} id={view.median === null ? "class-marks" : undefined}>Interviews each day</h2>
        <p className="faint mt-1 mb-[14px]">{stillToFinish(view.header, closed)}</p>
        <DayBars labelAll height={120} bars={days.map(({ date, count, today, later }) => ({
          key: date, count, now: today, label: fullDate(date, "UTC").replace(/^(\w{3})\w* (\d+).*/, "$1 $2"),
          tip: [fullDate(date, "UTC"), later ? "Still to come" : plural(count, "interview")],
        }))} />
      </>}
    </section>
  );
}

function StudentsTable({ students, topics, search, selection, disabled, timeZone, onToggle }: {
  students: readonly StudentRow[];
  topics: ClassView["topics"];
  search: string;
  selection: ReadonlySet<string>;
  disabled: boolean;
  timeZone?: string;
  onToggle: (id: string, checked: boolean) => void;
}) {
  return (
    <table aria-labelledby="class-students">
      <thead><tr>
        <th scope="col" className="w-[34px]"><span className="sr">Select</span></th><th scope="col">Student</th><th scope="col" className="hs">Taken</th>
        <th scope="col">Status</th><th scope="col" className="hs">Topics</th><th scope="col" aria-sort="ascending" className="r">Mark</th>
      </tr></thead>
      <tbody>
        {students.map(({ participantId, attemptId, name, roll, takenAt, status, needsReview, retakeClosesAt, topicVerdicts, score }) => {
          const person = <><Avatar name={name} /><span className="min-w-0"><b className="wrap-anywhere">{name}</b>{roll && <small>{roll}</small>}</span></>;
          return (
            <tr key={participantId}>
              <td>
                <label className="-m-2 grid size-9 cursor-pointer place-items-center">
                  <input type="checkbox" className="size-[18px] accent-blue" aria-label={`Select ${name}`} checked={selection.has(participantId)}
                    disabled={disabled} onChange={event => onToggle(participantId, event.currentTarget.checked)} />
                </label>
              </td>
              <th scope="row">{attemptId ? <Link className="nm" to={vivaRoutes.report(attemptId, search)}>{person}</Link> : <span className="nm">{person}</span>}</th>
              <td className="hs mut">{takenAt && <time dateTime={takenAt}>{shortDateTime(takenAt, timeZone)}</time>}</td>
              <td><StatusTag status={status} needsReview={needsReview}
                label={status === "retake_open" && retakeClosesAt ? `Retake until ${shortDateTime(retakeClosesAt, timeZone)}` : undefined} /></td>
              <td className="hs">
                {score !== null && <span className="cell">{topics.map(({ id, name }, index) => <VerdictMark key={id} name={name} verdict={topicVerdicts[index] ?? "not_asked"} />)}</span>}
              </td>
              <td className="r"><ScoreText score={score} fallback="" /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Results({ view, updatedAt }: { view: ClassView; updatedAt: number }) {
  const [params, setParams] = useSearchParams();
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [panelOpen, setPanelOpen] = useState(false);
  const list = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const { header, students, topics, interviewed, total, median, belowFive, avgDurationSec } = view;
  const timeZone = useTeacherCourseInfo(header.classroomId)?.timezone;
  const retake = useMutation({
    mutationKey: vivaKeys.giveRetakes(header.id),
    mutationFn: async ({ body, students }: { body: GiveRetakesBody; students: StudentRow[] }) => ({ result: await giveRetakes(header.id, body), students }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: vivaKeys.class(header.id) }),
        queryClient.invalidateQueries({ queryKey: vivaKeys.courses() }),
      ]);
      setSelected(new Set());
      setPanelOpen(false);
      list.current?.focus();
    },
  });

  const filter = classFilter(params.get("filter"));
  const search = courseSearch(header.classroomId);
  const summary = classSummary(view);
  const missed = missedParticipantIds(students);
  const closed = isClosed(header);
  const firstToCheck = firstFlaggedAttemptId(students);
  const count = (value: ClassFilter) => classStudents(students, value, "").length;
  const options: { value: ClassFilter; label: string; count: number }[] = [
    { value: "all", label: "All", count: students.length },
    { value: "marked", label: "Marked", count: count("marked") },
    { value: "review", label: "To check", count: header.toCheck },
    { value: "belowFive", label: "Below 5", count: belowFive },
    { value: "not_taken", label: "Not taken", count: count("not_taken") },
  ];
  const rows = classStudents(students, filter, term);
  const chosen = students.filter(({ participantId }) => selected.has(participantId));
  const chosenIds = chosen.map(({ participantId }) => participantId);
  const asked = topics.some(topic => topic.understood + topic.partly + topic.notUnderstood > 0);

  function setFilter(value: ClassFilter) {
    const next = new URLSearchParams(params);
    if (value === "all") next.delete("filter");
    else next.set("filter", value);
    setParams(next, { replace: true, preventScrollReset: true });
  }

  function toggle(id: string, checked: boolean) {
    const next = new Set(chosenIds);
    if (checked) next.add(id);
    else next.delete(id);
    setSelected(next);
    if (next.size === 0) setPanelOpen(false);
  }

  return (
    <Page>
      <PageTop back={backTo(header.classroomId)} actions={<>
        <Button disabled={students.length === 0} onClick={() => downloadCsv(`${header.title} marks`, marksCsv(students))}><LuDownload aria-hidden="true" className="i" />Export marks</Button>
        {firstToCheck && <Button variant="primary" to={vivaRoutes.report(firstToCheck, search)}>Check {plural(header.toCheck, "mark")}</Button>}
      </>} />
      <h1 tabIndex={-1} className="wrap-anywhere">{header.title}</h1>
      <p className="meta">
        <time dateTime={header.deadline}>{windowText(header, timeZone)}</time>
        {header.topicCount > 0 && <Link className="link" to={vivaRoutes.topics(header.id, search)}>See the {plural(header.topicCount, "topic")}</Link>}
      </p>
      {(header.state === "preparing" || header.state === "failed") && (
        <Notice tone={header.state === "failed" ? "red" : "blue"} spinning={header.state === "preparing"}
          title={header.state === "failed" ? "This assignment could not be prepared" : "This assignment is still being prepared"}
          actions={<Button size="sm" to={vivaRoutes.preparing(header.id, search)}>See progress</Button>} />
      )}

      {asked && <p className="say">{summary.lead}{summary.gap && <>{summary.lead && " "}<b>{summary.gap.topic}</b> is the gap. {summary.gap.detail}</>}</p>}
      {!closed && interviewed === 0 && header.inInterview === 0 && total > 0 && (header.state === "open" || header.state === "running") && (
        <p className="lead mt-6!">Nobody has taken it yet. Marks show up here about a minute after each student finishes.</p>
      )}

      <div className="nums">
        <div><span>Taken</span><b>{interviewed}<small> of {total}</small></b></div>
        <div><span>Interviewing now</span><b>{header.inInterview}</b></div>
        <div><span>Median</span><b>{median === null ? "None" : <>{median.toFixed(1)}<small> / 10</small></>}</b></div>
        <div><span>Below 5</span><b>{belowFive}</b></div>
        <div><span>Average length</span><b>{lengthText(avgDurationSec)}</b></div>
      </div>

      {interviewed > 0 && <div className="two sec"><Topics topics={topics} /><Marks view={view} timeZone={timeZone} now={updatedAt} /></div>}

      <section ref={list} tabIndex={-1} className="sec outline-none!" aria-labelledby="class-students">
        <div className="sec-h">
          <h2 id="class-students">Students</h2>
          {students.length > 0 && (
            <div className="acts">
              <input className="in w-[200px]! min-h-10!" type="search" placeholder="Search" aria-label="Search students" value={term} onChange={event => setTerm(event.target.value)} />
              <Tabs label="Show" options={options} value={filter} onChange={setFilter} />
            </div>
          )}
        </div>
        {header.deadlinePassed && missed.length > 0 && chosenIds.length === 0 && (
          <Notice tone="amber" className="mt-0! mb-4" title={`${studentCount(missed.length)} missed the deadline.`}
            actions={<Button size="sm" disabled={retake.isPending} onClick={() => {
              setSelected(new Set(missed));
              setFilter("not_taken");
              setTerm("");
            }}>{missed.length === 1 ? "Select this student" : `Select these ${missed.length}`}</Button>}>
            Select them to give a retake.
          </Notice>
        )}
        {chosenIds.length > 0 && (panelOpen ? (
          <RetakePanel participantIds={chosenIds} pending={retake.isPending} error={retake.error?.message} timeZone={timeZone}
            onCancel={() => { setPanelOpen(false); list.current?.focus(); }} onSubmit={body => retake.mutate({ body, students: chosen })} />
        ) : (
          <Notice tone="blue" className="mt-0! mb-4" title={`${studentCount(chosenIds.length)} selected`} actions={<>
            <Button size="sm" variant="primary" onClick={() => { retake.reset(); setPanelOpen(true); }}>Give retake</Button>
            <Button size="sm" variant="quiet" onClick={() => { setSelected(new Set()); list.current?.focus(); }}>Clear</Button>
          </>}>They can take the interview again until the date you pick.</Notice>
        ))}
        {retake.data && <RetakeFeedback {...retake.data} />}
        {rows.length > 0 ? (
          <StudentsTable students={rows} topics={topics} search={search} selection={selected} disabled={retake.isPending} timeZone={timeZone} onToggle={toggle} />
        ) : students.length > 0 ? (
          <EmptyBlock heading="h3" title="No student matches" action={<Button onClick={() => { setFilter("all"); setTerm(""); }}>Show all</Button>} />
        ) : (
          <EmptyBlock heading="h3" title="No students in this course yet" action={<Button variant="primary" to={vivaRoutes.courseStudents(header.classroomId)}>Invite students</Button>}>
            {closed ? "Students you add now can take your next assignment." : `Anyone you approve before ${fullDateTime(header.deadline, timeZone)} can take it.`}
          </EmptyBlock>
        )}
      </section>
    </Page>
  );
}

function ResultsPage({ id }: { id: string }) {
  const [params] = useSearchParams();
  const result = useQuery({
    queryKey: vivaKeys.class(id),
    queryFn: () => getClassView(id),
    refetchInterval: ({ state: { data } }) => classViewPollInterval(data) || (data?.header.state === "open" ? 30_000 : false),
  });
  if (result.isPending) return <PageSkeleton />;
  if (!result.data) {
    return <PageError title="Assignment" back={backTo(params.get("classroomId") ?? undefined)} message={result.error.message} retrying={result.isFetching} onRetry={() => void result.refetch()} />;
  }
  return <Results view={result.data} updatedAt={result.dataUpdatedAt} />;
}

export default function AssignmentClass() {
  const { id = "" } = useParams();
  return <ResultsPage key={id} id={id} />;
}

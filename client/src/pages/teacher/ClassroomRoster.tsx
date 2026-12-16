import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LuDownload, LuEllipsis } from "react-icons/lu";
import { Link, useParams } from "react-router-dom";
import { useCourseMarks } from "@/api/course";
import { apiDelete, apiGet, apiPost, messageFor } from "@/api/platform.api";
import { Trend } from "@/components/viva/charts";
import { useInviteLink } from "@/components/viva/InviteStudents";
import { Avatar, Button, ConfirmDialog, EmptyBlock, Menu, Notice, Page, PageError, PageSkeleton, PageTop, ScoreText, Tabs } from "@/components/viva/ui";
import { joinRequestText } from "@/lib/attentionModel";
import { shortLabel } from "@/lib/chartModel";
import { studentScores } from "@/lib/courseModel";
import type { CourseStudent, TeacherCourse } from "@/lib/courseTypes";
import { shortDateTime } from "@/lib/dates";
import { downloadCsv } from "@/lib/download";
import { averageMark, courseMarksCsv, latestIsLow, markCell, shownStudents, type StudentsFilter } from "@/lib/studentsModel";
import { plural } from "@/lib/shellModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";

type JoinRequest = { id: string; status: string; requestedAt: string; note?: string | null; student: { email: string; fullName?: string | null } };
const pageSize = 50;

function JoinRequests({ classroomId, count, timezone }: { classroomId: string; count: number; timezone: string }) {
  const queryClient = useQueryClient();
  const key = ["classroom-join-requests", classroomId, count];
  const requests = useQuery({
    queryKey: key,
    queryFn: () => apiGet<{ data: JoinRequest[] }>(`/classrooms/${classroomId}/join-requests`),
    enabled: count > 0,
    select: ({ data }) => data.filter(({ status }) => status === "PENDING"),
  });
  const answer = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "reject" }) => apiPost(`/classrooms/join-requests/${id}/${action}`),
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["classroom-join-requests", classroomId] }),
      queryClient.invalidateQueries({ queryKey: vivaKeys.courses() }),
      queryClient.invalidateQueries({ queryKey: vivaKeys.classes() }),
    ]),
  });
  const waiting = requests.data ?? [];
  return (
    <div role="status" className="contents">
      {answer.isError && <Notice tone="red" title="That did not work">{messageFor(answer.error)}</Notice>}
      {count > 0 && (
        <details className="note blue block! [&>summary]:cursor-pointer" open={count < 6 || undefined}>
          <summary><b>{joinRequestText(count)}</b></summary>
          {requests.isError && <p className="mt-3">The requests could not be loaded. <button type="button" className="link" onClick={() => void requests.refetch()}>Try again</button></p>}
          <ul className="ppl mt-2">
            {waiting.map(({ id, student, requestedAt, note }) => {
              const name = student.fullName?.trim() || student.email;
              const busy = answer.isPending && answer.variables.id === id;
              return (
                <li key={id} className="flex-wrap border-line-strong!">
                  <div className="g basis-48">
                    <b dir="auto">{name}</b>
                    <p className="text-ink-2! wrap-anywhere">{student.email}. {shortDateTime(requestedAt, timezone)}</p>
                    {note && <p className="text-ink-2! wrap-anywhere" dir="auto">“{note}”</p>}
                  </div>
                  <Button size="sm" variant="primary" disabled={answer.isPending} aria-label={`Approve ${name}`} onClick={() => answer.mutate({ id, action: "approve" })}>{busy ? "Working…" : "Approve"}</Button>
                  <Button size="sm" disabled={answer.isPending} aria-label={`Decline ${name}`} onClick={() => answer.mutate({ id, action: "reject" })}>Decline</Button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

function MarksGrid({ course, students, onRemove }: { course: TeacherCourse; students: readonly CourseStudent[]; onRemove: (student: CourseStudent) => void }) {
  const { assignments } = course;
  const search = courseSearch(course.course.id);
  return (
    <div className="gscroll" tabIndex={0} role="region" aria-label="Marks by student">
      <table className="marks" style={{ minWidth: 330 + assignments.length * 96 + 220 }}>
        <thead><tr>
          <th scope="col">Student</th>
          {assignments.map(({ id, title }) => <th key={id} scope="col" className="c" title={title}>{shortLabel(title, 14)}</th>)}
          <th scope="col" className="c">Trend</th><th scope="col" className="r">Average</th><th><span className="sr">More</span></th>
        </tr></thead>
        <tbody>
          {students.map(student => {
            const marks = new Map(student.marks.map(mark => [mark.assignmentId, mark]));
            const last = student.marks.findLast(({ score }) => score !== null)?.attemptId;
            const person = <><Avatar name={student.name} /><span className="min-w-0"><b className="wrap-anywhere">{student.name}</b>{student.email !== student.name && <small>{student.email}</small>}</span></>;
            return (
              <tr key={student.userId}>
                <th scope="row">{last ? <Link className="nm" to={vivaRoutes.report(last, search)}>{person}</Link> : <span className="nm">{person}</span>}</th>
                {assignments.map(({ id, title }) => {
                  const mark = marks.get(id);
                  const { text, tone } = markCell(mark);
                  return (
                    <td key={id}>
                      {mark?.attemptId && mark.score !== null
                        ? <Link className={`mk ${tone}`} to={vivaRoutes.report(mark.attemptId, search)} aria-label={`${student.name}, ${title}: ${text}`}>{text}</Link>
                        : <span className={`mk ${tone}`}>{text}</span>}
                    </td>
                  );
                })}
                <td className="c"><span className="inline-block"><Trend marks={studentScores(student)} width={88} /></span></td>
                <td className="r"><ScoreText score={averageMark(student)} fallback="None" /></td>
                <td>
                  <Menu floating className="rowmenu" summary={<><LuEllipsis aria-hidden="true" className="i" /><span className="sr">More about {student.name}</span></>}>
                    <div className="pop"><button type="button" className="out" onClick={() => onRemove(student)}>Remove from course</button></div>
                  </Menu>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function Students() {
  const { classroomId = "" } = useParams();
  const queryClient = useQueryClient();
  const course = useCourseMarks(classroomId);
  const invite = useInviteLink(classroomId);
  const [filter, setFilter] = useState<StudentsFilter>("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const [leaving, setLeaving] = useState<CourseStudent | null>(null);
  const remove = useMutation({
    mutationFn: ({ membershipId }: CourseStudent) => apiDelete(`/classrooms/${classroomId}/members/${membershipId}`),
    onSettled: async () => {
      setLeaving(null);
      await Promise.all([queryClient.invalidateQueries({ queryKey: vivaKeys.courses() }), queryClient.invalidateQueries({ queryKey: vivaKeys.classes() })]);
    },
  });

  if (course.isPending) return <PageSkeleton />;
  if (!course.data) return <PageError title="Students" message={course.error.message} retrying={course.isFetching} onRetry={() => void course.refetch()} />;

  const { data } = course;
  const { students, course: { name, timezone, joinRequests } } = data;
  const matching = shownStudents(students, filter, search);
  const shown = matching.slice(0, limit);
  return (
    <Page>
      <PageTop place={name} actions={students.length > 0 && <>
        <Button onClick={() => downloadCsv(`${name} marks`, courseMarksCsv(data))}><LuDownload aria-hidden="true" className="i" />Export marks</Button>
        {invite.button("primary")}
      </>} />
      <h1 tabIndex={-1}>Students</h1>
      {invite.panel}
      <JoinRequests classroomId={classroomId} count={joinRequests} timezone={timezone} />
      {remove.isError && <Notice tone="red" title="The student was not removed">{messageFor(remove.error)}</Notice>}
      {students.length === 0 ? (
        <div className="mt-7"><EmptyBlock title="No students yet" action={invite.button("primary")}>Send them one link. You approve each request.</EmptyBlock></div>
      ) : (
        <>
          <div className="sec-h mt-[22px]">
            <div className="acts">
              <input className="in w-[220px]! min-h-10!" type="search" placeholder="Search students" aria-label="Search students" value={search}
                onChange={event => { setSearch(event.target.value); setLimit(pageSize); }} />
              <Tabs label="Show" value={filter} onChange={value => { setFilter(value); setLimit(pageSize); }} options={[
                { value: "all", label: "All", count: students.length },
                { value: "low", label: "Latest below 5", count: students.filter(latestIsLow).length },
              ]} />
            </div>
            <div className="lg"><span><i className="bg-mark-high" />8 and above</span><span><i className="bg-mark-low" />Below 5</span></div>
          </div>
          {shown.length ? <MarksGrid course={data} students={shown} onRemove={setLeaving} />
            : <EmptyBlock title="No student matches" action={<Button onClick={() => { setFilter("all"); setSearch(""); }}>Show all</Button>} />}
          {matching.length > shown.length && (
            <div className="mt-4 flex items-center gap-4"><span className="faint sm">Showing {shown.length} of {plural(matching.length, "student")}</span><Button size="sm" onClick={() => setLimit(limit + pageSize)}>Show more</Button></div>
          )}
        </>
      )}
      <ConfirmDialog open={leaving !== null} title={`Remove ${leaving?.name ?? "student"}?`}
        description="They lose access to this course and can’t take its interviews. Reports you already have are kept."
        confirmLabel="Remove" busy={remove.isPending} onConfirm={() => leaving && remove.mutate(leaving)} onCancel={() => setLeaving(null)} />
    </Page>
  );
}

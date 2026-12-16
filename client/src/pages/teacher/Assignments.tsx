import { useState } from "react";
import { LuPlus } from "react-icons/lu";
import { Link, useParams } from "react-router-dom";
import { useTeacherCourseInfo } from "@/api/account";
import { useCourseHome, useCourseMarks } from "@/api/course";
import { MiniHistogram } from "@/components/viva/charts";
import { Button, EmptyBlock, Page, PageError, PageSkeleton, PageTop, ScoreText, Tabs } from "@/components/viva/ui";
import { assignmentFilterOptions, assignmentState, shownAssignments, type AssignmentFilter } from "@/lib/assignmentsModel";
import { share } from "@/lib/chartModel";
import { shortDate, shortDateTime } from "@/lib/dates";
import { plural } from "@/lib/shellModel";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";
import type { TeacherAssignmentSummary } from "@/lib/vivaTypes";

function Row({ assignment, distribution, classroomId, timezone }: {
  assignment: TeacherAssignmentSummary;
  distribution?: number[];
  classroomId: string;
  timezone?: string;
}) {
  const { id, title, topicCount, state, taken, participants, missed, toCheck, inInterview, median, deadline } = assignment;
  const { label, open } = assignmentState(assignment);
  const unprepared = state === "preparing" || state === "failed";
  const search = courseSearch(classroomId);
  return (
    <tr>
      <td>
        <Link className="nm" to={unprepared ? vivaRoutes.preparing(id, search) : vivaRoutes.assignment(id, search)}>
          <span>
            <b className="wrap-anywhere">{title}</b>
            <small className="whitespace-normal!">{unprepared ? label : plural(topicCount, "topic")}
              {toCheck > 0 && <span className="text-amber-ink">, {plural(toCheck, "mark")} to check</span>}
              {inInterview > 0 && <span className="text-blue">, {inInterview} interviewing now</span>}
            </small>
          </span>
        </Link>
      </td>
      <td className="hs"><span className={`st-dot${open ? " o" : ""}`}>{label}</span></td>
      <td className="hs mut">{state === "finished" ? shortDate(deadline, timezone) : shortDateTime(deadline, timezone)}</td>
      <td className="hs">
        {!unprepared && <>
          <div className="pb" aria-hidden="true"><i style={{ width: `${share(taken, participants)}%` }} /><i className="m" style={{ width: `${share(missed, participants)}%` }} /></div>
          <small className="faint">{taken} of {participants}{missed > 0 && `, ${missed} missed`}</small>
        </>}
      </td>
      <td className="hs">{median !== null && distribution && <MiniHistogram distribution={distribution} />}</td>
      <td className="r"><ScoreText score={median} fallback="No marks yet" /></td>
    </tr>
  );
}

export default function Assignments() {
  const { classroomId = "" } = useParams();
  const home = useCourseHome(classroomId);
  const marks = useCourseMarks(classroomId);
  const [filter, setFilter] = useState<AssignmentFilter>("all");
  const [search, setSearch] = useState("");
  const course = useTeacherCourseInfo(classroomId) ?? marks.data?.course;

  if (home.isPending) return <PageSkeleton />;
  if (!home.data) return <PageError title="Assignments" place={course?.name} message={home.error.message} retrying={home.isFetching} onRetry={() => void home.refetch()} />;

  const { assignments } = home.data;
  const shown = shownAssignments(assignments, filter, search);
  const distributions = new Map(marks.data?.assignments.map(({ id, distribution }) => [id, distribution]));
  const create = (
    <Button variant="primary" to={vivaRoutes.newAssignment(courseSearch(classroomId))}><LuPlus aria-hidden="true" className="i" />New assignment</Button>
  );
  return (
    <Page>
      <PageTop place={course?.name} actions={assignments.length > 0 && create} />
      <h1 tabIndex={-1}>Assignments</h1>
      {assignments.length === 0 ? (
        <div className="mt-7"><EmptyBlock title="Create the first assignment" action={create}>Upload the PDF and choose a deadline. Viva writes the questions from that file.</EmptyBlock></div>
      ) : (
        <>
          <div className="sec-h mt-[22px]">
            <div className="acts">
              <Tabs label="Show" options={assignmentFilterOptions(assignments)} value={filter} onChange={setFilter} />
            </div>
            {assignments.length > 5 && (
              <input className="in max-w-[240px] max-[900px]:max-w-none" type="search" placeholder="Search assignments" aria-label="Search assignments"
                value={search} onChange={event => setSearch(event.target.value)} />
            )}
          </div>
          {shown.length ? (
            <table>
              <thead><tr>
                <th scope="col">Assignment</th><th scope="col" className="hs">Status</th><th scope="col" className="hs">Deadline</th>
                <th scope="col" className="hs">Taken</th><th scope="col" className="hs">Marks, 0 to 10</th><th scope="col" className="r">Median</th>
              </tr></thead>
              <tbody>
                {shown.map(assignment => <Row key={assignment.id} assignment={assignment} distribution={distributions.get(assignment.id)} classroomId={classroomId} timezone={course?.timezone} />)}
              </tbody>
            </table>
          ) : <EmptyBlock title="No assignment matches" action={<Button onClick={() => { setFilter("all"); setSearch(""); }}>Show all</Button>} />}
        </>
      )}
    </Page>
  );
}

import { LuChevronRight, LuPlus } from "react-icons/lu";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useTeacherCourses } from "@/api/account";
import { AttentionAction } from "@/components/viva/AttentionAction";
import { DayBars, Trend } from "@/components/viva/charts";
import { Button, EmptyBlock, Page, PageError, PageSkeleton, PageTop, Panel, ScoreText, Stats, Tile } from "@/components/viva/ui";
import { attentionText, joinRequestText } from "@/lib/attentionModel";
import { share } from "@/lib/chartModel";
import { courseRow, courseTasks, courseTotals } from "@/lib/coursesModel";
import type { TeacherCourses } from "@/lib/courseTypes";
import { fullDate, shortDate } from "@/lib/dates";
import { plural } from "@/lib/shellModel";
import { courseFromSearch, vivaRoutes } from "@/lib/vivaRoutes";

type Course = TeacherCourses["courses"][number];
const longestTaskList = 5;

function Tasks({ courses }: { courses: readonly Course[] }) {
  const tasks = courseTasks(courses);
  if (tasks.length === 0) return <p className="mut">Nothing needs you right now.</p>;
  return (
    <>
      <ul className="ppl">
        {tasks.slice(0, longestTaskList).map(task => {
          if (task.type === "join") {
            return (
              <li key={`${task.course.id}:join`}>
                <Tile name={task.course.name} />
                <div className="g"><b>{joinRequestText(task.count)}</b><p>{task.course.name}</p></div>
                <Button size="sm" to={vivaRoutes.courseStudents(task.course.id)}>Review</Button>
              </li>
            );
          }
          const { item, title, course } = task;
          const { lead, detail } = attentionText(item, title);
          return (
            <li key={`${item.assignmentId}:${item.kind}`}>
              <Tile name={course.name} />
              <div className="g"><b>{item.count} {lead}</b><p>{detail}</p></div>
              <AttentionAction small item={item} title={title} classroomId={course.id} />
            </li>
          );
        })}
      </ul>
      {tasks.length > longestTaskList && <p className="faint mt-3">{tasks.length - longestTaskList} more inside your courses</p>}
    </>
  );
}

function CourseRow({ course }: { course: Course }) {
  const { open, taken, participants, marks, latest, lastClosed } = courseRow(course);
  return (
    <li>
      <Link className="crow" to={vivaRoutes.course(course.id)}>
        <Tile name={course.name} large />
        <div className="min-w-0">
          <h3 className="wrap-anywhere">{course.name}</h3>
          <p>{[course.courseCode, plural(course.students, "student")].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="pr">
          {participants > 0 && <div className="pb" aria-hidden="true"><i style={{ width: `${share(taken, participants)}%` }} /></div>}
          <small>
            {open > 0 ? `${open} open${participants ? `. ${taken} of ${participants} taken` : ""}`
              : lastClosed ? `None open. Last closed ${shortDate(lastClosed, course.timezone)}` : "No assignments yet"}
          </small>
        </div>
        <span className="md-h"><Trend marks={marks} width={140} height={48} /></span>
        <span className="md-h r">{latest !== null && <><ScoreText score={latest} /><br /><small>median</small></>}</span>
        <LuChevronRight aria-hidden="true" className="i" />
      </Link>
    </li>
  );
}

export default function Courses() {
  const { search } = useLocation();
  const { data, error, isPending, isFetching, refetch } = useTeacherCourses();
  const oldAddress = courseFromSearch(search);
  if (oldAddress) return <Navigate replace to={oldAddress} />;
  if (isPending) return <PageSkeleton />;
  if (!data) return <PageError title="All courses" message={error.message} retrying={isFetching} onRetry={() => void refetch()} />;

  const { courses, interviewsPerDay } = data;
  const totals = courseTotals(courses);
  const newCourse = <Button to="/classrooms/new" variant={courses.length ? "secondary" : "primary"}><LuPlus aria-hidden="true" className="i" />New course</Button>;
  return (
    <Page>
      <PageTop place={fullDate(new Date())} actions={courses.length > 0 && <>
        {newCourse}
        <Button variant="primary" to={vivaRoutes.newAssignment()}><LuPlus aria-hidden="true" className="i" />New assignment</Button>
      </>} />
      <h1 tabIndex={-1}>All courses</h1>
      {courses.length === 0 ? (
        <div className="mt-7">
          <EmptyBlock title="Create your first course" action={newCourse}>
            Invite your students, upload an assignment, and each of them gets a short spoken interview about it.
          </EmptyBlock>
        </div>
      ) : (
        <>
          <Stats items={[
            { label: "Students", value: totals.students },
            { label: "Open assignments", value: totals.open },
            { label: "Interviewing now", value: totals.inInterview },
            { label: "Marks to check", value: totals.toCheck },
          ]} />
          <div className="g2">
            <Panel title="Needs you"><Tasks courses={courses} /></Panel>
            <Panel title="Interviews taken" note="Every course, last 14 days"
              aside={<span className="bigk">{interviewsPerDay.reduce((total, { count }) => total + count, 0)}</span>}>
              <DayBars bars={interviewsPerDay.map(({ date, count }, index) => ({
                key: date, count, label: String(Number(date.slice(8))), now: index === interviewsPerDay.length - 1,
                tip: [fullDate(date, "UTC"), plural(count, "interview")],
              }))} />
            </Panel>
          </div>
          <section className="sec mt-9!" aria-labelledby="course-list">
            <div className="sec-h"><h2 id="course-list">Courses</h2><p className="faint sm md-h">Line: median mark of each assignment. The grey line is 5.</p></div>
            <ul className="crs-l pan block! overflow-hidden p-0!">{courses.map(course => <CourseRow key={course.id} course={course} />)}</ul>
          </section>
        </>
      )}
    </Page>
  );
}

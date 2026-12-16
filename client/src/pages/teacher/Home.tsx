import type { ReactNode } from "react";
import { LuPlus } from "react-icons/lu";
import { Link, useParams } from "react-router-dom";
import { useTeacherCourseInfo } from "@/api/account";
import { useCourseHome, useCourseMarks } from "@/api/course";
import { AttentionAction } from "@/components/viva/AttentionAction";
import { MarksLine, TakenBars, Trend } from "@/components/viva/charts";
import { useInviteLink } from "@/components/viva/InviteStudents";
import { Avatar, Button, EmptyBlock, Notice, Page, PageError, PageSkeleton, PageTop, Panel, ScoreText, Stats, Tile } from "@/components/viva/ui";
import { attentionText } from "@/lib/attentionModel";
import { hardestTopics, marksLine, studentsToHelp } from "@/lib/courseModel";
import { isOpenAssignment } from "@/lib/coursesModel";
import type { TeacherCourse } from "@/lib/courseTypes";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";
import type { TeacherHome } from "@/lib/vivaTypes";

const allCourses = { label: "All courses", to: vivaRoutes.teacher() };

function NeedsYou({ courseId, home, joinRequests }: { courseId: string; home: TeacherHome; joinRequests: number }) {
  const titles = new Map(home.assignments.map(({ id, title }) => [id, title]));
  if (home.attention.length === 0 && joinRequests === 0) return null;
  return (
    <section className="sec mt-7!" aria-labelledby="needs-you">
      <div className="sec-h"><h2 id="needs-you">Needs you</h2></div>
      <ul className="todo">
        {home.attention.map(item => {
          const title = titles.get(item.assignmentId) ?? "Assignment";
          const { lead, detail } = attentionText(item, title);
          return (
            <li key={`${item.assignmentId}:${item.kind}`}>
              <span className="n">{item.count}</span>
              <div className="g"><b>{lead}</b><p>{detail}</p></div>
              <AttentionAction item={item} title={title} classroomId={courseId} />
            </li>
          );
        })}
        {joinRequests > 0 && (
          <li>
            <span className="n">{joinRequests}</span>
            <div className="g"><b>{joinRequests === 1 ? "student" : "students"} asked to join</b><p>They can take interviews once you approve them.</p></div>
            <Button to={vivaRoutes.courseStudents(courseId)}>Review</Button>
          </li>
        )}
      </ul>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="mut my-auto py-6">{children}</p>;
}

function ClassCharts({ courseId, home, marks }: { courseId: string; home: TeacherHome; marks: TeacherCourse }) {
  const line = marksLine(marks.assignments);
  const topics = hardestTopics(marks.topics);
  const help = studentsToHelp(marks);
  const search = courseSearch(courseId);
  return (
    <>
      <div className="g2 mt-7!">
        <Panel title="Marks by assignment" note="Out of 10" aside={line.length > 0 && (
          <div className="lg"><span><i className="md" />Median</span><span><i className="bd" />Middle half of the class</span></div>
        )}>
          {line.length ? <MarksLine points={line} /> : <Empty>The first marks show up here a few minutes after an interview.</Empty>}
        </Panel>
        <Panel title="Who took it">
          <TakenBars rows={home.assignments.slice(0, 7).map(({ id, title, taken, missed, participants }) => ({ id, title, taken, missed, total: participants }))} />
        </Panel>
      </div>
      <div className="g2 e">
        <Panel title="Hardest topics" note="Share of students who did not understand">
          {topics.length ? (
            <ul className="hb">
              {topics.map(({ id, name, assignmentId, assignmentTitle, percent }) => (
                <li key={`${assignmentId}:${id}`}>
                  <div className="min-w-0"><b>{name}</b> <small>{assignmentTitle}</small></div>
                  <span className="v2">{percent}%</span>
                  <span className="tr" aria-hidden="true"><i style={{ width: `${percent}%` }} /></span>
                </li>
              ))}
            </ul>
          ) : <Empty>No topic stands out yet. It takes at least three interviews about a topic.</Empty>}
        </Panel>
        <Panel title="Students to help" note="Latest mark below 5. The grey line is 5."
          aside={<Button size="sm" to={vivaRoutes.courseStudents(courseId)}>All students</Button>}>
          {help.length ? (
            <ul className="ppl">
              {help.map(({ userId, name, scores, latest, note, attemptId }) => (
                <li key={userId}>
                  <Avatar name={name} />
                  <div className="g">
                    {attemptId ? <Link className="hover:text-blue" to={vivaRoutes.report(attemptId, search)}><b>{name}</b></Link> : <b>{name}</b>}
                    <p>{note}</p>
                  </div>
                  <Trend marks={scores} />
                  <ScoreText score={latest} />
                </li>
              ))}
            </ul>
          ) : <Empty>Nobody’s latest mark is below 5.</Empty>}
        </Panel>
      </div>
    </>
  );
}

export default function CourseOverview() {
  const { classroomId = "" } = useParams();
  const home = useCourseHome(classroomId);
  const marks = useCourseMarks(classroomId);
  const invite = useInviteLink(classroomId);
  const course = useTeacherCourseInfo(classroomId) ?? marks.data?.course;

  if (home.isError && !home.data) {
    return <PageError title="Course" back={allCourses} message={home.error.message} retrying={home.isFetching} onRetry={() => void home.refetch()} />;
  }
  if (!home.data || !course) return <PageSkeleton title={course?.name} />;

  const { assignments } = home.data;
  const latest = assignments.find(({ median }) => median !== null)?.median ?? null;
  const create = (
    <Button variant="primary" to={vivaRoutes.newAssignment(courseSearch(classroomId))}><LuPlus aria-hidden="true" className="i" />New assignment</Button>
  );
  const noStudents = course.students === 0;
  return (
    <Page>
      <PageTop back={allCourses} actions={assignments.length > 0 && <>{invite.button()}{create}</>} />
      <div className="hd">
        <Tile name={course.name} large active />
        <div className="min-w-0"><h1 tabIndex={-1} className="wrap-anywhere">{course.name}</h1>{course.courseCode && <p className="meta">{course.courseCode}</p>}</div>
      </div>
      {invite.panel}
      {assignments.length === 0 ? (
        <>
          <NeedsYou courseId={classroomId} home={home.data} joinRequests={course.joinRequests} />
          <div className="mt-7">
            <EmptyBlock title={noStudents ? "Invite your students first" : "Create the first assignment"}
              action={noStudents ? <>{invite.button("primary")}<Button to={vivaRoutes.newAssignment(courseSearch(classroomId))}>New assignment</Button></> : create}>
              {noStudents ? "Send them one link. You approve each request, and then they can take your interviews."
                : "Upload the PDF and choose a deadline. Viva writes the questions from that file."}
            </EmptyBlock>
          </div>
        </>
      ) : (
        <>
          <Stats items={[
            { label: "Students", value: course.students },
            { label: "Assignments", value: assignments.length, note: `${assignments.filter(isOpenAssignment).length} open` },
            { label: "Latest median", value: latest?.toFixed(1) ?? "None", note: latest !== null && "/ 10" },
            { label: "Interviewing now", value: assignments.reduce((total, { inInterview }) => total + inInterview, 0) },
          ]} />
          <NeedsYou courseId={classroomId} home={home.data} joinRequests={course.joinRequests} />
          {marks.data ? <ClassCharts courseId={classroomId} home={home.data} marks={marks.data} /> : marks.isError ? (
            <Notice tone="red" title="The charts could not be loaded" actions={<Button size="sm" onClick={() => void marks.refetch()}>Try again</Button>}>{marks.error.message}</Notice>
          ) : <div className="g2"><div className="skel h-80" /><div className="skel h-80" /></div>}
        </>
      )}
    </Page>
  );
}

import { Suspense, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { IconType } from "react-icons";
import { LuChartColumn, LuChevronDown, LuChevronsUpDown, LuFileText, LuHouse, LuLayoutGrid, LuLogOut, LuPlus, LuUsers } from "react-icons/lu";
import { Link, matchPath, matchRoutes, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAccount, useStudentCourses, useStudentInterviews, useTeacherCourses, type Account } from "@/api/account";
import { getClassView, getPrepareStatus, getReport } from "@/api/viva.api";
import { ChartTip } from "@/components/viva/charts";
import { AppSkeleton, Avatar, Brand, BrandMark, Button, CoursesSkeleton, Menu, Notice, PageSkeleton, Tile } from "@/components/viva/ui";
import { hasSidebar } from "@/lib/loadingModel";
import { courseTaskCount, openInterviewCount, plural } from "@/lib/shellModel";
import { supabase } from "@/lib/supabase";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaPaths, vivaRoutes } from "@/lib/vivaRoutes";

type CourseItem = { id: string; name: string; code?: string | null; note: ReactNode; tasks: number; to: string };
type Section = "overview" | "assignments" | "students";

const assignmentRoutes = [vivaPaths.newAssignment, vivaPaths.preparing, vivaPaths.topics, vivaPaths.assignment, vivaPaths.report]
  .map(path => ({ path }));
const courseRoutes: [string, Section][] = [
  [vivaPaths.course, "overview"], [vivaPaths.courseAssignments, "assignments"], [vivaPaths.courseStudents, "students"],
];
const sections: { id: Section; label: string; icon: IconType; to: (classroomId: string) => string }[] = [
  { id: "overview", label: "Overview", icon: LuChartColumn, to: vivaRoutes.course },
  { id: "assignments", label: "Assignments", icon: LuFileText, to: vivaRoutes.courseAssignments },
  { id: "students", label: "Students", icon: LuUsers, to: vivaRoutes.courseStudents },
];

/** Which course is open. Addresses without the course fall back to what the page itself loads. */
function useOpenCourse() {
  const { pathname, search } = useLocation();
  for (const [path, section] of courseRoutes) {
    const classroomId = matchPath(path, pathname)?.params.classroomId;
    if (classroomId) return { known: classroomId, section, exact: true };
  }
  const match = matchRoutes(assignmentRoutes, pathname)?.[0];
  return {
    known: match ? new URLSearchParams(search).get("classroomId") ?? undefined : undefined,
    section: match && "assignments" as const,
    exact: false,
    path: match?.route.path,
    params: match?.params,
  };
}

function useOpenCourseId() {
  const open = useOpenCourse();
  const attemptId = open.params?.attemptId ?? "";
  const report = useQuery({ queryKey: vivaKeys.report(attemptId), queryFn: () => getReport(attemptId), enabled: Boolean(attemptId && !open.known) });
  const assignmentId = open.params?.id ?? report.data?.attempt.assignmentId ?? "";
  const preparing = open.path === vivaPaths.preparing;
  const results = useQuery({
    queryKey: vivaKeys.class(assignmentId), queryFn: () => getClassView(assignmentId), enabled: Boolean(assignmentId && !preparing && !open.known),
  });
  const preparation = useQuery({
    queryKey: vivaKeys.prepare(assignmentId), queryFn: () => getPrepareStatus(assignmentId), enabled: Boolean(assignmentId && preparing && !open.known),
  });
  return { ...open, courseId: open.known ?? results.data?.header.classroomId ?? preparation.data?.classroomId };
}

function SectionLinks({ courseId, section, exact, counts }: {
  courseId: string;
  section?: Section;
  exact: boolean;
  counts?: Partial<Record<Section, number>>;
}) {
  return sections.map(({ id, label, icon: Icon, to }) => (
    <Link key={id} to={to(courseId)} aria-current={id === section ? exact ? "page" : "true" : undefined}>
      <Icon aria-hidden="true" className="i" />{label}
      {counts?.[id] !== undefined && <span className="n">{counts[id]}</span>}
    </Link>
  ));
}

function CourseList({ title, items, courseId, openCourse, pending, failed, onRetry, add }: {
  title: string;
  items: CourseItem[];
  courseId?: string;
  openCourse?: ReactNode;
  pending: boolean;
  failed: boolean;
  onRetry: () => void;
  add: { label: string; to: string };
}) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Courses">
      <h2 className="grp">{title}</h2>
      {pending && <><p role="status" className="sr">Loading courses</p><CoursesSkeleton /></>}
      {failed && <p role="alert" className="say-s">Courses could not be loaded. <button type="button" className="link" onClick={onRetry}>Try again</button></p>}
      <ul className="crss">
        {items.map(({ id, name, note, tasks, to }) => {
          const open = id === courseId;
          return (
            <li key={id} className={open ? "on" : undefined}>
              <Link className="crs" to={to} aria-current={open && !openCourse ? "page" : undefined}>
                <Tile name={name} />
                <span className="ct"><b title={name}>{name}</b><small>{note}</small></span>
                {tasks > 0 && !(open && openCourse) && <span className="pill">{tasks}<span className="sr"> {tasks === 1 ? "thing needs" : "things need"} you</span></span>}
              </Link>
              {open && openCourse && <div className="sub">{openCourse}</div>}
            </li>
          );
        })}
      </ul>
      <Link className="add" to={add.to} aria-current={pathname === add.to ? "page" : undefined}>
        <span className="tile"><LuPlus aria-hidden="true" className="i" /></span>{add.label}
      </Link>
    </nav>
  );
}

function AccountMenu({ account }: { account: Account }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const name = account.fullName?.trim() || account.email;
  const logOut = async () => {
    await supabase.auth.signOut();
    queryClient.clear();
    sessionStorage.removeItem("auth-return-to");
    void navigate("/login", { replace: true });
  };
  return (
    <Menu className="acct" summary={<>
      <Avatar name={name} />
      <span className="ct"><b title={name}>{name}</b><small>{account.accountRole === "TEACHER" ? "Teacher" : "Student"}</small></span>
      <LuChevronsUpDown aria-hidden="true" className="i" />
    </>}>
      <div className="pop">
        <button type="button" className="out" onClick={() => void logOut()}><LuLogOut aria-hidden="true" className="i" />Log out</button>
      </div>
    </Menu>
  );
}

function Frame({ account, home, current, tabs, children }: {
  account: Account;
  home: { to: string; label: string; icon: IconType };
  current?: string;
  tabs?: ReactNode;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const atHome = pathname === home.to;
  const nav = (
    <>
      <nav aria-label="Main">
        <Link className="top-l" to={home.to} aria-current={atHome ? "page" : undefined}><home.icon aria-hidden="true" className="i" />{home.label}</Link>
      </nav>
      {children}
    </>
  );
  return (
    <div className="app">
      <a href="#content" className="skip">Skip to content</a>
      <aside className="side" aria-label="Sidebar">
        <Brand to={home.to} />
        <div className="scroll">{nav}</div>
        <AccountMenu account={account} />
      </aside>
      <header className="mnav">
        <Link className="brand" to={home.to} aria-label="Viva home"><BrandMark /></Link>
        <Menu className="mm" summary={<><b className="truncate">{current ?? (atHome ? home.label : "Menu")}</b><LuChevronDown aria-hidden="true" className="i" /></>}>
          <div className="pop">{nav}<AccountMenu account={account} /></div>
        </Menu>
        {tabs && <nav className="mt" aria-label="Course pages">{tabs}</nav>}
      </header>
      <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
      <ChartTip />
    </div>
  );
}

function TeacherShell({ account }: { account: Account }) {
  const { courseId, section, exact } = useOpenCourseId();
  const courses = useTeacherCourses();
  const list = courses.data?.courses ?? [];
  const open = list.find(({ id }) => id === courseId);
  const links = open && { courseId: open.id, section, exact };
  return (
    <Frame account={account} home={{ to: vivaRoutes.teacher(), label: "All courses", icon: LuLayoutGrid }}
      current={open?.name} tabs={links && <SectionLinks {...links} />}>
      <CourseList title="Courses" courseId={open?.id} pending={courses.isPending} failed={courses.isError && !courses.data}
        onRetry={() => void courses.refetch()} add={{ label: "New course", to: "/classrooms/new" }}
        items={list.map(course => ({
          id: course.id,
          name: course.name,
          note: [course.courseCode, plural(course.students, "student")].filter(Boolean).join(" · "),
          tasks: courseTaskCount(course),
          to: vivaRoutes.course(course.id),
        }))}
        openCourse={links && <SectionLinks {...links} counts={{ assignments: open.assignments.length, students: open.students }} />} />
    </Frame>
  );
}

function StudentShell({ account }: { account: Account }) {
  const { pathname } = useLocation();
  const courseId = matchPath(vivaPaths.studentCourse, pathname)?.params.classroomId;
  const courses = useStudentCourses();
  const interviews = useStudentInterviews();
  const list = courses.data ?? [];
  return (
    <Frame account={account} home={{ to: vivaRoutes.student(), label: "Home", icon: LuHouse }} current={list.find(({ id }) => id === courseId)?.name}>
      <CourseList title="Your courses" courseId={courseId} pending={courses.isPending} failed={courses.isError && !courses.data}
        onRetry={() => void courses.refetch()} add={{ label: "Join a course", to: vivaRoutes.joinCourse() }}
        items={list.map(({ id, name, courseCode }) => {
          const open = openInterviewCount(interviews.data ?? [], id);
          return {
            id, name, tasks: 0, to: vivaRoutes.studentCourse(id),
            note: <>{courseCode}{courseCode && open > 0 && " · "}{open > 0 ? <em>{open} open</em> : !courseCode && "Course"}</>,
          };
        })} />
    </Frame>
  );
}

export default function AppShell() {
  const location = useLocation();
  const me = useAccount();

  if (me.isPending) return <AppSkeleton />;
  if (me.isError) {
    return (
      <main className="focus">
        <h1 tabIndex={-1}>Your account could not be loaded</h1>
        <Notice tone="red" title="Check your connection and try again."
          actions={<Button size="sm" disabled={me.isFetching} onClick={() => void me.refetch()}>Try again</Button>} />
      </main>
    );
  }
  const account = me.data;
  if (account.onboardingRequired) {
    return <Navigate to="/onboarding" replace state={{ from: location.pathname + location.search }} />;
  }
  // Getting ready and the interview itself have nothing around them.
  if (!hasSidebar(location.pathname)) return <Suspense fallback={<AppSkeleton />}><Outlet /></Suspense>;
  return account.accountRole === "TEACHER" ? <TeacherShell account={account} /> : <StudentShell account={account} />;
}

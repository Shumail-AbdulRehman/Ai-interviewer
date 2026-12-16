import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, matchPath, Navigate, Outlet, RouterProvider, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { NotFound } from "./components/viva/ui";
import type { ShellRole } from "./lib/shellModel.ts";
import { legacyVivaRedirect, legacyVivaRoutes, roleHome, vivaPaths } from "./lib/vivaRoutes.ts";
import ProtectedRoute from "./routes/ProtectedRoute.tsx";
import RoleRoute from "./routes/RoleRoute.tsx";
import AppShell from "./layouts/AppShell.tsx";
import "./index.css";

const SignIn = lazy(() => import("./pages/SignIn.tsx"));
const SignUp = lazy(() => import("./pages/SignUp.tsx"));
const AuthCallback = lazy(() => import("./pages/AuthcallBack.tsx"));
const RoleOnboarding = lazy(() => import("./pages/RoleOnboarding.tsx"));
const JoinClassroom = lazy(() => import("./pages/JoinClassroom.tsx"));
const ClassroomCreate = lazy(() => import("./pages/teacher/ClassroomCreate.tsx"));

const pageTitles = [
  [vivaPaths.teacher, "All courses"],
  [vivaPaths.course, "Course"],
  [vivaPaths.courseAssignments, "Assignments"],
  [vivaPaths.courseStudents, "Students"],
  [vivaPaths.newAssignment, "New assignment"],
  [vivaPaths.preparing, "Preparing"],
  [vivaPaths.assignment, "Results"],
  [vivaPaths.topics, "Topics"],
  [vivaPaths.report, "Student report"],
  [vivaPaths.student, "Home"],
  [vivaPaths.studentCourse, "Course"],
  [vivaPaths.joinCourse, "Join a course"],
  ["/join/:classCode", "Join a course"],
  [vivaPaths.getReady, "Get ready"],
  [vivaPaths.liveInterview, "Interview"],
  ["/classrooms/new", "New course"],
  ["/login", "Sign in"],
  ["/signup", "Sign up"],
];

function RouteFrame() {
  const location = useLocation();
  useEffect(() => {
    const title = pageTitles.find(([path]) => matchPath(path, location.pathname))?.[1];
    document.title = title ? `${title} · Viva` : "Viva";
    let landed = false;
    // True when there is nothing left to do: the finished page's heading has the focus, or the person moved on.
    const focusHeading = () => {
      if (landed && document.activeElement !== document.body && !document.activeElement?.matches("h1")) return true;
      const heading = document.querySelector<HTMLElement>("main h1") ?? document.querySelector<HTMLElement>("#root header h1");
      if (!heading) return false;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      // While the next page loads, the old heading can still be in the document, hidden and unable to take focus.
      landed = document.activeElement === heading;
      // A loading page is replaced, heading included.
      return landed && !heading.closest("[aria-busy=true]");
    };
    const observer = new MutationObserver(() => { if (focusHeading()) observer.disconnect(); });
    const frame = window.requestAnimationFrame(() => {
      if (!focusHeading()) observer.observe(document.getElementById("root")!, { childList: true, subtree: true });
    });
    return () => { window.cancelAnimationFrame(frame); observer.disconnect(); };
  }, [location.pathname]);
  return <Suspense><Outlet /></Suspense>;
}

function legacyChildren(role: ShellRole) {
  return legacyVivaRoutes[role].map(({ path }) => ({
    path,
    Component: function LegacyRedirect() {
      const destination = legacyVivaRedirect(role, useLocation());
      return destination ? <Navigate replace to={destination} /> : <NotFound />;
    },
  }));
}

const router = createBrowserRouter([{ element: <RouteFrame />, children: [
  { path: "/auth/callback", element: <AuthCallback /> },
  { path: "/login", element: <SignIn /> },
  { path: "/signup", element: <SignUp /> },
  { element: <ProtectedRoute />, children: [
    { path: "/onboarding", element: <RoleOnboarding /> },
    { element: <AppShell />, children: [
      {
        index: true,
        Component: function WorkspaceHome() {
          const queryClient = useQueryClient();
          const { search, hash } = useLocation();
          // AppShell loads the account and completes onboarding before rendering its outlet.
          const role = queryClient.getQueryData<{ data: { accountRole: ShellRole } }>(["me"])?.data.accountRole;
          return role ? <Navigate replace to={roleHome(role, search) + hash} /> : <NotFound />;
        },
      },
      { path: "/join/:classCode", element: <JoinClassroom /> },
      { element: <RoleRoute role="TEACHER" />, children: [
        { path: "/classrooms/new", element: <ClassroomCreate /> },
        { path: vivaPaths.teacher, Component: lazy(() => import("./pages/teacher/Courses.tsx")) },
        { path: vivaPaths.course, Component: lazy(() => import("./pages/teacher/Home.tsx")) },
        { path: vivaPaths.courseAssignments, Component: lazy(() => import("./pages/teacher/Assignments.tsx")) },
        { path: vivaPaths.courseStudents, Component: lazy(() => import("./pages/teacher/ClassroomRoster.tsx")) },
        { path: vivaPaths.newAssignment, Component: lazy(() => import("./pages/teacher/NewAssignment.tsx")) },
        { path: vivaPaths.preparing, Component: lazy(() => import("./pages/teacher/PrepareProgress.tsx")) },
        { path: vivaPaths.assignment, Component: lazy(() => import("./pages/teacher/AssignmentClass.tsx")) },
        { path: vivaPaths.topics, Component: lazy(() => import("./pages/teacher/Topics.tsx")) },
        { path: vivaPaths.report, Component: lazy(() => import("./pages/teacher/StudentReport.tsx")) },
        ...legacyChildren("TEACHER"),
      ] },
      { element: <RoleRoute role="STUDENT" />, children: [
        { path: vivaPaths.student, Component: lazy(() => import("./pages/student/MyInterview.tsx")) },
        { path: vivaPaths.studentCourse, Component: lazy(() => import("./pages/student/StudentCourse.tsx")) },
        { path: vivaPaths.joinCourse, Component: lazy(() => import("./pages/student/JoinCourse.tsx")) },
        { path: vivaPaths.getReady, Component: lazy(() => import("./pages/student/GetReady.tsx")) },
        { path: vivaPaths.liveInterview, Component: lazy(() => import("./pages/student/LiveInterview.tsx")) },
        ...legacyChildren("STUDENT"),
      ] },
    ] },
  ] },
  { path: "*", element: <NotFound /> },
]}]);
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } });
createRoot(document.getElementById("root")!).render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);

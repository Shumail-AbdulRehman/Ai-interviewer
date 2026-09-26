import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, Outlet, RouterProvider, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ProtectedRoute from "./routes/ProtectedRoute.tsx";
import RoleRoute from "./routes/RoleRoute.tsx";
import AppShell from "./layouts/AppShell.tsx";
import "./index.css";

const SignIn = lazy(() => import("./pages/SignIn.tsx"));
const SignUp = lazy(() => import("./pages/SignUp.tsx"));
const AuthCallback = lazy(() => import("./pages/AuthcallBack.tsx"));
const RoleOnboarding = lazy(() => import("./pages/RoleOnboarding.tsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.tsx"));
const JoinClassroom = lazy(() => import("./pages/JoinClassroom.tsx"));
const ClassroomCreate = lazy(() => import("./pages/teacher/ClassroomCreate.tsx"));
const ClassroomOverview = lazy(() => import("./pages/teacher/ClassroomOverview.tsx"));
const ClassroomRoster = lazy(() => import("./pages/teacher/ClassroomRoster.tsx"));
const AssignmentEditor = lazy(() => import("./pages/teacher/AssignmentEditor.tsx"));
const AssignmentResults = lazy(() => import("./pages/teacher/AssignmentResults.tsx"));
const AttemptDetail = lazy(() => import("./pages/teacher/AttemptDetail.tsx"));
const StudentAssignments = lazy(() => import("./pages/student/Assignments.tsx"));
const StudentAssignmentDetail = lazy(() => import("./pages/student/AssignmentDetail.tsx"));
const Submission = lazy(() => import("./pages/student/Submission.tsx"));
const StudentInterview = lazy(() => import("./pages/student/Interview.tsx"));

function RouteFrame() {
  const location = useLocation();
  useEffect(() => {
    const title = location.pathname === "/" ? "Workspace" : location.pathname.startsWith("/student/interviews/") ? "Interview" : location.pathname.startsWith("/attempts/") ? "Attempt review" : location.pathname.startsWith("/assignments/") ? "Assignment" : location.pathname.startsWith("/classrooms/") ? "Classroom" : location.pathname === "/login" ? "Sign in" : location.pathname === "/signup" ? "Sign up" : "AI Interviewer";
    document.title = title === "AI Interviewer" ? title : `${title} · AI Interviewer`;
    const focusHeading = () => {
      const heading = document.querySelector<HTMLElement>("main h1");
      if (!heading) return false;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      return true;
    };
    const observer = new MutationObserver(() => { if (focusHeading()) observer.disconnect(); });
    const frame = window.requestAnimationFrame(() => {
      if (!focusHeading()) observer.observe(document.getElementById("root")!, { childList: true, subtree: true });
    });
    return () => { window.cancelAnimationFrame(frame); observer.disconnect(); };
  }, [location.pathname]);
  return <Suspense fallback={<main className="app-centered-status" role="status">Loading page…</main>}><Outlet /></Suspense>;
}
function NotFound() { return <main className="ui-page ui-page-narrow"><h1 tabIndex={-1} className="ui-page-title">Page not found</h1><p className="ui-meta mt-4">This address does not lead to a page in your workspace.</p><Link to="/" className="ui-button mt-7">Return to workspace</Link></main>; }
const router = createBrowserRouter([{ element: <RouteFrame />, children: [
  { path: "/auth/callback", element: <AuthCallback /> },
  { path: "/login", element: <SignIn /> },
  { path: "/signup", element: <SignUp /> },
  { element: <ProtectedRoute />, children: [
    { path: "/onboarding", element: <RoleOnboarding /> },
    { element: <AppShell />, children: [
      { path: "/", element: <Dashboard /> },
      { path: "/join/:classCode", element: <JoinClassroom /> },
      { element: <RoleRoute role="TEACHER" />, children: [
        { path: "/classrooms/new", element: <ClassroomCreate /> },
        { path: "/classrooms/:id", element: <ClassroomOverview /> },
        { path: "/classrooms/:id/roster", element: <ClassroomRoster /> },
        { path: "/classrooms/:classroomId/assignments/new", element: <AssignmentEditor /> },
        { path: "/assignments/:id/edit", element: <AssignmentEditor /> },
        { path: "/assignments/:id/results", element: <AssignmentResults /> },
        { path: "/attempts/:id", element: <AttemptDetail /> },
      ] },
      { element: <RoleRoute role="STUDENT" />, children: [
        { path: "/student/assignments", element: <StudentAssignments /> },
        { path: "/student/assignments/:id", element: <StudentAssignmentDetail /> },
        { path: "/student/assignments/:id/submission", element: <Submission /> },
        { path: "/student/interviews/:attemptId", element: <StudentInterview /> },
      ] },
    ] },
  ] },
  { path: "*", element: <NotFound /> },
]}]);
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } });
createRoot(document.getElementById("root")!).render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);

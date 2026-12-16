# Spec 32 — Client routing and old page removal

**Status:** Done
**Depends on:** Spec 25, Spec 26, Spec 27, Spec 28, Spec 29, Spec 30, Spec 31
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/main.tsx`, `client/src/lib/vivaRoutes.ts`, `client/tests/vivaRoutes.test.ts`, `specs/inventory/32-client-routing-and-cleanup.md`
**Reuses:** `INVENTORY.md#route-guards`, `client/src/layouts/AppShell.tsx`, `client/src/pages/teacher/Home.tsx`, `client/src/pages/teacher/NewAssignment.tsx`, `client/src/pages/teacher/PrepareProgress.tsx`, `client/src/pages/teacher/AssignmentClass.tsx`, `client/src/pages/teacher/StudentReport.tsx`, `client/src/pages/teacher/Topics.tsx`, `client/src/pages/student/MyInterview.tsx`, `client/src/pages/student/LiveInterview.tsx`

## Goal

Teachers and students land on the new screens: every new page is routed, role-guarded and lazy-loaded, old replaced
pages and the old voice hook are removed, and old URLs redirect.

## Scope

- `vivaRoutes.ts`: path constants + builders (`/teacher`, `/teacher/assignments/new`, `/teacher/assignments/:id/preparing`,
  `/teacher/assignments/:id`, `/teacher/assignments/:id/topics`, `/teacher/attempts/:attemptId`, `/student`,
  `/student/interviews/:assignmentId/live`) used by every page link (replace literal paths in specs 25–31 pages).
- `main.tsx`: lazy routes for all new pages under `ProtectedRoute` + `RoleRoute` inside `AppShell`; post-login redirect
  by role (`/teacher` or `/student`); redirects from old paths (old assignment editor/results/attempt detail and student
  assignment/interview/result routes) to their new equivalents or the role home.
- Delete replaced client files once unreferenced: `pages/teacher/AssignmentEditor.tsx`, `AssignmentResults.tsx`,
  `AttemptDetail.tsx`, `pages/student/Assignments.tsx`, `AssignmentDetail.tsx`, `Interview.tsx`, `Result.tsx`,
  `hooks/useAssignmentInterviewVoice.ts`, `lib/assignmentEditorModel.ts`, `lib/assignmentInterviewError.ts`,
  `lib/studentEligibility.ts` and their tests; old API functions only they used. Grep before each delete; legacy CV
  pages (`pages/Home.tsx`, `Interview.tsx`, `Profile.tsx`, `Result.tsx`) stay. List each deletion in the Log.
- Legacy cleanup in files spec 04 owns (spec 04 is an ancestor and Done, so there is no parallel conflict): drop the
  `--ui-*` aliases from `client/src/index.css` that no remaining file uses, and font packages in `client/package.json`
  that nothing imports. Record each removal in the Log.

## Explicit non-scope

- E2E tests of the routes → spec 33. Server routes → spec 23.

## Reuse first

- Existing `ProtectedRoute`, `RoleRoute`, lazy-loading pattern and `PageSkeleton` fallback in `main.tsx`.

## Steps

1. Route constants + tests. 2. Router. 3. Replace literal links. 4. Deletions with grep checks. 5. Alias cleanup.

## Done when

- [x] `node --experimental-strip-types --test tests/vivaRoutes.test.ts` passes: builders produce the listed paths;
      each old path maps to its redirect target; role home is `/teacher` for teachers and `/student` for students. [unit]
- [x] `npm test` (client) passes with 0 failures after deletions; counts before/after in the Log. [unit]
- [x] `grep -r "useAssignmentInterviewVoice" client/src` returns nothing. [static]
- [x] `specs/inventory/32-client-routing-and-cleanup.md` lists routes and deleted files. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Registered all eight Viva pages with React lazy loading, the existing session and role guards,
  AppShell, and the shared PageSkeleton. Existing sign-in and onboarding return paths still work through the
  router. The authenticated workspace root sends teachers to `/teacher` and students to `/student`.
  Pages from specs 25–31 use the shared Viva route builders.
  - Old teacher edit and results links point to the assignment class view because the editor was retired.
    Old attempt review links point to the Viva report. The old classroom-specific create path passes its course
    in the query. Old student assignment, interview, and result links go to My interviews because the live
    route requires an assignment ID and the new student flow gives results to the teacher. The former live
    page's `/student/interviews` back-link path also redirects there. Existing AppShell, classroom, and join
    links use the compatibility redirects where they still point to old paths.
  - Deleted `client/src/pages/teacher/AssignmentEditor.tsx`, `AssignmentResults.tsx`, and `AttemptDetail.tsx`
    from the teacher pages directory, and `client/src/pages/student/Assignments.tsx`, `AssignmentDetail.tsx`,
    `Interview.tsx`, and `Result.tsx` from the student pages directory. Deleted
    `client/src/hooks/useAssignmentInterviewVoice.ts`, `client/src/lib/assignmentEditorModel.ts`,
    `client/src/lib/assignmentInterviewError.ts`, `client/tests/assignmentEditorModel.test.ts`, and
    `client/tests/assignmentInterviewError.test.ts`. Removed the orphaned `apiPatch` export from
    `client/src/api/platform.api.ts`.
  - Kept `client/src/lib/studentEligibility.ts` and its test because the unrouted `Dashboard.tsx` still
    imports the helper and Dashboard is outside the deletion scope. Removed the unused `--ui-focus` and
    `--ui-font-sans` aliases from `client/src/index.css` and the unimported `@fontsource-variable/geist`
    dependency from the client manifest and lockfile. Other font packages are referenced by CSS.
  - All 7 focused route tests passed. The full client suite went from 88 passing tests before cleanup to
    90 passing tests after cleanup, with 5 retired tests removed and 7 added. Both runs had 0 failures and
    0 skips. Typecheck, lint, and build passed. Lint went from 27 warnings to 17 with 0 errors and no new
    warnings. The production build emitted eight separate Viva page chunks. The voice-hook grep returned
    0 matches and the inventory lists the routes and deleted files.
  - No tagged checks required deferral. Browser end-to-end coverage belongs to spec 33. GitHub issue and
    PR steps were skipped because the repository has no remote.

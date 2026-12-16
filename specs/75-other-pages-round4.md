# Spec 75 — Sign-in, onboarding and classroom pages

**Status:** Done
**Depends on:** 66, 67
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/tests/otherPagesRound4.test.tsx`, `specs/inventory/75-other-pages-round4.md`
**Reuses:** `client/src/layouts/AuthLayout.tsx`, `client/src/pages/SignIn.tsx`, `client/src/pages/SignUp.tsx`, `client/src/pages/RoleOnboarding.tsx`, `client/src/pages/JoinClassroom.tsx`, `client/src/pages/Profile.tsx`, `client/src/pages/teacher/ClassroomCreate.tsx`, `client/src/pages/teacher/ClassroomOverview.tsx`, `client/src/pages/teacher/ClassroomRoster.tsx`, `client/src/components/viva/InviteStudents.tsx`, `client/src/components/viva/ui/`, `specs/DESIGN-SYSTEM.md`

## Goal

Bring every remaining screen into the round-4 look so nothing feels like the old app.

## Scope

- Auth layout: sage canvas, brand mark and word, one centred column of form (the only centred layout), display
  title, Figtree fields, primary forest button.
- Onboarding, join classroom, profile, classroom create / overview / roster and invite students: page head,
  rules instead of cards, tables per the design system, notices for empty and error states.
- Restyle only; keep every behaviour and route. Legacy CV pages (`Home.tsx`, `Interview.tsx`, `Result.tsx`,
  `Dashboard.tsx`) only keep the spec-65 rename.
- This spec may edit these existing files and their unit tests: every file in Reuses except `client/src/components/viva/ui/` and `specs/DESIGN-SYSTEM.md`.

## Explicit non-scope

- Legacy CV product → spec 00 (left as is since intake round 1).

## Steps

1. Read the cited v3 screen, DESIGN-SYSTEM.md and the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass. Rebuild from the prototype with
   the app's components and tokens; never paste prototype HTML, CSS or script.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] Each listed page renders with round-4 primitives and no inline colour values. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Rebuilt sign-in, sign-up, role onboarding, class invitations, classroom creation, classroom overview,
  the roster and invite controls with round-4 tokens and shared page heads, buttons and notices. Auth uses a single
  centered column. The classroom tables use native headers and scroll on narrow screens. The roster keeps its
  confirmation and focus behavior, with member actions disclosed inline so the table cannot clip them. Join preview
  and roster reads use React Query for loading, retries and route-scoped data. Existing endpoints, routes, auth
  redirects, permissions, form payloads, and invite rotation and copy behavior are preserved.

  Scope decisions: `client/src/pages/Profile.tsx` is the legacy CV interview-history screen and has no Viva route.
  The architecture and task protect it, so the checklist applies to the routed account and classroom screens.
  There is no dedicated v3 prototype for these pages. The implementation follows the shared brand and page
  conventions, `create.html` for fields, `home.html` for tables, and `states.html` for feedback.
  Added `client/tests/otherPagesRound4.test.ts` as a Vite entry for the owned JSX tests because the existing
  Node unit glob matches only `.test.ts`.

  Nine of the initial ten render checks failed before the restyle. The final focused run passed 13/13 and the
  full client suite passed 184/184, both with zero skips. Client typecheck, lint and production build passed.
  Lint reported zero errors and 15 existing warnings. Vite reported its existing chunk-size advisory.
  Playwright passed 38 checks with one existing live topic-progress fixme, including invite rotation, copying
  and approving a join request. No browser assertions, fixtures or baselines needed changes. Reviewed desktop
  sign-in and mobile teacher sign-up in Chromium using fixture auth settings.

  No requirements-tagged checks to defer. GitHub issue and PR steps were skipped because there is no remote.

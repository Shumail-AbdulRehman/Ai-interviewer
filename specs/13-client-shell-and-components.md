# Spec 13 — Client app shell and shared components

**Status:** Done
**Depends on:** Spec 04
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/layouts/AppShell.tsx`, `client/src/components/viva/ui/`, `client/src/lib/shellModel.ts`, `client/tests/shellModel.test.ts`, `specs/inventory/13-client-shell-and-components.md`
**Reuses:** `DESIGN-SYSTEM.md#component-conventions`, `DESIGN-SYSTEM.md#layout-conventions`, `design/v3/home.html`, `design/v3/results.html`, `INVENTORY.md#product-components`, `INVENTORY.md#route-guards`

## Goal

The sidebar app shell and the shared presentational components every screen uses, built once from tokens.

## Scope

- `AppShell.tsx` rebuilt as the v3 sidebar: logo mark + "Viva"; for teachers a course switcher (existing classrooms
  list; selecting one sets the active classroom in the URL search param `classroomId`), nav (Assignments with the
  attention count badge, Students, Schedule placeholders linking to existing classroom pages), an "Assignments" section
  listing that course's assignments; user block at the bottom. Students: "My interviews". Under 1000px it becomes a top
  bar. Keeps rendering `<Outlet/>` and existing role routing.
- `components/viva/ui/`: `Button` (variants/sizes from the design system), `Badge`, `VerdictMark`, `VerdictLabel`,
  `TopicBar`, `ScoreText`, `Notice` (neutral/blue/red, spinner or icon, actions), `Card`, `Spinner`, `Avatar`
  (initials), `SegmentedFilter`, `PageHead` (breadcrumbs, title, meta line, actions), `SectionHead`, `EmptyBlock`,
  `ProgressSegments`. All use tokens only; icons from `react-icons/lu`.
- `shellModel.ts`: pure helpers (initials, nav items per role, attention badge text).

## Explicit non-scope

- Any page content → specs 25–31. Route table changes → spec 32. Probe trail and examiner orb → specs 28 and 31.

## Reuse first

- Existing `components/product/*` (`Breadcrumbs`, `EmptyState`, `PageSkeleton`, `ConfirmDialog`, `Field`): restyle or
  wrap them in place of new duplicates where the concept matches; list each decision in the Log. Existing classroom
  queries for the course switcher (`client/src/api/platform.api.ts`).

## Steps

1. Build the components from `design/v3` with tokens; no copied CSS.
2. Rebuild `AppShell.tsx`.
3. Test the pure model.

## Done when

- [x] `node --experimental-strip-types --test tests/shellModel.test.ts` passes: initials for one, two and three-word
      names; teacher nav has Assignments with badge "3" when 3 attention items; student nav has only "My interviews". [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] No raw hex or palette class in `client/src/components/viva/ui/` or `AppShell.tsx` (grep in the Log). [static]
- [x] `specs/inventory/13-client-shell-and-components.md` lists every component with its props in one line. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Rebuilt the authenticated shell with the v3 desktop sidebar, a top bar with a native menu
  disclosure below 1000 px, teacher course selection in `classroomId`, role navigation, assignment links and the
  existing logout control. Added all 15 shared components and the pure shell model. Three-word initials use the
  first and last words. The badge counts attention rows, matching the three-row v3 reference.

  The current client has the legacy route table and the Viva teacher endpoint is still awaiting spec 23. The
  shell subscribes to `getTeacherHome` with `vivaKeys.home`, uses the existing classroom list query for course
  selection, and falls back to the existing classroom detail query for assignment links on a home request
  failure. The fallback has no attention count. Links use mounted routes, including the classroom roster for
  Students and classroom overview for Schedule. Course changes go to the current teacher workspace at `/`
  with the selected `classroomId`. The current student assignment page serves My interviews until spec 32.
  Existing guards, onboarding redirect and the full-screen interview outlet remain in place.

  `PageHead` wraps `Breadcrumbs` and `PageHeader`. `EmptyBlock` wraps `EmptyState`. `Notice` wraps `Feedback` for
  live-region semantics and uses `Spinner` for inline loading. `Badge` implements the v3 outline and dot
  variants while existing pages still use `StatusLabel`. `PageSkeleton` remains the existing page-level loading
  component. `ConfirmDialog` and `Field` remain the shared choices for confirmation and form fields. Existing
  product component files are outside the ownership boundary, so wrapper styles are scoped to this spec's UI.

  Verified with 7/7 focused shell model tests, 28/28 client unit tests, `npx tsc -b`, `npm run lint`
  and `npm run build`. Lint reported 0 errors and 27 baseline warnings, down from 28 after removing the
  previous shell's state-in-effect warning. The inventory lists the shell and every component with its props.
  The following scan returned zero matches (exit 1).

  ```sh
  rg -n --pcre2 '#[[:xdigit:]]{3,8}\b|(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}\b|(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:black|white)\b' client/src/components/viva/ui/ client/src/layouts/AppShell.tsx
  ```

  No Done-when items were deferred. End-to-end coverage belongs to spec 33. GitHub issue and PR steps were
  skipped because the repository has no remote.

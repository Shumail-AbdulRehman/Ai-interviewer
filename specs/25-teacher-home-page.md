# Spec 25 — Teacher home page

**Status:** Done
**Depends on:** Spec 07, Spec 13
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/teacher/Home.tsx`, `client/src/lib/teacherHomeModel.ts`, `client/tests/teacherHomeModel.test.ts`, `specs/inventory/25-teacher-home-page.md`
**Reuses:** `design/v3/home.html`, `design/v3/states.html`, `DESIGN-SYSTEM.md#layout-conventions`, `client/src/components/viva/ui/`, `client/src/api/viva.api.ts`, `client/src/lib/vivaQueryKeys.ts`

## Goal

The teacher's start page answers "what needs me today" first: attention items with one action each, then the course's
assignments with progress and median.

## Scope

- Layout from `design/v3/home.html`: page head (course name, "New assignment" primary button → `/teacher/assignments/new`),
  "Needs your attention" list, assignment table (title, topics, interview dates, progress done/total + missed, median,
  state badge, chevron to the class view).
- Attention rows (`teacherHomeModel.ts` maps DTO kinds to icon, tone, text and action): missed → "Give new slots"
  (calls new-slot for each missed participant, then invalidates home); review → "Open" first flagged report;
  marking_failed → "Retry marking"; prepare_failed → "Open" the preparing screen; ready → "View schedule". Empty list
  → one quiet line "Nothing needs you right now."
- States: skeleton rows while loading; red notice with retry on error; empty course → empty block with the primary
  action. Polls every 30 s while any assignment is `preparing` or `running`.
- Mobile: table becomes stacked rows (design system).

## Explicit non-scope

- Route registration → spec 32. Class view → spec 27. Preparing screen → spec 26.

## Reuse first

- Components from spec 13 only; react-query keys from spec 07. No new shared component (add it to spec 13's folder via
  a Log line request if truly missing).

## Steps

1. Model + tests. 2. Page with all states.

## Done when

- [x] `node --experimental-strip-types --test tests/teacherHomeModel.test.ts` passes: each attention kind maps to its
      label and action; "3 students missed their slot" pluralises (1 → "1 student missed their slot"); assignment
      state badges map preparing/scheduled/running/finished/failed; median shows "—" when null. [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] No raw hex or palette class in the page (grep in the Log). [static]
- [x] `specs/inventory/25-teacher-home-page.md` lists the page and model. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Implemented the course-aware teacher home with attention actions, a responsive assignment table,
  shared loading, empty and retry states, and 30-second polling while an assignment is preparing or running.
  The page uses the shell's classroom query and course selection convention, including the first teacher course
  as the fallback. With no courses it links to the existing classroom creation page.
  The model supplies attention labels, action types, date ranges, state badges and the null median fallback.

  The home DTO supplies names and counts. Actions fetch the current class view for participant and attempt IDs.
  Review selects the first flagged participant in the home API's participant order. New slots and marking retries
  run once per eligible row in sequence. The page reports partial failures and invalidates home and class data
  after the batch so retries use fresh eligibility. View schedule links to the assignment class view, where
  spec 27 will display student slot times. Spec 32 owns route registration and shared route builders.

  All 8 focused tests and all 48 client unit tests passed with zero failures or skips. `npx tsc -b`,
  `npm run lint` and `npm run build` passed. Lint reported zero errors and 27 baseline warnings.
  The inventory records the page, model and tests. The following token scan returned zero matches (exit 1).

  ```sh
  rg -n --pcre2 '#[[:xdigit:]]{3,8}\b|(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}\b|(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:black|white)\b' client/src/pages/teacher/Home.tsx
  ```

  There were no deferred Done-when items. Browser end-to-end verification belongs to spec 33.
  GitHub issue and PR steps were skipped because the repository has no remote.

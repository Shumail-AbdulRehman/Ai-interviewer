# Spec 26 — New assignment and preparing page

**Status:** Done
**Depends on:** Spec 07, Spec 13
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/teacher/NewAssignment.tsx`, `client/src/pages/teacher/PrepareProgress.tsx`, `client/src/lib/newAssignmentModel.ts`, `client/tests/newAssignmentModel.test.ts`, `specs/inventory/26-new-assignment-page.md`
**Reuses:** `design/v3/create.html`, `design/v3/states.html`, `client/src/components/viva/ui/`, `client/src/api/viva.api.ts`

## Goal

The teacher creates an assignment with one form (title, PDF, interview days, daily hours, students), sees immediately
whether the time fits, and then watches preparation finish with plain-language steps.

## Scope

- Form from `design/v3/create.html`: title; PDF drop zone (click or drop, shows name/size/pages after upload, "Replace");
  from/to dates; daily start/end; students ("All N students" default, or pick); a live capacity line computed
  client-side ("42 students need about 8.4 hours. You have 21 hours across 3 days.") turning red with the shortfall.
  One primary action "Prepare and publish"; secondary "Cancel". A short "What happens next" list on the side.
- Submit: create → upload PDF (progress) → start prepare → navigate to `PrepareProgress` (`/teacher/assignments/:id/preparing`).
  Errors inline at the field: `PDF_NO_TEXT` on the drop zone with the scanned-PDF message; `NOT_ENOUGH_TIME` on the
  dates with needed/available hours.
- `PrepareProgress.tsx`: polls prepare status every 2 s; shows the 5 steps (done/active/todo) with details
  ("Found 5 topics"); on READY a blue notice "Published. Students can see their slots." with "Open assignment"; on
  FAILED a red notice with the safe error text and "Try again" (POST prepare).
- `newAssignmentModel.ts`: validation (title 3–120, PDF required, to ≥ from, end − start ≥ 1 h), capacity estimate
  (12 min per student, last 12 min of each day unused, same as the server), step view mapping.

## Explicit non-scope

- Routes → spec 32. Editing an assignment after publish → spec 00 (decided out of scope).

## Reuse first

- `Field`/inputs from existing product components (restyled in 13); upload progress via `viva.api.ts`.

## Steps

1. Model + tests. 2. Form page. 3. Progress page.

## Done when

- [x] `node --experimental-strip-types --test tests/newAssignmentModel.test.ts` passes: 42 students over 3 days of
      09:00–16:00 is enough (needs 8.4 h); 120 students over 1 day is short with the exact hours; to before from and
      a 30-minute day are invalid; the step mapping marks steps before the active one as done. [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] No raw hex or palette class in either page (grep in the Log). [static]
- [x] `specs/inventory/26-new-assignment-page.md` lists pages and model. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the teacher assignment form with the existing classroom selection and approved roster,
  PDF click/drop and replacement, upload progress and metadata, schedule validation, live capacity, and field-level
  PDF and capacity errors. The submission uses the shared create, upload, and prepare calls. Added the five-step
  preparation page with 2-second polling while preparing, details from the status response, a publication link,
  and retry after failure.

  The scope's “last 12 min of each day unused” conflicts with spec 09's scheduler, which counts a full 12-minute
  slot ending exactly at the daily cutoff. The client counts whole slots per day and discards each day's remainder.
  Successful estimates display the total hours selected. Shortfalls use usable slot minutes and accept the server's
  authoritative minute counts when it responds with NOT_ENOUGH_TIME. The browser estimate uses calendar dates and
  wall-clock hours because the create response does not expose the server's configured Viva timezone. The server
  accounts for timezone transitions; the preparation job also checks that the slots are still in the future.

  PDF page counts come from the upload response and are also carried to the preparation checklist on navigation.
  Retries reuse the draft ID for unchanged create details and reuse an already accepted PDF. Edits to the create
  details need a new draft because the Viva API has no update endpoint. A create response lost before the client
  receives the draft ID cannot be recovered through the current API.

  The focused model file passed 7 tests. The full client unit suite passed 55 tests, with 0 failures and 0 skips.
  Client typecheck, lint, and build passed. Lint reported 0 errors and 27 baseline warnings. A separate Vite
  build with both new page modules as entries also passed. Route registration and browser end-to-end coverage
  belong to specs 32 and 33. The inventory lists both pages, the model, and the test file.

  The token scan returned zero matches (exit 1).

  ```sh
  rg -n --pcre2 '#[[:xdigit:]]{3,8}\b|(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}\b|(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:black|white)\b' client/src/pages/teacher/{NewAssignment,PrepareProgress}.tsx
  ```

  No Done-when items were deferred. GitHub issue and PR steps were skipped because the repository has no remote.

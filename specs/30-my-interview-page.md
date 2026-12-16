# Spec 30 — Student "My interviews" page

**Status:** Done
**Depends on:** Spec 07, Spec 13
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `client/src/pages/student/MyInterview.tsx`, `client/src/lib/myInterviewModel.ts`, `client/tests/myInterviewModel.test.ts`, `specs/inventory/30-my-interview-page.md`
**Reuses:** `design/v3/my-interview.html`, `design/v3/states.html`, `client/src/components/viva/ui/`, `client/src/api/viva.api.ts`, `INVENTORY.md#classroom-time`

## Goal

A student sees their next interview at a glance (assignment, day, time, what to expect) and joins it with one large
button the moment the window opens; past and missed interviews are listed calmly, without marks.

## Scope

- Layout from `design/v3/my-interview.html` (narrow 760px page): the next interview card: assignment + course,
  "Thursday 12 Dec, 10:24" in the student's local format, a countdown line ("Opens in 2 h 14 min", updates every 30 s;
  "Open now, closes at 10:39" inside the window), the "Join interview" `lg` blue button (enabled only when `open` or
  `in_progress`; "Rejoin" for in_progress) → `/student/interviews/:assignmentId/live`.
- "What to expect" list: 5 to 10 minutes; you talk, the examiner asks follow-up questions; Urdu or English both fine;
  quiet room and headphones; the teacher receives the results.
- Other interviews list: done ("Finished · 8 min · Your teacher will receive the results"), missed ("Missed. Ask your
  teacher for a new slot."), upcoming.
- States: loading skeleton, error notice with retry, no interviews → empty block "No interviews scheduled yet."
- `myInterviewModel.ts`: pick the next card (open/in_progress first, then the soonest upcoming), countdown text, button
  state, row text per state.

## Explicit non-scope

- The live page and setup check → spec 31. Routes → spec 32. Showing marks to students → spec 00 (decided: teacher only).

## Reuse first

- `classroomTime.ts` formatting helpers; spec 13 components; `vivaKeys.studentInterviews`.

## Steps

1. Model + tests. 2. Page.

## Done when

- [x] `node --experimental-strip-types --test tests/myInterviewModel.test.ts` passes: an open interview is chosen over
      a sooner upcoming one; countdown text for 2 h 14 min, 45 min and inside the window; the button is disabled for
      upcoming, "Join interview" for open, "Rejoin" for in_progress; no text in any state mentions a score. [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] No raw hex or palette class in the page (grep in the Log). [static]
- [x] `specs/inventory/30-my-interview-page.md` lists page and model. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the 760px student page, slot view model, and unit tests. The page uses the shared
  Viva API, query key, and components. It refreshes its clock every 30 seconds and refetches at the next
  slot's window boundary to pick up admission changes. The live link uses the server's open or resumable
  state, and a known closing boundary disables it while the list refreshes. Finished rows show rounded
  minutes when the API provides duration and always say the teacher receives the results.
  - `classroomTime.ts` produces fixed ISO-shaped form values for an explicit classroom time zone. The view
    model uses `Intl.DateTimeFormat` directly for the student's browser locale and time zone. That keeps
    the display local and leaves the shared form utility in its existing scope.
  - The slot card groups the Join or Rejoin action with its countdown. The prototype's equipment checklist
    belongs to spec 31, so the page has the scoped What to expect list. The page exports a component for
    spec 32 to route. Rendering through the app's route table is pending that wiring, and browser flow
    coverage belongs to spec 33.
  - The focused file passed 8 tests and the full client suite passed 83, with zero failures or skips.
    Client `npx tsc -b`, `npm run lint`, and `npm run build` passed. Lint reported 0 errors and 27 warnings,
    identical to the pre-change baseline. The inventory records the page, model, and tests.
  - The following scan returned zero matches (exit 1).

    ```sh
    rg -n --pcre2 '#[[:xdigit:]]{3,8}\b|(?:bg|text|border|ring|fill|stroke|from|via|to|outline|decoration|divide|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}\b|(?:bg|text|border|ring|fill|stroke|from|via|to)-(?:black|white)\b' client/src/pages/student/MyInterview.tsx
    ```

  No Done-when items required deferral. GitHub issue and PR steps were skipped because the repository has no remote.

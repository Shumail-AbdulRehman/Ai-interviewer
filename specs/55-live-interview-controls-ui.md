# Spec 55 — Live interview controls and captions

**Status:** Done
**Depends on:** 53, 54
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/55-live-interview-controls-ui.md`
**Reuses:** `client/src/hooks/useVivaVoice.ts`, `DESIGN-SYSTEM.md`, `design/v3/live.html`, `client/src/components/viva/ui/`, `client/src/pages/student/LiveInterview.tsx`, `client/src/lib/liveViewModel.ts`, `client/tests/liveViewModel.test.ts`

## Goal

Give the student calm, obvious controls and context during the interview so it feels guided, not robotic.

## Scope

- Two secondary buttons beside “Done answering”: “Repeat question” and “I need a moment”, wired to the spec 54
  hook; keyboard accessible, disabled while the examiner speaks.
- Always show the current question text (with `lang`/`dir` for Urdu script) and a gentle caption for the
  examiner's action (“Take your time”, “Here is an easier one”, “Moving to the next topic”).
- A short, friendly pre-start note: you can say “I don't know”, ask to repeat, or ask for a moment.
- Visual one-minute-left cue matching the spoken notice. Use DESIGN-SYSTEM tokens only.
- This spec may edit these existing files and their unit tests: `client/src/pages/student/LiveInterview.tsx`, `client/src/lib/liveViewModel.ts`, `client/tests/liveViewModel.test.ts`.

- **English examiner default (user, 2026-12-12):** the examiner speaks **English** by default; students may answer in
  Urdu, English or both and are judged equally. Config `VIVA_EXAMINER_LANGUAGE` = `english` (default) | `urdu_mix`
  (the spec 45 §5 mirroring behaviour). In `english` mode every examiner line (phrases, openers, easier questions,
  generated follow-ups, transitions, closing) is plain, simple English; Urdu wording is used only in `urdu_mix`.
  Student copy should say: “The examiner asks in English. Answer in English, Urdu or both.”

## Explicit non-scope

- Hook behaviour → spec 54. Server actions → spec 53.

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] View-model tests: button enablement per phase, captions per action, Urdu script direction, one-minute cue. [unit]
- [x] Client `npx tsc -b`, lint (0 errors), `npm test` and build pass. [static]

## Log

- **2026-12-12** — Added Repeat question and I need a moment beside Done answering using the existing hook
  handlers and availability flags. The screen displays the current question with Urdu-script language and
  direction attributes, politely announces the examiner's action caption, and explains the English default and
  spoken requests before starting.
  - The socket exposes elapsed seconds but has no dedicated frame for the spoken notice or the configured
    examiner language. The setup note describes the English default. The visual cue uses the current
    600-second hard limit and appears from 540 seconds during active conversation. The spoken notice can
    follow at a turn boundary or be skipped by an early finish. Exact synchronization and the
    assignment-specific budget need server data beyond this spec's scope. Spec 57 owns the budget.
  - All 9 focused and all 113 client unit tests passed with zero failures, skips, or TODOs. Client
    `npx tsc -b`, strict typechecking of the focused test file, lint, and build passed. Lint reported
    zero errors and 17 existing warnings outside the changed files. Vite reported its chunk-size warning.
  - No tagged checks to defer. Browser acceptance remains with spec 58. GitHub issue and PR steps were
    skipped because the repository has no remote.

- **2026-12-12** — Fixed the desktop and mobile Live visual regressions. Repeat question and I need a
  moment are shown beside Done answering while the examiner asks a question and while the student can
  answer. Both remain disabled during examiner playback. The requests are hidden while an answer is
  being processed, when neither applies. This eliminates the extra footer row and displaced question
  at 390 px and the extra disabled buttons at 1440 px. Added a view-model regression for control visibility
  across all phases. Playwright passed both Live comparisons against the existing baselines.
  - All 10 focused and 114 client unit tests passed. Client typecheck and production build passed. Lint
    reported zero errors and 17 existing warnings outside the changed files. Vite reported its existing
    chunk-size warning. Playwright passed 37 tests with the existing spec 35 skip.
  - The one-minute cue remains clock-based because the socket does not report delivery of the spoken notice.
    No tagged checks to defer. GitHub issue and PR steps were skipped because the repository has no remote.


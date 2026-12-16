# Spec 57 — Interview length fits the assignment

**Status:** Done
**Depends on:** 49, 50, 53
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/interviewBudget.ts`, `server/tests/vivaInterviewBudget.test.ts`, `specs/inventory/57-content-sized-interview-length.md`
**Reuses:** `server/src/viva/live/policy.ts`, `server/tests/vivaPolicy.test.ts`, `server/src/viva/live/session.ts`, `server/src/viva/contracts/topicGuide.ts`, `server/src/viva/contracts/dto.ts`, `server/src/viva/student/studentInterviews.ts`, `client/src/pages/student/MyInterview.tsx`, `client/src/pages/teacher/NewAssignment.tsx`, `ARCHITECTURE.md#scoring-rules`

## Goal

End the interview as soon as the examiner knows whether the student understands each core concept, so a small
assignment gets a short interview instead of being stretched to ten minutes (spec 45 §8).

## Scope

- `interviewBudget.ts`: pure function from a topic guide to `{ targetSec, softCloseSec, hardCloseSec }`:
  target ≈ 90 s × core + 45 s × extra topics, clamped to 120–600 s; soft close = target (+ up to 60 s grace to
  finish an open topic); hard close stays 600 s. Constants named and documented.
- Policy uses the budget instead of the fixed `MIN_INTERVIEW_SEC` / `SOFT_CLOSE_SEC`: close when every core topic
  is decided (understood with reason, or not shown after easier question / second “I don't know” / unclear
  streak), even before the target; ask extra topics only while time is under target; after a reasoned correct
  answer allow at most one confirming probe, then move on.
- Session passes the budget from the frozen guide snapshot; the one-minute notice (spec 53) is relative to the
  budget's soft close.
- Student DTO and page: show “About N minutes” from the budget instead of the fixed “5 to 10 minutes”; teacher
  New assignment copy says interviews last “2 to 10 minutes, depending on how much the assignment covers”.
- This spec may edit the reused policy, session, DTO, student interviews and the two client pages and their unit
  tests.

- **English examiner default (user, 2026-12-12):** the examiner speaks **English** by default; students may answer in
  Urdu, English or both and are judged equally. Config `VIVA_EXAMINER_LANGUAGE` = `english` (default) | `urdu_mix`
  (the spec 45 §5 mirroring behaviour). In `english` mode every examiner line (phrases, openers, easier questions,
  generated follow-ups, transitions, closing) is plain, simple English; Urdu wording is used only in `urdu_mix`.

## Explicit non-scope

- Slot length (stays 12 minutes) → spec 45 (decided). Score formula → spec 03 (unchanged; unreached extra topics
  are already excluded, unreached core topics follow the README open-question default).

## Steps

1. Write budget tests for 1, 3 and 7-topic guides and the clamps.
2. Replace fixed close constants in policy with budget inputs; update policy tests (early close when all core
  decided; no over-probing; extras gated by time).
3. Wire session, DTO and the two pages; run all suites.

## Done when

- [x] Budget tests: 2 core + 1 extra → about 4 minutes; 1 core → 2 minutes; 7 topics → capped at 10. [unit]
- [x] Policy tests: closes as soon as all core topics are decided, even at 2 minutes; never asks more than one
      confirming probe after a reasoned answer; extra topics only before target. [unit]
- [x] Student page shows the per-assignment estimate; view-model or DTO test covers it. [unit]
- [x] Server and client typecheck, client lint (0 errors), all unit suites and both builds pass. [static]

## Log

- **2026-12-12** — Added the guide-based target and grace window. The session uses the frozen guide for deadline and
  notice timing, preserves committed answers at cutoff, and closes once the core outcomes are decided. The policy
  permits one application probe after a reasoned answer and counts a replayed fallback as that probe. The existing
  English default, Urdu/English answer handling and mirroring passed the session regressions.
  - The grace window serves only a topic already open at the target. Optional topics can open below target once
    all core topics have been visited and the core outcomes are still unresolved. When the core outcomes are
    decided, or the legal questions are exhausted, the interview closes immediately. The spec 56 fixture used by
    the offline session evaluation now checks the notice at 270 seconds and close at 330 for its three-core guide.
  - A valid seven-topic guide has at most five core topics, so its largest target is 540 seconds and its soft close
    is 600 seconds. The unit tests exercise both that case and the pure calculator's 600-second target clamp using
    synthetic input. The guide contract requires at least three topics, so the one-topic test also uses the pure
    calculator directly.
  - Student cards supply `estimatedDurationSec` alongside the existing completed duration. The page rounds the
    estimate to the nearest minute and keeps the previous copy for payloads without a usable guide estimate,
    including older API responses. The teacher creation page explains the content-dependent range.
  - Passed 107 focused and 490 full server unit tests, and 114 client unit tests, with zero failures, skips, or TODOs.
    Both typechecks and builds passed, and the focused server tests passed strict typechecking. Client lint reported
    zero errors and 17 pre-existing warnings in files outside this spec. Vite reported its chunk-size warning.
    The spec validator reported zero errors and 100 advisory warnings across the spec set.
  - This spec has no `[requires: …]` checks. GitHub issue and PR steps were skipped because the repository has no remote.


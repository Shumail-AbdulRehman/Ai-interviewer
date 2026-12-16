# Spec 85 — Conversation contracts and settings

**Status:** Done
**Depends on:** 83
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/contracts/coverage.ts`, `server/tests/vivaCoverageContract.test.ts`, `specs/inventory/85-conversation-contracts-and-settings.md`
**Reuses:** `server/src/viva/contracts/liveTurn.ts`, `server/src/viva/contracts/topicGuide.ts`, `server/src/config/env.ts`, `ARCHITECTURE.md#conversational-live-engine`

## Goal

Land the shared shapes and settings first, so the turn-taking, tracking, examiner and marking specs can be built side by
side.

## Scope

- **Point coverage**: status `none | partly | met | contradicted`, a short note in the student's words, and the number of
  questions aimed at the point. A coverage record per topic, keyed by understanding point id.
- **Examiner decision line**: intent, verdict, move, target point id (may be empty) and gap.
- **Point updates line**: a list of changed points with new status and optional note. Unknown point ids are ignored.
- **Stored question details**: target point id, source (`opener`, `live`, `prepared`, `easier`, `repeat`) and whether it
  is a return visit.
- **Stored answer details**: how the answer ended (`finished`, `unsure`, `unfinished`, `maximum`, `control`, `manual`), the
  wait used, point updates, gap, judge failure code, and why a topic ended (`covered`, `plateau`, `stuck`, `time`,
  `fault`).
- Stored details live in the existing `timing` JSON column of `AssignmentInterviewMessage`. Every new field is optional, so
  old interviews still load. No database migration.
- **Settings** validated in `config/env.ts` and listed in `.env.example`: the four waits, the first-reply limit (1.5 s),
  the total reply limit (4 s) and the speech language setting, with the spec 83 defaults.
- This spec may edit these existing files and their unit tests: `server/src/viva/contracts/liveTurn.ts`,
  `server/src/config/env.ts`, `server/.env.example`.

## Explicit non-scope

- Choosing the next question from coverage → spec 90 and spec 93.
- Writing these details during an interview → spec 95 and spec 96.
- The new marking status → spec 92.

## Reuse first

- Extend the verdict, move and intent enums already in `contracts/liveTurn.ts`; do not create second versions.

## Steps

1. Read the architecture section and the current contracts.
2. Write contract tests first, including a stored message from before this change.
3. Add the contracts and settings.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaCoverageContract.test.ts` passes: valid lines parse, unknown statuses are rejected, unknown point ids are dropped, and an old `timing` value still parses. [unit]
- [x] Settings tests pass: defaults match spec 83 and a minimum wait above the maximum is refused at startup. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Added the coverage contract and the wait, reply and language settings. Spec 98 later removed the old `VIVA_JUDGE_TIMEOUT_MS`, `VIVA_SPECULATE_MIN_TURN_PROBABILITY`, `VIVA_TURN_GRACE_MS` and the two commit-strategy settings.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.

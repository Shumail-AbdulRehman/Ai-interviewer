# Spec 18 — Report, score override, review, new slot API

**Status:** Done
**Depends on:** Spec 03, Spec 09
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/routes/attemptReport.route.ts`, `server/src/controllers/attemptReport.controller.ts`, `server/src/viva/results/studentReport.ts`, `server/src/viva/results/teacherActions.ts`, `server/tests/vivaStudentReport.test.ts`, `server/tests/vivaTeacherActions.test.ts`, `specs/inventory/18-report-api.md`
**Reuses:** `ARCHITECTURE.md#http-api-contract`, `server/src/viva/contracts/dto.ts`, `server/src/viva/contracts/liveTurn.ts`, `server/src/viva/quotes.ts`, `server/src/viva/schedule/slots.ts`, `server/src/viva/queues.ts`, `server/tests/vivaFixtures.ts`, `design/v3/report.html`

## Goal

The teacher's per-student report endpoint returns the probing trail with highlighted quotes, and the teacher can change
the score, mark a flagged report as checked, give a missed student a new slot, and retry failed marking.

## Scope

- `GET /viva-attempts/:attemptId/report` → `StudentReport`:
  - Topics weakest first (not understood, partly, understood; core before extra within a verdict).
  - For not-understood and partly topics: `steps` built from the transcript messages of that topic in order: the
    examiner question (label from its `move`: opening question / Asked why / Tested the claim / Dug deeper / Applied it
    / Simpler question / Brought back) and the student answer with `highlights` from the marking result's verified
    quotes (wrong statements → `wrong`; shown points → `right`) via `highlightSpans`; `broke: true` on the answer whose
    wrong statement has `exposedByQuestionSequence` = that question. `whatsWrong` and `correctIdea` from the topic's
    main wrong statement.
  - Understood topics: `evidenceLine` from the finding.
  - `transcript[]` (speaker, text, display text), score fields, `needsReview`, `reviewReasons`, summary.
- `POST /viva-attempts/:attemptId/score` `{score, reason}`: score 0–10 in 0.5 steps, reason 3–500 chars; sets teacher
  fields; AI score untouched; audit log entry (existing `AuditLog`).
- `POST /viva-attempts/:attemptId/review/resolve`: sets `reviewResolvedAt/ById`.
- `POST /viva-participants/:participantId/new-slot`: only for a participant with no completed attempt; computes
  `nextFreeSlot` against all taken slots of the assignment; creates a `RETAKE` grant (`slotStartsAt`, ±window,
  `createdById`, reason "missed slot"); returns the slot. 409 `NO_FREE_SLOT` when none.
- `POST /viva-attempts/:attemptId/mark/retry`: only when the evaluation is FAILED (else 409 `NOT_FAILED`);
  in one transaction bumps `generation`, resets `retryCount`, sets `QUEUED` and writes an `EvaluationOutbox` row with
  the viva mark event from `viva/queues.ts` (spec 21's dispatcher routes it). Nothing else may block re-marking.
- Teacher must own the classroom.

## Explicit non-scope

- Marking itself → spec 12; the queue consumer → spec 21. Mounting → spec 23. Student-facing results → spec 00 (decided: teacher only).

## Reuse first

- `highlightSpans`, `nextFreeSlot`, move labels and fixtures as listed; the existing `AuditLog` model and `EvaluationOutbox`
  table; do not edit `evaluationOutbox.service.ts` or the dispatcher (spec 21 owns the dispatcher).

## Steps

1. Pure report builder over loaded rows + tests. 2. Teacher actions with `deps` + tests. 3. Controller + router test.

## Done when

- [x] `node --import tsx --test tests/vivaStudentReport.test.ts` passes: topics are ordered weakest first; a probe
      question gets the label for its move; wrong quotes produce `wrong` highlights at the right offsets; the exposing
      step has `broke: true`; understood topics carry only `evidenceLine`. [unit]
- [x] `node --import tsx --test tests/vivaTeacherActions.test.ts` passes: score 7.3 or 11 → 422; a valid override keeps
      `aiScore`; new slot for a completed participant → 409; new slot picks the earliest free slot and creates a RETAKE
      grant; mark retry from FAILED bumps generation and writes one outbox row with the viva event;
      retry when READY → 409. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/18-report-api.md` lists routes and functions. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the classroom-owner report router, report projection, audited teacher score override, review
  resolution, retake slot allocation, and transactional Viva marking retry. Recorded routes and functions in the
  inventory. Mounting and outbox dispatch remain with specs 23 and 21, respectively.
  - The response follows the existing DTO. Unasked topics sort after the three assessed verdicts and understood
    topics use the finding as their evidence line. The first verified wrong statement supplies the topic explanation.
    Probe highlights use stored answer text for UTF-16 offsets. The transcript also includes the stored display text.
    Pending, failed, or older marking results still expose the transcript. Roll is null because the user model has
    no roll field, matching spec 16.
  - A review resolution retains the original flag and reasons for audit and clears the actionable flag in the DTO.
    Repeated resolutions preserve the first timestamp. Score, review, and marking retry return 204 since their
    client calls return void. Production wiring lives in the owned route file, following the adjacent teacher route
    pattern and keeping within the spec's file list.
  - Retake scheduling uses the shared scheduler and counts non-revoked slots as occupied, matching spec 09. It
    retries serialization conflicts and treats a missing schedule as `NO_FREE_SLOT`. Marking retries clear failure
    and lease metadata using the existing retry pattern, with `FAILED` as the only evaluation eligibility check.
  - Report tests passed **5 of 5**, teacher action and router tests passed **7 of 7**, and the full server suite
    passed **284 of 284** with zero failures or skips. Server typecheck and build passed. Only the server package
    was touched, and it has no lint script.
  - No tagged checks required deferral. GitHub issue and PR steps were skipped because the repository has no remote.

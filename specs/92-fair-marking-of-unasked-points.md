# Spec 92 — Fair marking of points never asked

**Status:** Done
**Depends on:** 85
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/tests/vivaUnaskedPoints.test.ts`, `specs/inventory/92-fair-marking-of-unasked-points.md`
**Reuses:** `server/src/viva/contracts/marking.ts`, `server/src/viva/marking/markAttempt.ts`, `server/src/viva/marking/markingPrompt.ts`, `server/src/viva/scoring.ts`, `client/src/lib/studentReportModel.ts`, `ARCHITECTURE.md#scoring-rules`

## Goal

Stop a student losing marks for something the interviewer never asked, and tell the teacher when the interviewer had a
problem.

## Scope

- New point status `not_asked`, set only by the server. The model cannot return it.
- A point is `not_asked` when the student gave no evidence for it, no question targeted it, and the topic ended because of
  `time` or a `fault`. If the student was stuck or stopped adding anything, the point stays `not_shown`.
- `not_asked` points are left out of the topic verdict. A topic with nothing left to judge is treated like a topic never
  asked, except that after a fault it is excluded from the score instead of counting 0.
- Interviews stored without the new details are marked exactly as today.
- The marking prompt credits only ideas the student introduced. An idea that appears first in the examiner's question does
  not count as reasoning when the student only agrees with it. Raise the prompt version.
- New review reason `interviewer_fault` when two replies failed in a row on a topic, with a plain label in the report:
  "The examiner had a technical problem, so some follow-up questions were not asked."
- This spec may edit the files in **Reuses** except `ARCHITECTURE.md`, and their unit tests in both packages.

## Explicit non-scope

- Storing why a topic ended and which point a question targeted → spec 96.
- Re-marking past interviews → spec 83 (decided: existing marks stay; the teacher can give a retake).

## Reuse first

- The score is still computed only in `scoring.ts`, and quotes are still checked by `quotes.ts`.

## Steps

1. Write tests for the linked interview's case: a topic ended by a fault with one point never asked.
2. Add the status after the model result is validated.
3. Update scoring, the prompt, the review reason and its label.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaUnaskedPoints.test.ts` passes for time, fault, stuck and old-interview cases, with the expected scores. [unit]
- [x] `cd client && npm test` passes: the new review reason shows its label and unknown reasons still behave as before. [unit]
- [x] `cd client && npx tsc -b && npm run lint && npm run build` pass with 0 errors. [static]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Points that time or a fault left unasked become `not_asked` and no longer cost marks. A core topic that was opened but produced nothing to judge still counts 0, as the Scope says.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.

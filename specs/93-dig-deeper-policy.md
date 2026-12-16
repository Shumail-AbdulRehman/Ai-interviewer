# Spec 93 — Dig-deeper policy and interview length

**Status:** Done
**Depends on:** 90
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/tests/vivaDigDeeper.test.ts`, `specs/inventory/93-dig-deeper-policy.md`
**Reuses:** `server/src/viva/live/policy.ts`, `server/src/viva/live/interviewBudget.ts`, `server/src/viva/live/coverage.ts`, `server/tests/vivaPolicy.test.ts`, `server/tests/vivaInterviewBudget.test.ts`

## Goal

Keep asking about a topic until the student's understanding is clear, then return to weak spots, within 12 minutes.

## Scope

- Interview state carries the coverage record. Every turn decision names the target point and, when a topic ends, why.
- A topic continues until coverage says `covered`, `plateau` or `stuck`, or it reaches 6 questions (opener plus 5). A
  first "I don't know" gives the easier question, then the next open point. One wrong answer no longer ends a topic.
- After the last topic, return to weak topics while time remains: at most 2 questions each, weakest first, worded as a
  return ("Earlier you said…"). Then ask `extra` topics.
- The interview closes when nothing is left to ask or the planned time is used, not at the first clear outcome.
- **No judge result** means "ask the target point again in another way", never "next topic". Two failures in a row on one
  topic end it with reason `fault`.
- Length: 165 s per core topic and 60 s per extra topic, kept between 5 and 11 minutes; 1 minute to finish the open topic;
  hard stop at 720 s. Each unfinished core topic keeps a fair share of the time left, so one topic cannot use it all.
- Resuming an interview saved under the old limits must work, including one already past a new limit.
- This spec may edit the four existing policy and budget files in **Reuses**, plus the length expectations in
  `server/tests/vivaStudentInterviews.test.ts` and `server/tests/vivaSession.test.ts`.

## Explicit non-scope

- Playing the prepared follow-up when the judge fails → spec 96.
- Length wording on the student and teacher screens → spec 97.

## Reuse first

- Extend `decideTurn`, `allowedMoves` and `nextStep`; do not create a second policy. Remove `fallbackMove` if nothing uses
  it afterwards.

## Steps

1. Write whole-interview tests for a strong, average and weak student on a 3-topic guide.
2. Connect coverage to the topic rules.
3. Change the length rules and the saved finish time that uses the same constant.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaDigDeeper.test.ts` passes: the average student gets at least 3 questions on a half-understood topic and one return visit; the strong student finishes early; the weak student is not asked the same point more than twice. [unit]
- [x] A test proves that one judge failure never changes topic and two in a row end it as `fault`. [unit]
- [x] Budget tests pass: 3 core topics plan 495 s, every guide stays within 300 to 660 s, and the hard stop is 720 s. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Follow-ups continue until the points are clear, then weak topics are revisited. Changed in spec 98: a visit ends when no new question is left, instead of repeating an old one. A repeated question remains only after a technical failure in a first visit.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.

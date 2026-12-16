# Spec 03 — Viva contracts, scoring and quote checks

**Status:** Done
**Depends on:** Spec 00
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/contracts/topicGuide.ts`, `server/src/viva/contracts/liveTurn.ts`, `server/src/viva/contracts/marking.ts`, `server/src/viva/contracts/dto.ts`, `server/src/viva/scoring.ts`, `server/src/viva/quotes.ts`, `server/src/viva/queues.ts`, `server/tests/vivaFixtures.ts`, `server/tests/vivaContracts.test.ts`, `server/tests/vivaScoring.test.ts`, `server/tests/vivaQuotes.test.ts`, `specs/inventory/03-viva-contracts-and-scoring.md`
**Reuses:** `ARCHITECTURE.md#topic-guide`, `ARCHITECTURE.md#scoring-rules`, `ARCHITECTURE.md#http-api-contract`, `ARCHITECTURE.md#background-jobs`

## Goal

One shared, pure module set that every viva spec builds on: the Zod schemas for the topic guide, the live judge
output, the marking result and the HTTP DTOs; the deterministic verdict + score calculator; and the quote verifier.

## Scope

- `topicGuide.ts`: schema exactly as `ARCHITECTURE.md#topic-guide`, with the limits (3–7 topics, ≤ 5
  core, 2–4 points, unique ids across topics/points/beliefs) enforced by refinements; inferred types exported.
- `liveTurn.ts`: verdict enum (`understood_with_reason`, `stated_only`, `partly`, `wrong`, `no_answer`, `off_topic`),
  move enum (`apply`, `ask_why`, `target_gap`, `test_claim`, `step_down`, `redirect`, `next_topic`, `close`), header
  schema `{verdict, move, gap}` (gap ≤ 120 chars), question text limit (≤ 240 chars). Also the human labels used in
  reports for each move ("Asked why", "Tested the claim", "Dug deeper", "Applied it", "Simpler question", "Brought back").
- `marking.ts`: marking result `schemaVersion: 4`: summary sentence; per asked topic: point statuses
  (`shown_with_reasoning`, `stated_only`, `not_shown`, `contradicted`, `correctedLater` flag, evidence quotes as
  {answerSequence, text}); wrong statements {answerSequence, quote, matchesPointId or matchesWrongBeliefId, why,
  correctIdea, exposedByQuestionSequence}; finding sentence; confidence `high|medium|low`.
- `dto.ts`: Zod schemas for every DTO named in `ARCHITECTURE.md#http-api-contract` (request bodies and responses).
- `scoring.ts`: `topicVerdict(points)` and `scoreAttempt({guide, markedTopics, askedTopicIds, endedBy})` returning
  per-topic verdict, score (rounded to 0.5) and `scoreStatus`, exactly per `ARCHITECTURE.md#scoring-rules`.
- `quotes.ts`: `verifyQuote(transcript, answerSequence, quote)` → found with character offsets or not found. Matching
  ignores case, punctuation, repeated spaces and Unicode normalisation differences, never paraphrase; works for Urdu
  script and Roman Urdu. Also `highlightSpans(answerText, quotes)` for the report.
- `queues.ts`: queue names and payload schemas from `ARCHITECTURE.md#background-jobs`, plus the outbox event type
  constant `VIVA_MARK_EVENT` used by specs 18 and 21.
- `tests/vivaFixtures.ts`: builders for a valid 5-topic guide (the hash-tables example in `design/v3/plan.html`), a
  transcript, and a marking result, reused by later specs.

## Explicit non-scope

- Calling any model → specs 08, 11, 12. Persisting anything → specs 12, 15–18.
- Client DTO types → spec 07 (mirrors `dto.ts` field-for-field from `ARCHITECTURE.md`).

## Reuse first

- Zod is already a server dependency; use `z.strictObject` and `z.toJSONSchema` as the existing
  `assignmentBlueprintPolicy.service.ts` does so schemas double as OpenAI structured-output schemas.
- Contracts import only `zod` (invariant).

## Steps

1. Write the contracts with their refinements; export inferred types.
2. Write `scoring.ts` and `quotes.ts` as pure functions.
3. Write the fixtures, then the three test files.

## Done when

- [x] `node --import tsx --test tests/vivaContracts.test.ts` passes: the fixture guide parses; a guide with 6 core
      topics, a duplicate point id, or a topic with 1 point is rejected; a live header with an unknown move is rejected. [unit]
- [x] `node --import tsx --test tests/vivaScoring.test.ts` passes: all-understood = 10.0; 2 understood core + 1 partly core
      + 1 not-understood core + 1 not-understood asked extra = 10 × 5 ÷ 9 → 5.5; an unasked
      core topic counts 0 but is excluded with `INCOMPLETE` after `TECHNICAL_FAILURE`; unasked extra topics never count;
      a contradicted point with `correctedLater` does not force "not understood"; rounding to 0.5. [unit]
- [x] `node --import tsx --test tests/vivaQuotes.test.ts` passes: exact, case/punctuation-different and Urdu-script
      quotes are found with correct offsets; a paraphrase and a quote from another answer are not found. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/03-viva-contracts-and-scoring.md` lists every exported schema, type and function. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added the topic guide, live turn, version 4 marking and HTTP contracts in
  `server/src/viva/contracts/`, along with queue contracts, scoring, quote verification and highlighting. Added the
  hash-table guide, transcript and marking fixture and documented all 81 exports in the inventory.
  - Scoring follows the architecture's server-derived verdicts. A corrected contradiction counts as a stated point
    and still requires reasoning on at least one point for an understood verdict. An attempt with zero eligible
    weight returns a null score with `INCOMPLETE`. An unasked topic remains `not_asked` in the verdict list,
    including when its core weight counts toward the score.
  - The HTTP table leaves some nested shapes open. The class header uses `AssignmentSummary`, the student card
    identifies its assignment by ID, title and course, and the report includes attempt timing and marking status plus
    numbered transcript rows. Pending marking fields may be null. The teacher topic projection declares its shape
    locally to preserve the contracts' Zod-only import rule. Wrong-statement references use two required nullable
    fields, with exactly one populated, so the marking result converts to strict JSON Schema.
  - Quote matching uses canonical Unicode normalization and complete tokens. Repeated matches resolve to the first
    occurrence, with half-open UTF-16 offsets into the original answer.
  - Targeted unit runs passed (15 contract, 9 scoring and 8 quote tests). The whole server unit suite passed
    (124 tests, 0 failures, 0 skipped). Server typecheck and build passed. The server has no lint script.
  - There were no tagged checks to defer. GitHub issue and PR steps were skipped because the repository has no remote.

# Spec 10 — Interview policy (pure)

**Status:** Done
**Depends on:** Spec 03
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/viva/live/policy.ts`, `server/tests/vivaPolicy.test.ts`, `specs/inventory/10-interview-policy.md`
**Reuses:** `server/src/viva/contracts/liveTurn.ts`, `server/src/viva/contracts/topicGuide.ts`, `server/tests/vivaFixtures.ts`, `docs/planning/pipeline-design.md`

## Goal

All the rules that decide the shape of an interview, as pure functions: which topic is active, how many questions it
may still get, when to move on, when to close (5 to 10 minutes), what the live judge is allowed to choose, and the
deterministic fallback when the judge fails.

## Scope

- Session state type (pure data): topic order, per-topic {questionsAsked, verdicts[], clear: boolean, moves[]},
  elapsed seconds, closing flag.
- `initialState(guide)`: order = core topics in guide order, then extra topics.
- `allowedMoves(state, topicId, elapsedSec)` → the moves the judge may pick now (e.g. no probes when the topic already
  has 4 questions; `close` only when the close rule allows; `next_topic` always unless it is the last topic).
- `applyTurn(state, {topicId, verdict, move})` → new state: increments counts, records verdict, marks a topic **clear**
  when: two `understood_with_reason` verdicts, or one after an `apply` move; or `wrong`/`no_answer` after at least one
  probe on that topic; or 4 questions asked.
- `nextStep(state, elapsedSec)` → `{kind: "follow_up", topicId}` | `{kind: "open_topic", topicId}` | `{kind: "close"}`:
  - Hard close at ≥ 600 s; soft close after the current answer at ≥ 570 s.
  - After 300 s, close as soon as every core topic is clear.
  - Time sharing: budget per remaining core topic = remaining seconds ÷ remaining unclear core topics; a topic past its
    budget with ≥ 2 questions moves on. Extra topics are opened only if elapsed ≤ 420 s and all core topics are clear.
- `fallbackMove(state, topicId)` when the judge times out or returns invalid output: if the topic has < 3 questions →
  generic probe (prepared phrase `generic_probe_why`); else next topic opener; if none left → close.
- `sanitizeJudgeMove(state, header)` → replaces a move outside `allowedMoves` with the closest allowed one (documented
  mapping) and reports that it did.

## Explicit non-scope

- Calling the model or building the prompt → spec 11. Time keeping, sockets, persistence → spec 22.

## Reuse first

- Use the enums and types from `contracts/liveTurn.ts`; do not redeclare verdict or move names. The old
  `services/adaptive/interviewPolicy.service.ts` is not reused (deleted by spec 23).

## Steps

1. Write the state type and functions with no I/O and no `Date`.
2. Write table-driven tests covering every row of the pipeline-design Stage 3 table and the time rules.

## Done when

- [x] `node --import tsx --test tests/vivaPolicy.test.ts` passes: core topics come before extras; a 5th question on a
      topic is never allowed; a strong student (2× understood_with_reason per core topic) closes right after 300 s, not
      before; at 570 s the next step is close; at 600 s close is forced mid-topic; a topic over budget with 2 questions
      moves on; `fallbackMove` gives the generic probe then the next opener then close; an illegal judge move is
      sanitised and reported. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] `specs/inventory/10-interview-policy.md` lists the exports. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Implemented the pure policy in `server/src/viva/live/policy.ts` using the existing guide and live-turn
  contracts. The policy orders topics, records answers and clarity, limits questions and Stage 3 moves, shares time
  across cores, and selects eligible openers, prepared fallback probes, or closing. Exported the time cutoffs for
  spec 22, which owns applying the hard cutoff during an answer.
  - `applyTurn` counts the question whose answer just finished. `allowedMoves` reserves that question before the
    judge picks its outgoing move. The budget divides the time up to 600 seconds at topic entry among the current
    and later unclear cores. Topic entry is measured from the previous answer's recorded time, or session start
    for the first topic. Earlier unresolved topics still count against the all-cores-clear rule.
  - `next_topic` requires an eligible opener. The 300-second all-clear close takes precedence over the 420-second
    extra-opener limit. If no legal question remains, `nextStep` adds a `wait` result until the applicable close
    deadline to preserve both the duration and the question cap. A fallback close is a proposed move subject to
    the same deadline. Sanitization reports a null header if every move is barred.
  - An answer can carry a null verdict on judge failure, so a fallback counts toward the question cap without
    creating a verdict. Turn recording accepts elapsed seconds, and sanitization accepts the current topic and time
    for in-flight answers. The replacement order prefers an eligible transition or verdict-matched probe, then
    advancing, then the generic why probe, then the first available move.
  - The focused policy file passed 25 tests, including every Stage 3 row. All 185 server unit tests passed with zero
    failures and zero skips. Server typecheck and build passed. The server has no lint script.
  - No tagged checks to defer. GitHub issue and PR steps were skipped because the repository has no remote.

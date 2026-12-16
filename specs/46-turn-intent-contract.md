# Spec 46 — Student turn intent contract

**Status:** Done
**Depends on:** 45
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/live/turnIntent.ts`, `server/tests/vivaTurnIntent.test.ts`, `specs/ARCHITECTURE.md#live-turn-intents`, `specs/inventory/46-turn-intent-contract.md`
**Reuses:** `server/src/viva/contracts/liveTurn.ts`, `ARCHITECTURE.md#live-socket-protocol`, `server/tests/vivaContracts.test.ts`

## Goal

Give the live interview a shared vocabulary for what the student's turn *is*, and a fast matcher for the obvious
cases, so policy, judge, session and client agree.

## Scope

- Add the eight intents from spec 45 §1 to the live turn contract, plus the judge header field `intent`
  (optional; absent means `answer`). Keep existing verdicts and moves; add moves `rephrase`, `easier`,
  `repeat`, `reassure_next` if the policy needs them (document each).
- Add client→server socket messages `control.repeat` and `control.need_time` (buttons in spec 55) and the
  server→client field naming the active intent/action for captions. Document in a new
  `ARCHITECTURE.md#live-turn-intents` section and cross-link from the socket protocol section.
- Write `turnIntent.ts`: a pure matcher over a committed transcript (Roman Urdu, Urdu script, English, mixed)
  returning an intent with high precision or `null`. Cover at least: “pata nahi / nahi pata / I don't know /
  maloom nahi / معلوم نہیں”, “skip / next / agla sawal”, “dobara / repeat / phir se / again”, “samajh nahi aaya /
  matlab? / what do you mean”, “ek minute / soch raha hoon / let me think”, “aap batayein / answer kya hai /
  sahi hai?”, empty or filler-only text → `unclear`. Long answers that merely contain these words return `null`.
- This spec may edit these existing files and their unit tests: `server/src/viva/contracts/liveTurn.ts`.

## Explicit non-scope

- Acting on intents → specs 50 and 53. Judge prompt wording → spec 51. Buttons → spec 55.

## Steps

1. Extend the contract and its zod schemas; keep old headers valid.
2. Write the matcher with a table of phrases and a length/position guard.
3. Document intents, actions and the two control messages in ARCHITECTURE.

## Done when

- [x] Matcher tests: ≥ 40 phrases across the three scripts map to the right intent; ≥ 15 genuine answers that
      contain trigger words return `null`. [unit]
- [x] Header parsing accepts `intent`, defaults to `answer`, rejects unknown intents. [unit]
- [x] Server typecheck, `npm test` and build pass. [static]

## Log

- **2026-12-12** — Added the eight-intent contract, the legacy header default, a conservative multilingual matcher,
  and the control and caption action contract. Wired the documentation into the existing socket protocol. The matcher
  compares complete short utterances after trimming edge fillers. Ambiguous bare forms such as “matlab” and “sahi hai”
  require question punctuation to classify as requests.
  - Kept the existing move enum because the current policy derives its allowed probes from that enum. The four proposed
    actions are named in the caption contract alongside the other spec 45 actions. Specs 50 and 53 own their execution.
  - Updated parsed-header assertions in `vivaJudgeStream.test.ts` to expect the default while retaining legacy input
    frames. The contract continues to accept those frames and the existing TypeScript header type permits omission.
  - The matcher, contract and judge-stream test files passed all 123 focused tests. Coverage includes 64 positive
    matcher cases (58 phrases and six unclear inputs), 22 genuine answers with trigger words, and two edge-case tests.
    All 410 server unit tests, server typecheck, and server build passed. Only the server package was touched.
  - No tagged checks to defer. GitHub issue and PR steps were skipped because the repository has no remote.


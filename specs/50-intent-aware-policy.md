# Spec 50 — Intent-aware interview policy

**Status:** Done
**Depends on:** 46
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `specs/inventory/50-intent-aware-policy.md`
**Reuses:** `server/src/viva/contracts/liveTurn.ts`, `server/src/viva/live/turnIntent.ts`, `ARCHITECTURE.md#live-turn-intents`, `server/src/viva/live/policy.ts`, `server/tests/vivaPolicy.test.ts`

## Goal

Decide the examiner's next action from the student's intent as well as the verdict, following spec 45 §2, as a
pure, fully tested function.

## Scope

- Inputs add `intent`, per-topic counters (`dontKnowCount`, `clarifyCount`, `unclearStreak`, `repeatCount`) and
  whether an English variant is needed. Output names the action: `judge_answer` path (existing moves),
  `easier` (prepared easier question), `reassure_next` (transition + next topic), `repeat`, `rephrase`,
  `grant_time`, `decline_and_reask`, `process_reply`, `ask_again`.
- Rules exactly as spec 45 §2. Non-answer intents do not consume the per-topic question cap; repeated repeats
  (> 2 per question) or unclear streaks (≥ 2) fall back to moving on. Never pick `step_down`/`target_gap` for a
  `dont_know` turn. Keep existing time limits; add a `one_minute_notice` flag once when ≤ 60 s remain.
- Language: choose output language from the last `answer` or intent turn's detected language.
- This spec may edit these existing files and their unit tests: `server/src/viva/live/policy.ts`, `server/tests/vivaPolicy.test.ts`.

## Explicit non-scope

- Wiring actions to audio → spec 53. Generating rephrasings → spec 51.

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Table-driven tests for every intent × first/second occurrence, cap interaction, time notice, language. [unit]
- [x] Regression: a `dont_know` turn can never yield a generated probe or the removed generic fallback. [unit]
- [x] Server typecheck, `npm test` and build pass. [static]

## Log

- **2026-12-12** — Added `decideTurn` to the pure policy. It uses explicit intents, the existing transcript matcher,
  or the judge header. It tracks repeat, rephrase, and think-time limits per question, admissions of uncertainty per
  topic, and consecutive unclear turns. Only answers consume the cap and record verdicts. Moving on with reassurance
  records a resolved `notShown` outcome for the live policy and preserves earlier answer evidence.
  - The caller supplies the process-question classification and detected language. English selects the English variant.
    Urdu and mixed speech select Urdu, and an undetected language keeps the last selection, initially Urdu. A repeated
    think-time request can still receive an acknowledgement, with a single 30-second extension per question.
  - The notice fires on the first eligible turn with at most 60 seconds to the hard limit. Existing topic budgets and
    close deadlines take precedence over asking an easier question. If the topic budget is exhausted, the policy
    advances with reassurance. The 300-, 570-, and 600-second thresholds remain in effect through spec 57.
  - `decideTurn` advances to prepared content or the existing wait/close path when the judge is unavailable. The
    current session still calls the pre-intent `fallbackMove`, including its generic clip for answer failures.
    Spec 53 owns session and audio wiring, so the compatibility helper and its existing regression test remain.
  - Ran `node --import tsx --test tests/vivaPolicy.test.ts` with 44 passes and `npm test` with 444 passes, both with
    zero failures and zero skips. `npm run typecheck` and `npm run build` passed. Only the server package was touched.
  - No tagged checks to defer. The repository has no remote, so GitHub issue and PR steps were skipped.


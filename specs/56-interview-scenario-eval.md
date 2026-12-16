# Spec 56 — Scripted interview scenario evaluation

**Status:** Done
**Depends on:** 50, 51
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/scripts/interviewScenarios.ts`, `server/tests/fixtures/interviewScenarios.json`, `server/tests/interviewScenarios.test.ts`, `docs/research/interview-scenario-eval.md`, `specs/inventory/56-interview-scenario-eval.md`
**Reuses:** `server/src/viva/live/policy.ts`, `server/src/viva/live/judgePrompt.ts`, `server/src/viva/live/judgeStream.ts`, `server/src/viva/live/turnIntent.ts`, `docs/research/live-interview-research.md`

## Goal

Prove with real model calls that the examiner behaves like a good human examiner in every scenario, before a
student hears it.

## Scope

- Fixture: one sample topic guide and ≥ 20 scripted student turns sequences covering every intent in Roman Urdu,
  Urdu script, English and mixed: I don't know (once, twice), skip, repeat, clarify, think time, asks for the
  answer, asks how long is left, unclear/garbled, very short correct answer, partial, wrong, rambling off-topic,
  nervous filler-heavy answer.
- Script runs the matcher → policy → real judge for each turn (cap calls by flag, default 80) and checks: action
  matches spec 45 §2; generated lines are self-contained, ≤ 25 words, neutral (spec 41 validator), in the
  student's language; no generic fallback used. Writes a Markdown report with every exchange verbatim and a
  pass/fail table.
- The unit test runs the same checks with a fake judge so CI stays offline.

- **English examiner default (user, 2026-12-12):** the examiner speaks **English** by default; students may answer in
  Urdu, English or both and are judged equally. Config `VIVA_EXAMINER_LANGUAGE` = `english` (default) | `urdu_mix`
  (the spec 45 §5 mirroring behaviour). In `english` mode every examiner line (phrases, openers, easier questions,
  generated follow-ups, transitions, closing) is plain, simple English; Urdu wording is used only in `urdu_mix`.
  Run every scenario in `english` mode (default) and a smaller subset in `urdu_mix`; check examiner lines are
  English in `english` mode even when the student answers in Urdu.

## Explicit non-scope

- Audio quality → spec 48. UI → spec 55.

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Offline test with fake judge passes for all fixture scenarios. [unit]
- [x] Server typecheck, `npm test` and build pass. [static]
- [ ] Real-model run: ≥ 90 % of checks pass and every failure is listed with its transcript. [requires: OpenAI API key]

## Log

- **2026-12-12** — Added the scenario CLI, a three-topic guide, 40 English-mode scenarios and 12 reruns in
  `urdu_mix`. All eight intents have examples in English, Roman Urdu, Urdu script, and mixed speech. The runner
  captures the words queued by the production session and writes one Markdown table with the full exchanges and
  failure reasons. It defaults to 80 judge calls and counts an exchange as a pass only when all applicable checks
  pass. An incomplete run exits with failure.
  - The spec's judge step follows the production order from specs 45 and 53. Matched requests go directly to
    policy and unresolved turns use the existing streamed judge before policy makes its final decision. This
    preserves the zero-call path. Local speech and transcript adapters keep the evaluation at the committed text
    boundary. Roman Urdu is the examiner script for the mirrored subset, including cases with Urdu-script student
    input. The generated wording checks are lexical. Rejected provider text is represented by the production
    stream error code, with the actual exchange preserved in the report.
  - All 5 focused tests and all 482 server unit tests passed with zero failures or skips. The focused run
    exercised 62 exchanges and 20 fake judge requests. Server typecheck, strict typecheck of the script and test,
    and server build passed. A CLI smoke run with a zero call cap made 0 provider calls, reported 40 passes and
    22 skips, and exited with status 1. The checked-in report retains the live-run deferral.
  - Deferred: needs OpenAI API key. Skipped the GitHub issue and PR steps because the repository has no remote.


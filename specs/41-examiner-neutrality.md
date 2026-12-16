# Spec 41 — Enforce neutral examiner speech

**Status:** Done
**Depends on:** 08, 22
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `specs/inventory/41-examiner-neutrality.md`
**Reuses:** `server/src/viva/live/judgePrompt.ts`, `server/src/viva/live/judgeStream.ts`, `server/src/viva/live/session.ts`, `server/src/viva/guide/generateTopicGuide.ts`, `server/tests/vivaJudgeStream.test.ts`, `server/tests/vivaTopicGuide.test.ts`, `server/tests/vivaSession.test.ts`

## Goal

Keep verdicts and explanations out of examiner speech. Current validation covers streamed text shape and length.
Neutrality for generated questions depends on the prompt.

## Scope

- Add a deterministic check at the generated opener and streamed follow-up boundaries for feedback and teaching.
  Apply it before affected text reaches the UI or speech. Use the existing validation, repair and fallback paths.
- This spec may edit the referenced guide and live modules and their tests. Preserve legitimate references to a
  student's claim in both English and Urdu and preserve neutral question streaming where safe.

## Explicit non-scope

- Keep the existing call budget from spec 11. Grading stays with spec 12 and audio providers with spec 06.

## Steps

1. Define supported neutral question forms and exercise obvious feedback and explanations using fake outputs.
2. Validate model openers before preparing audio and guard streamed prefixes before emitting them to either consumer.
3. Verify the existing prepared fallback and document any limits of the check.

## Done when

- [x] Tests show that grading and teaching text cannot reach the student through the covered generated opener
      or live-question paths, including when a prohibited prefix spans multiple deltas. [unit]
- [x] The full server unit suite, typecheck and build pass. [static]

## Log

- **2026-12-11** — Added a shared wording check for generated openers and live follow-ups. A rejected opener uses
  the guide generator's one repair request. A rejected live question raises `BAD_QUESTION` and uses the session's
  existing prepared fallback policy. The live judge still uses the same request budget.
  - The check accepts a single question, with an optional comma-delimited hypothetical or attributed student claim
    in English, Roman Urdu, or Urdu script. Short probes such as `Kyun` can finish without punctuation. On the live
    path, a checked setup clause can stream early. Other text is held until the question mark or provider completion,
    so UI deltas arrive at checked boundaries. The supported forms and phrase rules cover common feedback and
    explanations. Implicit hints and unfamiliar wording can evade them, and some neutrally worded forms can fall back.
  - Older stored openers and unanswered questions are checked again when played. If one is rejected, the prepared
    generic probe stands in for both display and audio while preserving topic and question position. Resume uses the
    same stored sequence and does not rewrite historical transcript rows. No data migration was needed.
  - Passed **45 focused tests** (17 judge stream, 8 topic guide, 20 session) and all **307 server unit tests** with
    zero failures and zero skips. Server typecheck, standalone typecheck of the three test files with the ES2024
    library definitions, and server build passed. Only the server package was touched, and it has no lint script.
    Spec 41 has no live-provider acceptance item.
  - GitHub issue and PR steps were skipped because the repository has no remote.

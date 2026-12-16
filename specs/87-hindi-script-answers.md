# Spec 87 — Answers transcribed in Hindi script

**Status:** Done
**Depends on:** 83
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/live/hindiScript.ts`, `server/tests/vivaHindiScript.test.ts`, `specs/inventory/87-hindi-script-answers.md`
**Reuses:** `server/src/viva/live/turnIntent.ts`, `server/tests/vivaTurnIntent.test.ts`, `docs/research/conversational-interview-diagnosis.md`

## Goal

Make sure a student who speaks Urdu is understood and sees readable captions when the transcription comes back in Hindi
(Devanagari) script, which happened in 7 of 13 stored answers.

## Scope

- A pure function that turns Devanagari words into readable Roman Urdu and leaves Latin and Arabic text untouched, so
  mixed sentences keep their English technical terms.
- `matchTurnIntent` recognises "I don't know", skip, repeat, "I don't understand", "let me think" and "what is the answer"
  in Devanagari. Include the real phrases from the stored interviews, such as "मुझे नहीं पता" and "मुझे आपका सवाल समझ नहीं आया".
- Expose the list of filler and joining words that show a sentence is unfinished ("matlab", "aur", "kyunke", "because",
  "so", "umm") in all scripts. Spec 88 uses it.
- The stored answer keeps the exact original text, because quotes are checked word for word against it.
- This spec may edit `server/src/viva/live/turnIntent.ts` and its test.

## Explicit non-scope

- Showing the readable caption live → spec 95.
- Choosing the language setting sent to the provider → spec 84.

## Reuse first

- Extend the existing phrase table and normaliser in `turnIntent.ts`; keep its whole-utterance rule.

## Steps

1. Collect the Devanagari phrases from the diagnosis.
2. Write failing tests for matching and for mixed sentences.
3. Implement the conversion and extend the phrase table.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaHindiScript.test.ts` passes: the stored phrases convert to readable Roman Urdu and English terms are unchanged. [unit]
- [x] `cd server && node --import tsx --test tests/vivaTurnIntent.test.ts` passes: each request is matched in Devanagari, and a real answer containing one of those phrases is still an answer. [unit]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Devanagari answers are shown in Roman Urdu and requests are matched in every script. Also detects "agar" and "jab" sentences whose second half is missing, which spec 88 uses.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.

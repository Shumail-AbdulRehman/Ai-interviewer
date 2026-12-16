# Spec 52 — Spoken phrase set and voice output

**Status:** Done
**Depends on:** 46, 47
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `specs/inventory/52-spoken-phrases-and-voice-output.md`
**Reuses:** `server/src/viva/audio/preparedAudio.ts`, `server/src/viva/audio/ttsProvider.ts`, `docs/research/live-interview-diagnosis.md`, `server/src/viva/audio/phrases.ts`, `server/src/viva/audio/voiceOutput.ts`, `server/tests/vivaVoiceOutput.test.ts`

## Goal

Replace the small fixed phrase set with a natural, varied, gender-aware set in Urdu and English, and stop voice
output from ever substituting a question the student cannot make sense of.

## Scope

- Phrase families, each with 3–5 variants per language, honouring `VIVA_EXAMINER_GENDER` and
  `VIVA_SPEECH_SCRIPT`: greeting with first name and a one-line format explanation; reassurance after
  “I don't know” (“Koi baat nahi, ek aasaan sawal se try karte hain.”); topic transition; repeat preface;
  think-time grant; polite decline (“Yeh main abhi nahi bata sakta/sakti, aap apne alfaaz mein koshish
  karein.”); process replies (time left, English allowed); ask-again for unclear audio; one-minute notice;
  closing with name and thanks. Name-bearing lines are synthesised per session at start (cached), not per turn.
- Variant choice avoids repeating the last two used in the session.
- Delete the generic “Aap bata sakte hain ke aisa kyun hota hai?” fallback. On TTS failure before audio, fall back
  to the current question's existing audio (or its easier-question clip), never to a generic probe.
- Support playing a generated `ack` (spec 51) as the acknowledgement when it arrives in time, else a prepared
  acknowledgement variant.
- This spec may edit these existing files and their unit tests: `server/src/viva/audio/phrases.ts`, `server/src/viva/audio/voiceOutput.ts`, `server/tests/vivaVoiceOutput.test.ts`.

- **English examiner default (user, 2026-12-12):** the examiner speaks **English** by default; students may answer in
  Urdu, English or both and are judged equally. Config `VIVA_EXAMINER_LANGUAGE` = `english` (default) | `urdu_mix`
  (the spec 45 §5 mirroring behaviour). In `english` mode every examiner line (phrases, openers, easier questions,
  generated follow-ups, transitions, closing) is plain, simple English; Urdu wording is used only in `urdu_mix`.
  Every phrase family needs an English set; that set is the default.

## Explicit non-scope

- Which phrase to use when → spec 53 (session). Voice choice → spec 48.

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Tests: every family has variants in both languages and both genders; no-repeat rotation; name lines cached
      once per session. [unit]
- [x] Tests: TTS failure replays current question audio; the generic fallback string no longer exists. [unit]
- [x] Server typecheck, `npm test` and build pass. [static]

## Log

- **2026-12-12** — Added twelve phrase families with three variants per language and script, plus a fourth
  acknowledgement. The prepared-audio store consumes the expanded catalog directly. The voice output defaults to
  English, cycles through each family's variants, and can cache one named greeting and one named closing per enabled
  language at session startup. Unnamed prepared versions cover missing names or failed startup synthesis.
  - A question stream with fallback context first tries the latest complete streamed question or its supplied current
    question clip, then tries the supplied easier clip. It reports the source for caption and transcript alignment.
    The queue leaves an already-started question uninterrupted by fallback audio. Generated acknowledgements use a
    300 ms deadline for the whole clip, with a prepared variant on timeout, synthesis failure, or absent generated text.
  - The current session and its tests still use the argument-less stream API and the `generic_probe_why` key.
    Retained that compatibility key with an English playback status in place of the old probe. The original Urdu
    fallback wording is absent from server runtime code and remains a rejection fixture in the judge tests. Spec 53
    owns supplying current-question context, the student name and voice preferences, enabling language mirroring,
    and wiring generated acknowledgements and English topic questions into the live session.
  - Passed 19 focused voice-output tests, all 462 server unit tests, server typecheck, strict focused-test typecheck,
    and server build. No client files changed, and the server has no lint script. There are no tagged checks in this
    spec. Skipped GitHub issue and PR steps because the repository has no remote.
  - Deferred: needs the deployment database, ElevenLabs credentials, and Cloudinary access to refresh stored
    phrases for already-published assignments. The prepared store filters by the catalog's current text hashes.


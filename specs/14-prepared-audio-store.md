# Spec 14 — Prepared audio store

**Status:** Done
**Depends on:** Spec 02, Spec 06
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/src/viva/audio/phrases.ts`, `server/src/viva/audio/preparedAudio.ts`, `server/src/viva/audio/preparedAudio.default.ts`, `server/tests/vivaPreparedAudio.test.ts`, `specs/inventory/14-prepared-audio-store.md`
**Reuses:** `server/src/viva/audio/ttsProvider.ts`, `INVENTORY.md#private-storage`, `ARCHITECTURE.md#data-model`

## Goal

Every fixed phrase and every topic's opening question exists as stored audio before any interview starts, and the
live session can load all of an assignment's audio into memory in one call.

## Scope

- `phrases.ts`: the fixed phrase texts with keys (conversational Urdu/English, neutral tone, never implying right or
  wrong): `greeting` (with "{name}"-free wording), `ack_1`…`ack_4` ("Achha.", "Theek hai.", "Hmm, okay.", "Ji."),
  `take_your_time`, `generic_probe_why`, `generic_probe_more`, `repeat_question`, `closing`, `time_closing`. Exported
  as a constant map; the closing text tells the student the teacher will receive the results.
- `ensureGlobalPhrases(deps)()`: synthesises missing global phrases (`assignmentId` null) for the configured voice;
  idempotent by (`key`, `textHash`, `voiceId`).
- `prepareAssignmentAudio(deps)({assignmentId, guide})`: synthesises each topic's `openingQuestion` as
  `topic_opener:<topicId>`; idempotent; uploads MP3 with `uploadPrivateRawAsset` under a `viva-audio/` folder; saves
  `PreparedAudio` rows with bytes and duration. Concurrency limit 3; on a provider error retries that item twice.
- `loadAssignmentAudio(deps)({assignmentId}) → Map<key, Buffer>`: global phrases + assignment openers, fetched once
  from storage and cached in-process (LRU, ~50 assignments) for the live socket.

## Explicit non-scope

- Calling this from the prepare job → spec 19. Sending audio to the browser → spec 20.

## Reuse first

- `cloudinary.service.ts` upload/download helpers; `ttsProvider.synthesize` from spec 06. No direct SDK calls.

## Steps

1. Phrase map. 2. The three functions with injected `db`, `tts`, `storage`, `now`. 3. Tests with fakes.

## Done when

- [x] `node --import tsx --test tests/vivaPreparedAudio.test.ts` passes: a second `prepareAssignmentAudio` run makes
      zero TTS calls; a changed opening question text creates a new row; a provider failure is retried twice then
      reported; `loadAssignmentAudio` returns global + assignment keys and hits storage once for two calls. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [x] No phrase in `phrases.ts` contains words meaning "correct", "right", "wrong", "galat", "sahi". [static]
- [x] `specs/inventory/14-prepared-audio-store.md` lists the phrase keys and functions. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Added 11 neutral examiner phrases and the prepared audio store with private MP3 storage,
  SHA-256 text identity, a shared three-clip preparation limit, and two retries for a synthesis failure.
  The Prisma insert uses both existing uniqueness indexes. If another writer wins, the store deletes its surplus
  upload. When a database write outcome cannot be confirmed, an unreferenced upload can remain.
- Spec 06 returns a null HTTP duration, while spec 02 requires an integer. The store measures encoded duration
  from complete 44.1 kHz MPEG-1 Layer III frames and skips leading ID3 metadata. It uses the existing helper
  with the MP3 format and the complete raw asset ID to sign downloads. [Chromium MPEG parser](https://chromium.googlesource.com/chromium/src/%2B/6718b706ff100957d755554cec783840a8f1f05b/media/formats/mpeg/mpeg1_audio_stream_parser.cc) · [ID3v2.4 structure](https://github.com/id3/ID3v2.4/blob/master/id3v2.40-structure.txt) · [Cloudinary private download documentation](https://cloudinary.com/documentation/control_access_to_media)
- The loader selects opener revisions by the saved topic guide when it exists and uses the newest stored revision
  per key before a guide is saved. It shares cold downloads and keeps a process-local LRU of 50 assignments.
  The prepare job and live socket wiring remain in their owning specs. No other deviations.
- All **11 focused tests** and **236 server unit tests** passed with zero failures. Server typecheck, separate
  typecheck of the focused test file, build, and the phrase and inventory checks passed. The server has no lint
  script. GitHub issue and PR steps were skipped because the repository has no remote.
- This spec has no requirements-tagged checks. Live verification from the dependency specs remains deferred.
  Deferred: needs PostgreSQL test database and ElevenLabs API key and voice ID. A live storage round trip also
  needs Cloudinary credentials.

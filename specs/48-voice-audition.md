# Spec 48 — Voice audition for the examiner

**Status:** Done
**Depends on:** 47
**Model:** Light — `claude-haiku-4-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/scripts/voiceAudition.ts`, `server/tests/voiceAudition.test.ts`, `docs/research/voice-audition/`, `specs/inventory/48-voice-audition.md`
**Reuses:** `server/src/viva/audio/ttsProvider.ts`, `server/src/viva/audio/ttsProvider.default.ts`, `docs/research/live-interview-research.md`

## Goal

Let the user pick the examiner voice and Urdu script by ear, from real clips of the real interview lines.

## Scope

- Script `voiceAudition.ts` takes a list of voice ids (CLI args or a JSON file) and, for each voice × model
  (`eleven_v4_turbo` or the spec 47 fallback, plus the current `eleven_flash_v2_5` as a baseline) × script
  (Roman Urdu, Urdu script), synthesises the same five lines through the project's TTS module: the greeting with a
  name, a reassurance after “I don't know”, an easier question, a mixed Urdu–English technical question, and the
  closing. Cap total API calls (flag, default 60). Never print the API key.
- Candidate voices: the API key lacks `voices_read`, so the script must not depend on listing. Accept ids the user
  adds to their ElevenLabs “My Voices” from the Voice Library (search “Urdu”, “Pakistani”); if the key later gets
  `voices_read`, optionally list voices whose labels mention Urdu/Pakistani/Hindi.
- Output `docs/research/voice-audition/index.html`: a static page with one row per voice, `<audio>` players per
  line, model and script labels, and file sizes. Plus `README.md` stating how to rerun.
- After the user picks, record the voice id, gender and script in the Log and in `server/.env.example` comments
  (never in `.env`).

- **User decision (2026-12-12):** the user chose ElevenLabs voice **Hassan – Friendly Urdu Male**
  (`2pg8v7TIQjDTP7apefCe`), examiner gender `male`; already set in the local `server/.env` by the orchestrator.
  The audition must still render Hassan on the new model vs the Flash v2.5 baseline, in Roman Urdu vs Urdu script,
  so the user can pick the script by ear. Other voices are optional extras.

## Explicit non-scope

- Changing defaults in code → spec 47. Wording of lines → spec 52.

## Steps

1. Read the cited diagnosis and spec 45 decisions; confirm current behaviour in the reused files.
2. Write failing unit tests for the scope bullets, then implement until they pass.
3. Run the whole unit suite, typecheck and build; record results and deferrals in the Log.

## Done when

- [x] Unit tests with a fake TTS provider: grid size, call cap, file naming, page generation, no key in output. [unit]
- [x] Server typecheck, `npm test` and build pass. [static]
- [ ] Audition page generated with at least three Urdu-capable voices. [requires: ElevenLabs API key, voice ids added by the user]
- [ ] User's chosen voice, gender and script recorded in the Log. [requires: user listening decision]

## Log

- **2026-12-12** — Added a local audition CLI and static comparison page. It accepts positional IDs or a JSON
  array from My Voices, compares the spec 47 fallback `eleven_v3_conversational` with `eleven_flash_v2_5`, and
  reuses the production provider and configured language and voice settings. The optional voice listing was left
  out because manually copied IDs work with the current key permissions. The named greeting, reassurance, easier
  question, mixed technical question, and closing are audition samples derived from the spec 45 scenarios. Spec 52
  owns production wording. Reviewed the [model reference](https://elevenlabs.io/docs/overview/models),
  [Dialogue HTTP reference](https://elevenlabs.io/docs/api-reference/text-to-dialogue/convert), and
  [TTS HTTP reference](https://elevenlabs.io/docs/api-reference/text-to-speech/convert) on 2026-12-12.
- The CLI rejects an over-budget grid before any synthesis. It writes a fresh clip directory on each run and
  publishes the page after writing the clips. It marks failed requests as unavailable, keeps playable clips,
  and excludes provider error details from its output. The checked-in page shows the empty state pending a live run.
- All 6 focused tests and all 420 server unit tests passed. Server typecheck and build passed, as did a separate
  strict typecheck of the script and test, which are outside the server tsconfig. Verified the CLI help command.
  The repository has no GitHub remote.
- Deferred: needs ElevenLabs API key and at least three Urdu-capable voice IDs added by the user to generate the
  listening page with real clips.
- Deferred: needs user listening decision to record the chosen voice ID, examiner gender, and script here and
  in the `server/.env.example` comments.


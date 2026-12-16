# Spec 84 — Live speech and judge probe

**Status:** Blocked
**Depends on:** 83
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/scripts/liveProbe.ts`, `server/tests/vivaLiveProbe.test.ts`, `docs/research/live-probe-results.md`, `specs/inventory/84-live-speech-and-judge-probe.md`
**Reuses:** `server/scripts/latencySpike.ts`, `server/scripts/latency-samples/README.md`, `docs/research/conversational-interview-research.md`

## Goal

Measure with real recordings how transcription and the judge behave, before any threshold is fixed in code.

## Scope

A script run by hand with the keys already in `server/.env`.

- Input: a folder of up to 12 WAV recordings (16 kHz mono) and a small JSON file naming, for each, the language
  (Urdu, English or mixed), whether the answer is finished or stops mid-thought, and where any long pause is.
- Transcription, for each recording: stream at real speed over **one** connection in `manual` commit mode, followed by
  4 s of silence, then again with quiet and loud room noise mixed in. Record every partial with its time and turn
  probability, whether partials continue during silence, the output script (Latin, Arabic or Devanagari), and whether
  the connection survives 20 s of idle time with and without small silent chunks.
- Compare language settings: Urdu with English secondary (today), English with Urdu secondary, and automatic.
- Judge: send 6 fixed half-right or wrong answers to up to 4 models named on the command line. Record time to first
  token and to the first complete sentence, plus the text, so a person can judge the follow-up quality.
- Hard limits: `--max-judge-calls` (default 24) and `--max-audio-minutes` (default 20). Stop cleanly at either.
- Write `docs/research/live-probe-results.md`: tables with median and 95th percentile, and recommended values for the
  four waits in spec 83 §1, the language setting and `VIVA_LIVE_MODEL`.

## Explicit non-scope

- Deciding when an answer ends in the product → spec 88.
- Keeping the product connection open → spec 89.
- Judging full conversations → spec 98.

## Reuse first

- Reuse the WAV reader, real-time sender and percentile helper in `server/scripts/latencySpike.ts`. Export what is
  needed from it; do not copy it. This spec may edit that file, its test and the samples README.

## Steps

1. Export the shared helpers and confirm the current ElevenLabs parameter names in their documentation.
2. Build the script with both limits and the report writer.
3. Test limits, percentiles, script detection and report writing with fakes.
4. Extend the samples README with the 10 recordings to make and the one command to run.
5. Leave the live run to the operator, as described in `specs/README.md`.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaLiveProbe.test.ts` passes: both limits stop the run, the report lists skipped work, and output script is detected for all three scripts. [unit]
- [ ] `docs/research/live-probe-results.md` holds real tables for at least 8 recordings and recommended values. [requires: ElevenLabs API key, OpenAI API key, sample recordings]
- [x] The samples README lists the recordings and the exact command. [static]
- [x] `cd server && npm test` passes with 0 failures; the real count is in the Log. [unit]
- [x] `cd server && npm run typecheck` passes with 0 errors. [static]
- [x] `cd server && npm run build` passes. [static]

## Log

- **2026-12-14** — Built the probe and its tests, and added the 10 recordings and the command to the samples README. Ran it with 10 **computer-generated** voices (6.1 minutes of audio) because no recordings of people exist yet.
- Recommended values from that run: waits 600, 1,200, 2,500 and 4,000 ms, transcription language `ur`, live model `gpt-6-luna`. The waits have to be confirmed with real recordings.
- Open: the second box needs the user's own recordings.
- Checked on the finished code: all 624 server unit tests, server typecheck and build, all 183 client unit tests, client typecheck, lint (0 errors, 15 existing warnings) and build, and 64 mocked browser checks passed.
- Implemented by Claude instead of Codex, at the user's request (2026-12-14), while Codex was out of usage. No issue or PR: the repository has no remote.

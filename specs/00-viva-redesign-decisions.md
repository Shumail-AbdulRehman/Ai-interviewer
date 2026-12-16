# Spec 00 — Viva redesign decisions

**Status:** Done
**Depends on:** —
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** —
**Reuses:** `docs/planning/pipeline-design.md`, `docs/research/answer-judging-latency.md`, `docs/research/latency-and-turn-detection.md`, `design/v3/`

> A decision spec is not a coding task. It is `Done` once written; the scaffold it relies on (the existing repo) exists.

## Goal

Settle every choice the rest of the set is generated against: product behaviour, the live pipeline, providers,
storage, testing and design, so no later spec re-decides one halfway through.

## Scope

Record the decisions below with alternatives and rationale. No code. `Reuse first` is omitted: this spec builds nothing.

## Decisions

### Product (from the user, 2026-12-10)
**Decided:** Teacher uploads a PDF + interview days + daily hours; nothing else. Topics are extracted from the PDF.
Each student gets an auto-assigned slot. The interview is a 5 to 10 minute conversation that digs deeper with live
follow-ups (why / apply / predict / counterexample / step down) until each topic is clear. Teacher gets a score out of
10, per-topic verdicts, every wrong answer quoted with why and the correct idea, class-level topic understanding.
Teacher can change a score (AI score kept) and give a missed student a new slot.
**Out of scope (user):** email/SMS reminders, student rescheduling, removing the legacy CV product.
**Alternatives considered:** fixed question bank with pre-made questions only. Rejected by the user: it cannot dig into
what the student actually said.

### Live pipeline
**Decided:** keep a cascade (streaming STT → one streamed LLM call per answer → streaming TTS) and replace the current
five-layer adaptive engine. Speed comes from: semantic turn detection (ElevenLabs `scribe_v3_live`,
`commit_strategy=turn_prediction`, VAD fallback); starting the judge call on stable partials; one call returning
verdict + move + next question; streaming question text into streaming TTS; pre-made audio for fixed phrases and topic
openers; an instant neutral acknowledgement clip; in-memory session state. Target perceived gap < 1.0 s p50, < 2.0 s
p95, proven by spec 01 and logged per turn.
**Alternatives considered:** speech-to-speech realtime model (lowest latency, but question choice and judging become
opaque, exact quotes harder, Urdu voice unverified); tuning the current engine (keeps the serial path).
**Rationale:** `docs/research/answer-judging-latency.md`.

### Providers
**Decided:** STT ElevenLabs realtime (`scribe_v3_live`), batch fallback OpenAI (existing). TTS ElevenLabs Flash v2.5
(streaming websocket for follow-ups, HTTP for prepared audio), MP3 44.1 kHz 64 kbps everywhere. LLMs via OpenAI
Responses API: guide = strong model with reasoning; live judge = fast model, reasoning off/minimal, streamed; marking =
strong model with reasoning. Model ids via env (`ARCHITECTURE.md#configuration`).
**Alternatives considered:** OpenAI `gpt-4o-mini-tts` (current; shuts down 2027-01-06, not streamable from text deltas).
**Rationale:** Flash v2.5 supports Urdu and text-in streaming; one voice for prepared and live audio.

### Storage / persistence
**Decided:** PostgreSQL + Prisma (existing). Topic guide and marking result as validated JSON columns; prepared audio
files in Cloudinary private raw storage with a `PreparedAudio` index table; slots reuse `InterviewAccessGrant`.
One migration (spec 02). Background work on pg-boss (existing), marking via the existing outbox.

### Judging basis and score
**Decided:** the topic guide (`ARCHITECTURE.md#topic-guide`) is the only basis. Scoring rules in
`ARCHITECTURE.md#scoring-rules`. Defaults for questions the user did not answer: a core topic never reached counts 0,
except after a technical failure (then "incomplete"); **only the teacher sees marks** (students see "Your teacher will
receive the results").

### State strategy (client)
**Decided:** react-query for all server data (existing), local `useState`/`useReducer` for UI, the live session in one
hook (`useVivaVoice`). Redux store stays only for the legacy CV flow.

### Testing
**Decided:** Node's built-in test runner in both packages (existing; no Vitest/Jest migration). UI logic in pure
view-models unit-tested under `client/tests/`; rendering proven by Playwright e2e (existing config, Chromium only,
mocked HTTP + WebSocket) in spec 33 only.
**Commands (confirmed working on 2026-12-10 during analysis):** server `npm run typecheck` (pass), `npm test` (81/81);
client `npx tsc -b` (pass), `npm run lint` (0 errors, 6 warnings), `npm test` (15/15), `npm run build`.
**E2E command (first run by spec 33):** `cd client && npx playwright test`.
**Alternatives considered:** adding Vitest + Testing Library for component tests (a second runner; deferred).

### Design direction
**Source:** design/v3 (approved 2026-12-10) · brand input: open.
**Decided:** light tinted canvas, ink-first, one blue + red for meaning, Hanken Grotesk, attention-first teacher pages,
probing trail in reports, calm student side. Tokens: `DESIGN-SYSTEM.md`.

### Legacy and removal
**Decided:** new endpoints live beside old ones (`/viva-assignments`, `/viva-attempts`, `/student/viva`); spec 23
removes the old adaptive engine and its routes once nothing imports them; spec 32 removes replaced client pages. Legacy
CV untouched. Existing `PUBLISHED` assignments created by the old flow are not migrated (read-only in the old shape).

## Decisions deferred to a human

- Unreached core topic scoring and student visibility of marks: defaults above; listed in `README.md` Open questions.
- If spec 01 measures p50 above 1.5 s, a new decision spec is needed before spec 22 merges.

## Explicit non-scope

- Any implementation → spec 01 onward; the measured latency defaults → spec 01.
- Writing the tokens into the app → spec 04. Creating the new folder tree → spec 03.

## Steps

1. Intake answers recorded in `docs/planning/intake.md`; product correction in `docs/planning/pipeline-design.md`.
2. Commands confirmed during the repo analysis (counts above).
3. Steering docs written: `AGENT-GUIDE.md`, `ARCHITECTURE.md`, `DESIGN-SYSTEM.md`, `INVENTORY.md`.

## Done when

- [x] Every decision above has an alternative and a rationale. [static]
- [x] All four steering docs exist and do not contradict each other. [static]
- [x] Every command listed under Testing ran once during analysis. [static]
- [x] Unresolved items are in `README.md` → Open questions. [static]

## Log

- **2026-12-10** — Written by the planning session from the intake, the user's product correction, two rejected design
  rounds and the approved v3. Commands verified during the repo analysis on the same day.

# Spec 45 — Humanised examiner decisions

**Status:** Done
**Depends on:** 22, 33
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `specs/45-humanised-examiner-decisions.md`
**Reuses:** `docs/research/live-interview-research.md`, `docs/research/live-interview-diagnosis.md`, `docs/planning/tts-check/REPORT.md`

## Goal

Record the decisions that make the live viva feel like a calm human examiner, so specs 46–58 build one design.

## Scope

Manual testing on 2026-12-11 found: a robotic voice (Flash v2.5 has no Urdu; English-accented public voice);
“I don't know” answered with confusing follow-ups (the generic fallback “Aap bata sakte hain ke aisa kyun hota
hai?” has no referent); no handling of repeat, clarify, think-time or questions to the examiner; fixed rotating
acknowledgements; no name, no spoken topic transitions. Evidence: `docs/research/live-interview-diagnosis.md`.

Decisions:

1. **Classify every student turn before judging it.** Intents: `answer`, `dont_know`, `skip_request`,
   `repeat_request`, `clarify_request`, `think_time`, `asks_examiner`, `unclear`. Obvious phrases are matched by a
   fast deterministic matcher (no model call); everything else gets the intent from the live judge's existing
   header (no extra round trip). Only `answer` turns are judged for understanding and count toward the
   per-topic question cap. Time keeps running for all turns.
2. **Intent → examiner action.**
   - `dont_know` first time on a topic → a short reassurance then one easier, concrete, self-contained question
     on the same topic (prepared per topic, see 49). Second time, or `skip_request` → a kind spoken transition
     and the next topic. The topic is marked as not shown, never “failed” aloud.
   - `repeat_request` → replay the current question verbatim (prepared preface + the question's existing audio).
   - `clarify_request` → the same question in simpler words, no hints; once per question, then treat as
     `dont_know`.
   - `think_time` → “Zaroor, aaram se sochiye” and one extended silence window (30 s).
   - `asks_examiner` → for the answer or feedback: polite decline and re-ask; for process questions (time left,
     may I answer in English): one short fixed factual reply and re-ask.
   - `unclear` (empty, garbled or low-confidence transcript) → ask to say it again; twice in a row → move on.
3. **Every examiner question is self-contained.** No pronoun without a referent (“aisa”, “yeh”, “it”) unless the
   referent is in the same sentence. The generic “aisa kyun” fallback is removed.
4. **Persona.** Warm, unhurried, neutral on correctness. Varied, content-light acknowledgements chosen per turn
   (never praise or correction). Student's first name in greeting and closing. A spoken transition when the
   topic changes. A one-minute-left notice. A thank-you closing in the student's language.
5. **English examiner default (user, 2026-12-12).** The examiner asks in simple English; students answer in Urdu,
   English or both. `VIVA_EXAMINER_LANGUAGE=english` (default) or `urdu_mix`, which enables the mirroring below.
   In English mode the default TTS is the fastest model (`eleven_flash_v2_5`) with a free premade English voice.
   **Language mirroring (urdu_mix only).** The examiner speaks the language the student last answered in: English → English;
   Urdu or mixed → conversational Pakistani Urdu with English technical terms. The script sent to TTS for Urdu
   (Roman vs Urdu script) is chosen by ear in spec 48 and stored as config.
6. **Voice.** Move TTS from `eleven_flash_v2_5` to `eleven_v4_turbo` (Urdu-capable, ~100 ms) if it supports the
   text-input streaming WebSocket, else `eleven_v3_conversational`. The user chooses the voice by ear from an
   audition. Grammatical gender of fixed phrases follows a configured examiner gender.
7. **Turn-taking.** No barge-in (echo risk on laptop speakers). Add a post-commit grace window: if the student
   resumes within ~700 ms, cancel the acknowledgement and merge the speech into the same answer.
8. **Length fits the assignment (user, 2026-12-12).** The goal is to find out whether the student knows the
   assignment's concepts, not to fill ten minutes. The interview ends as soon as every core topic has a clear
   outcome: understood (a reasoned answer, at most one confirming probe) or not shown (after the easier question
   or a second “I don't know”). Extra topics are asked only while the content-based budget lasts. Budget per
   assignment ≈ 90 s per core topic + 45 s per extra topic, clamped to 2–10 minutes; no fixed 5-minute minimum;
   10 minutes stays the hard cap. Students see the expected length (“About 4 minutes”). Slot length stays
   12 minutes (scheduling happens before the guide exists at create time).
9. **Quality gate.** A scripted scenario evaluation (spec 56) runs real-model conversations for every intent and
   checks self-containment, neutrality and language before release.

## Steps

1. Read the manual-test feedback, the diagnosis and the research notes.
2. Record each decision with its rationale; link evidence.

## Explicit non-scope

- Barge-in while the examiner speaks → spec 00 (decided: keep mic muted during examiner audio; revisit later).
- Changing STT provider → spec 00 (decided: keep `scribe_v3_live`).
- Changing marking rules or score formula → spec 03 (unchanged; non-answer turns are just not evidence).

## Done when

- [x] Decisions recorded and linked from README. [static]

## Log

- **2026-12-12** — Decisions recorded from manual-test feedback, Codex's code diagnosis and web research.

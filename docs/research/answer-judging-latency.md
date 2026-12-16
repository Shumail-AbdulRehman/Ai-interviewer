# Why answers take so long to judge, and the fix (2026-12-10)

User feedback (verbatim): "dont think current implementation is correct because it isnt, it takes a very big time and
very slow, also feels like overengineered". The current code is treated as a reference for what NOT to keep, not as a
baseline to tune.

## What happens today between "student stops talking" and "examiner speaks" (read from code)

Every step below runs one after another (serial). Numbers are the code's own waits/timeouts, or estimates where marked.

| # | Step | Where | Time |
| --- | --- | --- | --- |
| 1 | Wait for 1.2 s of silence before the answer is considered finished | `elevenLabsRealtimeStt.service.ts:37-45` (`scribe_v2_realtime`, `commit_strategy=vad`) | 1.2 s fixed |
| 2 | Optional Roman-Urdu rewrite of the transcript, waits up to 1.2 s | same file `:25-26, :96` | 0 to 1.2 s |
| 3 | Save answer, then reload all messages, then reload progress (3 DB round trips) | `assignment.socket.ts:331, 257-258` | ~30 to 100 ms (est.) |
| 4 | "Fast" LLM call judges the answer (JSON with 6 fields, up to 260 tokens) | `turnController.service.ts` | up to 3.0 s timeout; ~0.7 to 1.5 s typical (est.) |
| 5 | Rule engine (policy) may overrule the LLM, concept selector picks a concept | `interviewPolicy.service.ts`, `conceptSelector.service.ts` | ~0 |
| 6 | Search the question bank; if nothing fits, a second LLM call writes a question | `questionResolver.service.ts` | 0, or up to 1.8 s |
| 7 | Save question + save progress (2 DB writes) | `assignment.socket.ts:276-277` | ~20 to 60 ms (est.) |
| 8 | Text-to-speech starts from zero for every question, MP3 over the socket | `tts.service.ts` (`gpt-4o-mini-tts`) | ~0.5 to 1.5 s to first audio (est.) |

**Typical total: about 3 to 5 seconds of dead air after every answer; worst case about 8 seconds.**
Nothing is prepared in advance: judging starts only after the silence wait, and speech synthesis starts only after
judging. Bank questions are fixed text, yet they are re-synthesised live every time.

## Why it is over-engineered

Five layers decide one thing ("what do I ask next?"):
LLM classifier (6-field JSON) → rule policy that can overrule it → concept selector with seeded random order →
question resolver with archetype matching and near-duplicate detection → second LLM to write a question → template
fallback. Plus, during the interview, per-concept "deep analysis" jobs with leases, attempt counters and a reconciliation
sweep. That machinery is where the stuck-evaluation bug lives (`analysisAttempts` never reset on retry).

The live path is doing marking work that nobody is waiting for. Marking can happen once, after the interview.

## Principles for the replacement (revised after the user's correction, 2026-12-10)

The product needs **live follow-up questions written from the student's own words** (dig deeper, test reasoning), so
"ask only pre-made questions" is out. Speed must come from overlap and streaming instead.

1. **One call per answer, not two or five.** Judging and writing the next question happen in the same streamed
   call. The judgement fields come first (a few tokens), then the question text.
2. **Start before the student stops.** Run the call on the stable partial transcript while the student is still
   talking (semantic turn detection gives a turn probability). If the final transcript adds something meaningful,
   cancel and rerun; otherwise the answer is already being written when the turn ends.
3. **Speak while writing.** Stream the question text into a streaming voice (text in, audio out over one websocket,
   e.g. ElevenLabs Flash v2.5) as tokens arrive, so the examiner starts speaking after the first few words, not after
   the full question.
4. **Do the thinking at Prepare time.** The topic guide already holds understanding points, reasoning checks, wrong
   beliefs and probe ideas (see `../planning/pipeline-design.md`). The live model only adapts a prepared probe to the
   student's words, so a small fast model with reasoning off is enough.
5. **Pre-make what is fixed.** Greeting, each topic's opening question, acknowledgements, closing: audio made once.
6. **Shorten the end-of-turn wait** with `scribe_v3_live` + `commit_strategy=turn_prediction`; VAD fallback.
7. **Mask the rest.** A neutral acknowledgement clip ("Achha…") plays the instant the turn ends; it never hints
   right or wrong.
8. **Nothing slow on the path.** One DB write for the answer (async), state kept in memory for the session, no reload
   of all messages per turn, no transcript rewriting.

## New live path and target budget

```
student speaking ─► stable partial ─► judge+question call starts (speculative)
        │                                   │ streams: verdict, move, then question words
   turn ends (turn_prediction)              ▼
        ├─► acknowledgement clip (cached) ─► question words → streaming voice → audio to browser
        └─► final transcript differs?  ─► cancel, rerun (rare)
```

| Stage | Target (p50) | How |
| --- | --- | --- |
| End of speech → turn committed | 0.3 to 0.7 s | `turn_prediction`; VAD 0.8 s fallback |
| Turn committed → first question words | 0 to 0.5 s | call already running on partials; small model, reasoning off; judgement fields ~10 tokens |
| First words → first examiner audio | 0.1 to 0.3 s | streaming TTS, one open websocket per interview |
| Perceived silence | **< 1.0 s p50, < 2.0 s p95** | acknowledgement clip covers the gap |

Targets, not vendor claims: a measurement spike proves them before the rest is built on them. Every turn logs
`speechEndAt, committedAt, firstTokenAt, firstAudioSentAt, audioPlayedAt (browser ack)`.

## Live call contract (the only LLM on the live path)

Input (small): the topic's guide entry, the last 2 to 3 exchanges on this topic, how many questions this topic has had,
seconds left, which core topics are still unclear.

Output, streamed in this order: `verdict` (understood_with_reason | stated_only | partly | wrong | no_answer |
off_topic), `move` (apply | ask_why | target_gap | test_claim | step_down | redirect | next_topic | close),
`gap` (one short phrase, kept for the marker), then `question` (one sentence, conversational Urdu with English terms).

If the call times out (1.5 s after commit) or breaks the format: fixed rule. Fewer than 4 questions on this topic →
a prepared step-down/why probe for it (audio pre-made); else the next topic's opening question. A slow model can
never freeze the interview.

## Alternatives considered

| Option | Verdict | Why |
| --- | --- | --- |
| Cascade with one streamed judge+question call, speculative start, streaming TTS (this doc) | **Chosen** | Live follow-ups from the student's words, sub-second perceived gap, full text transcript as evidence |
| Pre-made questions only | Rejected (user, 2026-12-10) | Cannot dig into what the student actually said |
| Speech-to-speech realtime model (examiner is one voice model) | Rejected for v1 | Lowest raw latency, but question choice and judging live inside a black box; harder to keep to the plan, harder to cite exact student words; Urdu voice quality unverified |
| Tune today's code (lower timeouts, faster model) | Rejected | Keeps all five layers and the serial path; saves maybe a second |
| Self-hosted turn detector | Rejected | No model with confirmed Urdu support found (see `latency-and-turn-detection.md`) |

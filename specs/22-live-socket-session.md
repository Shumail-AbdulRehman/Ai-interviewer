# Spec 22 — Live interview socket session

**Status:** Done
**Depends on:** Spec 01, Spec 05, Spec 10, Spec 11, Spec 20, Spec 21
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `server/src/websocket/viva.socket.ts`, `server/src/viva/live/session.ts`, `server/src/viva/live/session.default.ts`, `server/src/index.ts`, `server/tests/vivaSession.test.ts`, `specs/inventory/22-live-socket-session.md`
**Reuses:** `ARCHITECTURE.md#live-socket-protocol`, `server/src/viva/live/policy.ts`, `server/src/viva/live/speculativeJudge.ts`, `server/src/viva/live/judgeStream.ts`, `server/src/viva/audio/voiceOutput.ts`, `server/src/viva/audio/preparedAudio.ts`, `server/src/viva/jobs/completeAttempt.ts`, `INVENTORY.md#realtime-stt`, `INVENTORY.md#batch-stt`, `INVENTORY.md#attempt-activation`, `INVENTORY.md#interview-ticket`

## Goal

The live interview runs end to end on `/ws/interview`: the student speaks, the turn ends on meaning, an
acknowledgement plays at once, the follow-up question streams into speech, and the interview closes between 5 and 10
minutes and is handed to marking. Perceived gap target: < 1.0 s p50.

## Scope

`session.ts` (pure orchestration with injected STT, judge, voice output, policy, db writer, clock); `viva.socket.ts`
(protocol, auth, lifecycle); `index.ts` routes the `/ws/interview` upgrade to the new socket (legacy `/ws/legacy-cv`
untouched).

1. **Connect:** `hello {attemptId, ticket, sampleRate}` → `consumeInterviewTicket` + `activateAssignmentAttempt`
   (existing); load the frozen guide from the snapshot, existing messages (resume only), and audio clips once
   (`loadAssignmentAudio`). Build in-memory state with `policy.initialState` (or replay persisted turns on resume).
   Send `ready`.
2. **Start:** greeting clip, then the first topic opener clip; persist each examiner message (topicId, move
   `opening`); `state listening` after `audio.played` of the opener.
3. **Listening:** forward binary audio to STT. Partials → `caption {final:false}` and `speculativeJudge.onPartial`.
   Commit (provider `onTurnCommitted`, or `answer.done` from the button → force commit) → `caption {final:true}`,
   `state thinking`, play `nextAck()` immediately, then `speculativeJudge.onFinal(text)`.
4. **Judge result:** on header: `policy.sanitizeJudgeMove`; `applyTurn`; then `nextStep`:
   follow-up → open a voice stream and pipe `onQuestionChunkForSpeech` into it, `question` frames with growing text;
   next topic → topic opener clip; close → `closing` (or `time_closing`) clip, then end. Judge `TIMEOUT`/`BAD_HEADER` →
   `policy.fallbackMove` with prepared clips; mark `fallbackUsed`.
5. **Persistence:** one async write per message (student answer with `liveVerdict`, `timing`; examiner question with
   `topicId`, `move`, text); writes are queued in order and never block the next turn; no full-history reads.
6. **Time:** session clock from activation; at 570 s the next step is close; at 600 s cancel everything, play
   `time_closing`, end with reason `time`. Silence 20 s in listening → `take_your_time` clip once per question; a
   second 20 s → treat as `no_answer`.
7. **End:** `completeAttempt` with completed / left (on `leave`) / time / technical_failure (unrecoverable provider
   failure after fallbacks); send `ended`; close.
8. **Disconnect:** keep the attempt resumable (`resumeUntil` = now + 2 min, existing column); cancel in-flight judge
   and audio; on reconnect with a RESUME ticket resume at the last unanswered question (replay it from text via the
   stream). Abandonment after 2 min is handled by spec 21's sweep.
9. **STT failure:** fall back to the existing batch transcription for that answer (buffer the turn audio) and record
   it in `timing` so marking flags it.
10. **Timing log:** per turn one structured line with the `ARCHITECTURE.md` timing fields (no transcript text).

## Explicit non-scope

- Browser side → spec 24. Marking → specs 12, 21. Removing the old `assignment.socket.ts` → spec 23.

## Reuse first

- Ticket consume, activation/lease, batch STT, wav helper: existing services listed in Reuses. Read the old
  `websocket/assignment.socket.ts` for the lease/epoch and heartbeat handling, and port only that part.

## Steps

1. `session.ts` with fakes for every dependency; cover the flows in tests.
2. `viva.socket.ts` protocol layer; `index.ts` upgrade route.
3. Manual run in the browser once spec 24 exists is out of scope; record the server-side fake-client run instead.

## Done when

- [x] `node --import tsx --test tests/vivaSession.test.ts` passes, driving the session with a fake STT, judge, voice and
      clock: the ack clip is sent before the judge returns; a follow-up's first audio is sent before the judge finishes;
      a judge timeout plays the generic probe; `next_topic` plays the next opener clip (no TTS stream); at 600 s the
      session ends with `time`; `leave` ends with `left` and calls `completeAttempt` once; a disconnect sets
      `resumeUntil` and cancels the judge; messages are written in order with timing fields; no examiner frame ever
      contains a verdict. [unit]
- [x] `npm test` (server) passes with 0 failures; count in the Log. [unit]
- [ ] A scripted fake-browser run against real providers completes a 5-minute interview and logs per-turn timing with
      p50 perceived gap; numbers in the Log. [requires: ElevenLabs API key, OpenAI API key, PostgreSQL]
- [x] `specs/inventory/22-live-socket-session.md` lists the session API and socket module. [static]
- [x] `npm run typecheck` passes with 0 errors. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Mounted the Viva protocol at `/ws/interview`. The session combines semantic STT commits,
  prepared acknowledgements, speculative judging, streamed follow-ups, silence prompts, and clock-based closing.
  It records sequential transcript rows and per-turn timing without putting transcript text in logs or live
  verdicts on the wire. Completion drains queued messages before calling spec 21.
  - The existing `activateAssignmentAttempt` requires a legacy assessment plan and consumes the ticket inside its
    transaction. `consumeInterviewTicket` consumes a ticket in a separate operation. The Viva adapter in
    `session.default.ts` uses the existing hashed tickets, reservation lock, slot-window helper, and epoch/lease
    fields. It validates the issued ticket and freezes the topic guide in one transaction. Transcript writes and
    completion both check ownership in their write transaction.
  - After 570 seconds, a committed answer can go directly to closing without a judge call. Resume loads the history once
    and reconstructs policy state from saved answers and their outgoing moves. It replays dynamic questions
    from stored text through streaming TTS and reuses clips for fixed questions. The timing fields measure the
    next question or closing audio, or the acknowledgement when the turn has no immediate examiner question.
    Fields for stages that were interrupted or skipped may be absent.
  - Resume accepts a fresh RESUME ticket while the attempt clock and lease allow it. Spec 17's HTTP join route
    currently checks the slot window before issuing a RESUME ticket, so a socket dropped after the slot closes
    cannot obtain a new ticket through that route. The worker registration and replacement of legacy attempt
    reconciliation belong to spec 23.
  - The focused file passed **15 tests**, including a loopback WebSocket client that completed eight turns in
    five virtual minutes using fake providers and emitted eight timing records. The full server suite passed
    **333 tests** with zero failures and zero skips. The build, server typecheck, and standalone test-file
    typecheck passed. A concurrent build/test run failed in the schema test during Prisma generation. The suite
    passed after the build finished. Only the server package was touched and it has no lint script.
  - Deferred: needs ElevenLabs API key, OpenAI API key, and PostgreSQL for the real-provider interview and p50
    latency measurement. GitHub issue and PR steps were skipped because the repository has no remote.

# Humanised interview acceptance

**2026-12-12.** The offline acceptance gates passed. Natural voice, real speech recognition, and the quality of live generated questions still need the provider-backed checks below. The original failure was a generic follow-up with no clear referent after a student said “I don't know.” The current session tests show one prepared, easier question on the same topic, then a reassuring transition on a second admission when a next topic remains. The matched admissions use zero judge calls. [Original diagnosis](live-interview-diagnosis.md) · [Examiner decisions](../../specs/45-humanised-examiner-decisions.md) · [Session tests](../../server/tests/vivaSession.test.ts)

## Verification results

| Gate | Server | Client |
| --- | --- | --- |
| Focused Node tests | 351 passed | 42 passed |
| Full `npm test` | 490 passed | 114 passed |
| Typecheck | `npm run typecheck` passed | `npx --no-install tsc -b` passed |
| Lint | No lint script | `npm run lint` passed with 0 errors and 17 existing warnings |
| Production build | `npm run build` passed | `npm run build` passed with the existing Vite chunk-size warning |

All four unit runs recorded zero failures, skips, or TODOs. The scenario unit tests exercised 62 scripted exchanges with 20 fake judge calls. The real-model report remains deferred. [Scenario tests](../../server/tests/interviewScenarios.test.ts) · [Scenario evaluation report](interview-scenario-eval.md)

## Specs 46–57 checklist review

The 36 checked unit and static items were reviewed against the current tests and commands. Four tagged items remain open.

| Spec | Evidence rechecked in this pass |
| --- | --- |
| [46](../../specs/46-turn-intent-contract.md) | 64 positive matcher cases, including six unclear inputs, and 22 genuine-answer exclusions. The header accepts explicit intents, defaults older headers to `answer`, and rejects unknown intents. [Matcher tests](../../server/tests/vivaTurnIntent.test.ts) · [Contract tests](../../server/tests/vivaContracts.test.ts) |
| [47](../../specs/47-tts-model-and-voice-settings.md) | Fake HTTP and WebSocket exercise provider-specific model, language and settings fields, plus the sentence or 12-word first flush. Prepared clips are regenerated for changed profiles and reused for identical profiles. [TTS tests](../../server/tests/vivaTtsProvider.test.ts) · [Prepared audio tests](../../server/tests/vivaPreparedAudio.test.ts) |
| [48](../../specs/48-voice-audition.md) | Fake synthesis covers the comparison grid, call cap, unique names, page output, and credential handling. The local page lists one candidate and has 20 nonempty linked files. Three Urdu-capable candidates and a recorded listening decision remain open. [Audition tests](../../server/tests/voiceAudition.test.ts) · [Listening page](voice-audition/index.html) |
| [49](../../specs/49-easier-questions-and-openers.md) | Tests distinguish new guides from legacy snapshots, verify the length and self-containment instructions in both script modes, and check cache and retry behavior for both spoken languages. Review of one real PDF remains open. [Guide tests](../../server/tests/vivaTopicGuide.test.ts) · [Preparation tests](../../server/tests/vivaPrepareAssignment.test.ts) |
| [50](../../specs/50-intent-aware-policy.md) | The decision table exercises repeated intents, cap interaction, language selection, and the time notice. Matched and judge-classified uncertainty use prepared actions. [Policy tests](../../server/tests/vivaPolicy.test.ts) |
| [51](../../specs/51-judge-prompt-v3.md) | The prompt includes the current question, intent, language, script, and name within its budget. The stream validates headers, acknowledgements, question length, wording and language. Speculation regressions pass. [Judge tests](../../server/tests/vivaJudgeStream.test.ts) · [Speculation tests](../../server/tests/vivaSpeculativeJudge.test.ts) |
| [52](../../specs/52-spoken-phrases-and-voice-output.md) | The voice tests cover language, script and gender variants, rotation, startup name caching, and replay of the current question when synthesis fails. The former dangling-referent phrase has been removed from runtime speech. [Voice output tests](../../server/tests/vivaVoiceOutput.test.ts) |
| [53](../../specs/53-session-intent-wiring.md) | Fake-provider sessions cover the intent paths, both controls, grace-window cancellation and merge, the spoken notice, mirroring and zero-call matches. Marking rejects non-answer rows as evidence. Deterministic clarification can replay the current question when a safe rewrite is unavailable. [Session tests](../../server/tests/vivaSession.test.ts) · [Marking tests](../../server/tests/vivaMarkAttempt.test.ts) |
| [54](../../specs/54-client-turn-taking.md) | Synthetic PCM covers quiet onset, pre-roll, provisional commit and muting on examiner audio. Client tests cover one fieldless control frame per accepted press, debounce, playback guards and caption actions. [Client session tests](../../client/tests/vivaSessionReducer.test.ts) |
| [55](../../specs/55-live-interview-controls-ui.md) | View-model tests cover visibility and enablement, captions, Urdu direction, and the browser's hard-cap-based time cue. The time cue differs from the server timing for shorter guides. [Live view tests](../../client/tests/liveViewModel.test.ts) |
| [56](../../specs/56-interview-scenario-eval.md) | Fake-stream evaluation passes every fixture exchange and exercises failure reporting and the call cap. The ≥90% real-model result and transcripts remain open. [Scenario tests](../../server/tests/interviewScenarios.test.ts) |
| [57](../../specs/57-content-sized-interview-length.md) | Tests cover the ~4-minute estimate for two core and one extra, the two-minute minimum, the ten-minute cap, early closing, one confirmation, and the extra-topic boundary. The DTO test checks guide estimates alongside actual durations. The student page renders the rounded estimate. [Budget tests](../../server/tests/vivaInterviewBudget.test.ts) · [Policy tests](../../server/tests/vivaPolicy.test.ts) · [Student API tests](../../server/tests/vivaStudentInterviews.test.ts) · [Student page](../../client/src/pages/student/MyInterview.tsx) |

## Browser coverage and follow-up findings

- The existing student workflow fixtures cover slot opening, audio setup, joining, streamed question text, captions, playback acknowledgements, neutral completion copy, reconnect, and Leave. They use mocked HTTP and socket frames, a fake microphone, and silent MP3 bytes. The live visual baselines at 390 px and 1440 px both capture the processing state after an answer. Spec 55 recorded 37 browser passes and one skip. This pass inspected the fixtures and baselines. Playwright execution belongs to the independent runner gate. [Student workflow](../../client/e2e/student-interview.spec.ts) · [Socket fixture](../../client/e2e/fixtures/vivaSocket.ts) · [Screen fixture](../../client/e2e/fixtures/screens.ts) · [Visual suite](../../client/e2e/visual.spec.ts) · [Spec 55 Log](../../specs/55-live-interview-controls-ui.md#log) · [Runner gate](../../scripts/codex-run-specs.sh)
- Browser coverage still needs a listening-state check for Repeat question, I need a moment, action captions and playback guards. The same-connection topic progress test is skipped and its script omits `topic.progress`. The student-list fixture omits `estimatedDurationSec`, so it exercises the older-payload copy. Server and client unit tests cover their respective parts of these paths. [Student workflow](../../client/e2e/student-interview.spec.ts) · [Student-list fixture](../../client/e2e/fixtures/vivaData.ts)
- The visual “About one minute left” cue starts at 540 seconds. The spoken notice uses the guide's soft close deadline and plays at an eligible turn boundary. For a three-core guide the target is 270 seconds and the deadline is 330 seconds, so the spoken cue can play around 270 seconds and the visual cue never appears. A follow-up should align the visual cue with server notice timing. [Client cue](../../client/src/lib/liveViewModel.ts) · [Server policy](../../server/src/viva/live/policy.ts) · [Budget](../../server/src/viva/live/interviewBudget.ts)
- The examiner defaults to English text. The shared TTS profile still defaults to `eleven_v3_conversational` and takes the voice ID from configuration. Spec 45 also describes an English-mode Flash v2.5 profile with a premade voice. The listening decision should settle the deployed profiles before changing defaults or refreshing stored clips. [Examiner decisions](../../specs/45-humanised-examiner-decisions.md) · [Config](../../server/src/config/env.ts) · [TTS provider](../../server/src/viva/audio/ttsProvider.default.ts)

No follow-up specs were filed during this pass. The findings above are recorded for future scope.

## Open checks

| Spec | Deferred check | Needed |
| --- | --- | --- |
| 48 | Generate the audition page with at least three Urdu-capable voices | ElevenLabs API key and candidate voice IDs from the user |
| 48 | Record the chosen voice, gender, and script | User listening decision |
| 49 | Review openers and easier questions generated from a real one-page PDF | OpenAI API key, sample PDF, and a reviewer |
| 56 | Pass at least 90% of the real-model checks and retain a transcript for each failure | OpenAI API key |
| 58 | Confirm natural voice and sensible “I don't know” handling in a real interview | User test session with real keys |

For the listening pass, compare the same greeting, reassurance, easier question, mixed technical question, and closing across candidate voices and scripts. For the interview, prepare a fresh assignment with roughly five minutes of guide content and use a real microphone. Say “I don't know” twice on a topic with another topic available. Listen for a reassuring introduction to a concrete easier question, then a calm move to the next topic. Try both question controls, pause mid-answer and continue, and answer in English, Urdu, or both. Record whether the voice sounds natural, reads technical terms clearly, and leaves enough time to speak. The session may finish early once core outcomes are decided. [Audition instructions](voice-audition/README.md) · [Length policy](../../specs/57-content-sized-interview-length.md)

The spec 47 and 52 Logs also record live Urdu pronunciation and latency checks and an operational refresh for already-published audio. The refresh needs deployment database access, ElevenLabs credentials, and Cloudinary access. [Spec 47 Log](../../specs/47-tts-model-and-voice-settings.md#log) · [Spec 52 Log](../../specs/52-spoken-phrases-and-voice-output.md#log)

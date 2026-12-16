# Test and live TTS verification

Verification ran on 11 December 2026 with Node.js v24.14.1.

## Test results

| Directory | Command | Exit | Passed | Failed | Skipped | Notes |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `server/` | `npm run typecheck` | 0 | — | — | — | 0 TypeScript errors |
| `server/` | `npm test` | 0 | 308 | 0 | 0 | 308 discovered |
| `server/` | `npm run build` | 0 | — | — | — | Prisma Client generation and TypeScript build succeeded |
| `client/` | `npx tsc -b` | 0 | — | — | — | 0 TypeScript errors |
| `client/` | `npm run lint` | 0 | — | — | — | 0 errors, 17 warnings |
| `client/` | `npm test` | 0 | 99 | 0 | 0 | 99 discovered |
| `client/` | `npm run build` | 0 | — | — | — | Vite warned about a minified chunk above 500 kB. The largest was 650.95 kB. |
| `client/` | `npx playwright test --update-snapshots=none` | 0 | 36 | 0 | 1 | 37 discovered. Snapshot writes were disabled for verification. |
| `server/` | `npm run test:integration` | 0 | 0 | 0 | 2 | Additional suite. Both tests skipped because `TEST_DATABASE_URL` was unset. |

Playwright skipped [student advances to Topic 2 of 5 within the same connection](../../../client/e2e/student-interview.spec.ts#L101) because the test is marked `test.fixme`. Across all test runners, 443 passed, 0 failed, and 3 skipped.

## Live ElevenLabs verification

`GET /v2/voices` returned HTTP `401` with `missing_permissions`. ElevenLabs reported, “The API key you used is missing the permission voices_read to execute this operation.” Account voice discovery remains blocked. [List voices API](https://elevenlabs.io/docs/api-reference/voices/search)

I used **George** (`JBFqnCBsd6RMkjVDRZzb`), the public voice from the ElevenLabs quickstart, as a fallback. The test process set `ELEVENLABS_VOICE_ID` and used `server/src/viva/audio/ttsProvider.default.ts` with `eleven_flash_v2_5`. The run made five ElevenLabs calls, including the rejected voice-list request, three full `synthesize()` requests, and one WebSocket session. [ElevenLabs API quickstart](https://elevenlabs.io/docs/eleven-api/quickstart/)

| File in `docs/planning/tts-check/` | Method | Size | Duration |
| --- | --- | ---: | ---: |
| [mixed-urdu-english.mp3](mixed-urdu-english.mp3) | Full synthesis, Roman Urdu and English | 38,913 bytes | 4.833 s |
| [urdu-script.mp3](urdu-script.mp3) | Full synthesis, Urdu script | 42,465 bytes | 5.277 s |
| [english.mp3](english.mp3) | Full synthesis, English | 26,583 bytes | 3.291 s |
| [streaming-english.mp3](streaming-english.mp3) | WebSocket streaming, English | 27,420 bytes | 3.422 s |

Inputs used for the three full synthesis calls, with the English prompt repeated for the stream.

- Mixed Urdu and English — “Achha, ab yeh batayein ke binary search ka time complexity kya hota hai aur kyun?”
- Urdu script — “اچھا، اب یہ بتائیں کہ بائنری سرچ کی زمانی پیچیدگی کیا ہوتی ہے اور کیوں؟”
- English — “What is the time complexity of binary search, and why?”

The time from the first `pushText()` call to the first non-empty `onAudio` callback was **928.2 ms**, including the WebSocket connection setup. The first chunk contained 7,358 bytes. The stream completed with three audio chunks, which were concatenated in order.

`ffprobe` identified all four files as non-empty, mono 44.1 kHz MP3s, and `ffmpeg` decoded each file in full with no errors. This check verified file integrity. Urdu pronunciation was unassessed, and ElevenLabs excludes Urdu from the documented Flash v2.5 language list. [ElevenLabs supported languages](https://elevenlabs.io/docs/help-center/other/what-languages-do-you-support)

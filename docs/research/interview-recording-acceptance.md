# Interview recording: acceptance

Checked on 2026-12-17 on the laptop, before going live the same day.

| Check | Result |
| --- | --- |
| Server unit tests | 686 pass |
| Client unit tests | 225 pass |
| Browser tests | 166 pass, 13 of them new; old screenshots unchanged |
| Typecheck, lint, both builds | pass (14 old lint warnings) |
| Local database | 21 migrations applied, no difference from the schema |

## With the real file storage

Run with the local database and Cloudinary, with made-up sound and stand-in speech, so no AI or speech credits were used.

- A whole interview run stored the greeting, two questions and one answer, each on its own transcript line.
- The sound that came back was the same, byte for byte (16 kHz). From a 48 kHz microphone it is stored at 16 kHz.
- The teacher of the course got the list and the sound (200). The student and another teacher got 403. The file address without permission gave 401.
- The deletion kept sound of 89 days and removed sound of 91 days, files and rows. Nothing was left behind.
- Storing two small pieces took about 10 seconds on this connection. It happens in the background.

## Not checked

- A real interview with a real voice. It uses AssemblyAI and OpenAI credits, so the user does it.
- Safari and Firefox. The browser tests use Chromium.
- The memory of the live server while several interviews record. Waiting sound is limited to 32 MB for all interviews together.

## Waiting for the user

1. Is 90 days right? It is one setting, `VIVA_RECORDING_DAYS`.
2. One real interview on the live site, then listening to it in the report.

Went live on 2026-12-17 at the user's request: migration, server, recording on, website.

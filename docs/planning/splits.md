# Feature → spec split

| Feature | Specs |
| --- | --- |
| Judging basis (topic guide) | 03 contract → 08 generator → 19 job → 29 topics page |
| Scheduling | 02 grant slot → 09 scheduler → 15 capacity check → 17 student cards → 18 new slot → 30 page |
| Live interview | 01 spike, 05 STT, 06 TTS, 10 policy, 11 judge, 14 audio, 20 voice out → 22 socket → 24 hook → 31 page |
| Marking and score | 03 scoring/quotes → 12 marking → 21 job/sweep → 18 report API → 28 report page |
| Teacher overview | 16 read API → 25 home, 27 class view |
| Create flow | 15 API → 19 job → 26 page |
| Shell and design | 04 tokens → 13 shell/components → 32 routing |
| Removal of old engine | 23 (server), 32 (client) |

Rejected splits:
- One "live interview backend" spec: too many boundaries (STT, LLM, TTS, policy, socket); split into 05/06/10/11/20/22.
- Putting scoring inside marking (12): scoring is also needed by 16/18 and must be pure and shared; moved to 03.
- One spec per endpoint: grouped by screen consumer instead (15, 16, 17, 18) to keep ownership of route files single.
- A separate spec for prepared-audio phrases text: folded into 14; too small.

# Conversational interview (2026-12-14)

| Complaint | Specs |
| --- | --- |
| Student must press "Done answering" | 84 measure → 88 decision, 89 connection → 95 session → 97 screen |
| No follow-up on weak or half answers | 85 contract → 90 tracking, 91 prompt, 86 prepared follow-ups → 93 policy, 94 stream → 96 session |
| Not conversational | 91 wording, 94 speed, 96 one voice line, 87 Hindi-script answers |
| Unfair marks for unasked points | 92 |
| Never measured with real audio | 84, 98, 99 |

Rejected splits:
- One "improve session.ts" spec: listening and replying are separate boundaries; split into 95 and 96.
- Merging coverage (90) with policy (93): coverage knows nothing about time; keeping it pure makes both testable.
- Editing the old judge in place (91, 94): the live interview would be broken between specs. New modules sit beside it until 96
  switches over and 98 deletes the old ones.
- Raising `VIVA_JUDGE_TIMEOUT_MS` as its own quick fix: it is one setting, replaced by the two limits in 94.

## Round 5 (2026-12-15)

One spec per page, because each page is one screen of `design/v3`. The two endpoints are one spec: same file, same rows, same owner check. The transcript stays inside the report spec because it uses the same data and highlights. Rejected: one spec per role (too large), one spec per chart (too small).

## Interview recording (2026-12-17)

The recorder (122) is apart from the session (123), because it can be tested without a live interview. The API and the deletion are one spec: same table, same storage. Rejected: one combined audio file per interview made at the end; a crash would lose it all and it needs an audio encoder on a small server.

## Continue after a lost connection (2026-12-17)

The rules (131) come first, because the server, the marking, the answers and the browser all use them and can then be built side by side. Storing a disconnection (133) and stopping the clock (137) both change the live session, so they follow each other.

Rejected:
- A table for disconnections. The list is always read with its attempt, and the database is far from the server, so every extra query is slow.
- Moving the interview's end forward at each return. A crash between two writes would leave a wrong end. One end with the 5 minutes already in it needs no change later.
- One spec for the whole browser side. The connection can be tested without a page.

## A more conversational examiner (2026-12-17)

Each rule is a pure part with its own tests: one question (144), variety (145), recognising the request (146), three steps (150), more time (151). One spec wires them into the live session (154), because two specs in that file would collide.

Rejected:
- Only changing the prompt. Today's prompt already forbids double questions and asks for easy words, and the small model does not always follow it. The server has to check.
- Simpler wordings written in advance for every question. It would double the recordings and cannot help with live questions, which are most of them.
- One spec for policy and time. They answer different questions, and each has its own edge cases.
- The slower speed in the voice service. AssemblyAI refuses it, and ElevenLabs would need every clip recorded again.

# Research for the conversational interview (read 2026-12-14)

## How Mercor's interview behaves
Sources: https://talent.docs.mercor.com/how-to/prepare-for-ai-interview ,
https://www.geeksforgeeks.org/mercors-ai-interview-experience/ (one candidate, updated 2024-05-01).
- About 20 minutes, spoken. The documents describe pause detection ("extended silences may trigger interjection") and
  mention no button for finishing an answer. If interrupted during a pause, the candidate says they were not finished.
- Candidates may ask it to repeat or clarify. A candidate reports being "cross-questioned" on their own answers.
- Not published: voice provider, pause lengths, how follow-ups are chosen, scoring. We match the experience, not an
  internal design.

## Turn-taking numbers
- LiveKit tuning guide, https://docs.livekit.io/agents/logic/turns/tuning/ : minimum wait 0.5 s, maximum 3.0 s;
  early generation on by default.
- Guides found by search put the useful silence window near 400 to 800 ms and warn that incomplete speech is the main
  cause of cutting people off. https://picovoice.ai/guide/voice-agents/voice-ux-latency-turn-taking/

## ElevenLabs realtime transcription
Sources: https://elevenlabs.io/docs/eleven-api/guides/how-to/speech-to-text/realtime/transcripts-and-commit-strategies ,
https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime , and its event reference page.
- `turn_probability` arrives on every partial with every commit strategy on `scribe_v3_live`, so `manual` mode lets
  our server decide when an answer ends.
- `turn_prediction` commits at 0.9 or when the silence threshold passes (0.192 to 3.0 s).
- One session can hold many commits and keeps context. Audio is auto-committed after about 36 s. Committing several
  times in quick succession can reduce quality.
- Processing starts after the first 2 s of audio. The server closes after 15 s without client messages.
  `keepalive_interval_ms` exists (500 to 10000). A maximum session length exists; its value is not published there.
- `filter_background_audio` uses a detector tuned to ignore background speech.
- Not documented: whether `language_code=ur` forces Urdu script. Our data shows it does not.

## Interviewers that track evidence
- Challen and Zilles, https://arxiv.org/abs/2611.17220 (unreviewed; 11 students): each rubric criterion is
  not started, partly met or met. Move on when all are met or more prompting is unlikely to help. Their first version
  stopped too early, and the fix was to probe until every criterion was met or the student plateaued. Credit only
  ideas the student introduced; heavy prompting caps the grade. They publish no follow-up cap.
- Stuart et al., https://arxiv.org/html/2603.01775v1 (simulation only): a judge tracks belief per rubric dimension;
  about 12 answers is a realistic ceiling for a real person.
- A related paper found by search, https://aclanthology.org/2026.inlg-long.73.pdf , reports an earlier system that
  sometimes probed too long (search summary, not read in full).

## What we take from this
Own the end-of-answer decision, keep one transcription session open, track every understanding point, stop on
"covered or plateaued", credit only the student's own ideas, and test with real audio.

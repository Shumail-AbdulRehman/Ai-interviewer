# Live interview research — humanising the viva (2026-12-12)

## Text-to-speech for Urdu / Roman Urdu / English

Source: ElevenLabs models overview, https://elevenlabs.io/docs/overview/models (read 2026-12-12).

| model_id | Median latency | Languages | Urdu |
| --- | --- | --- | --- |
| `eleven_flash_v2_5` (current) | ~100 ms | 32 | **No** |
| `eleven_multilingual_v2` | — | 29 | No |
| `eleven_v4_turbo` | ~100 ms | 90+ | **Yes** |
| `eleven_v4` | — | 90+ | Yes |
| `eleven_v3_conversational` | ~165 ms | 70+ | Yes |
| `eleven_v3` | — | 70+ | Yes |

- ElevenLabs' own guidance: "For the most expressive delivery, use eleven_v4_turbo"; it is also the low-latency
  recommendation for agents. It is the only model that is both real-time and Urdu-capable.
- Unverified on the page: whether `eleven_v4_turbo` accepts the `stream-input` WebSocket used by spec 06. Must be
  checked against the TTS WebSocket API reference before switching (spec 45).
- `language_code` accepts ISO 639-1 (`ur`); whether forcing it helps mixed Roman-Urdu text is unverified.
- Flash models do not normalise numbers by default (`apply_text_normalization`).
- Live check (docs/planning/tts-check/REPORT.md): our key lacks `voices_read`, so voices cannot be listed; the run
  used public voice George (English-accented). Time to first chunk 928 ms incl. connection setup.
- Alternatives seen (not verified for quality): Soniox real-time TTS (every voice speaks Urdu, $0.70/h,
  https://soniox.com/text-to-speech/urdu), Cartesia Sonic-3.6 (added Urdu), Azure `ur-PK` neural voices
  (an `AZURE_TTS_VOICE` is already configured for the legacy CV product). OpenAI's speech endpoint shuts down
  6 Jan 2027 per https://haass.io/blog/best-tts-api-2026 — do not adopt.
- Other sources: https://elevenlabs.io/text-to-speech/urdu, https://www.cekura.ai/blogs/text-to-speech-api,
  https://www.forasoft.com/blog/article/synthetic-voice-library-apps.

Decision taken in spec 45: audition `eleven_v4_turbo` with native Urdu/Pakistani voices against the current setup,
let the user pick by ear; keep the provider (ElevenLabs) unless no voice is acceptable.

## How good oral examiners behave (human vivas)

- Settle the candidate: greet, explain the format, open with an easy "settling" question
  (Leeds good-practice guidelines https://ses.leeds.ac.uk/info/22225/research_degree_examinations/724/oral_examinations-good_practice_guidelines ;
  SGSSS https://www.sgsss.ac.uk/best-practice-for-phd-examiners/ ; Loughborough
  https://www.lboro.ac.uk/services/doctoral-college/external/external-examiners/day-of-viva/).
- Allow thinking time; do not rush. Rephrasing, asking to expand, or giving a concrete example are helpful moves
  (UCL case study https://www.ucl.ac.uk/study/doctoral-school/regulations/essential-procedures-and-policies/preparing-your-viva/viva-case-studies-prof-james-kneale-staff).
- If the candidate freezes, set the question aside, move to another topic, possibly return later (same UCL source).
- Named failure mode: the "inquisitor" who grills like an aggressive TV interviewer (Southampton guidance
  https://cdn.southampton.ac.uk/assets/imported/transforms/content-block/UsefulDownloads_Download/91FCADC220434439A28C6D69A4CD376A/Good%20Practice%20Guidance%20on%20Viva%20Examinations%20for%20Postgraduate%20Research%20Degrees.pdf).

## How AI voice interviewers handle conversational turns

- Classify each student turn before judging: answer / repeat request / clarification request / "don't know" /
  unclear audio. Only real attempts are scored; repeat → repeat the question; clarify → rephrase simpler;
  first "don't know" → one gentle nudge, second → move on; unusable speech → "please say that again"
  (EduFusion-AI oral exam PR https://github.com/GraduationGroup101/EduFusion-AI/pull/16).
- Partial answers: a gentle nudge that never leaks answer keywords
  (https://github.com/shubhamrai9122-creator/ai-interviewer).
- Backchannels ("hmm", "achha") timed from prosody make the interviewer feel present; still hard to do well
  (ERICA android interviewer, https://arxiv.org/pdf/2412.09867).
- Failure modes reported in practice: echo of the agent's own voice treated as student speech; moving on after a
  slight hesitation; a voice whose tone feels condescending lowers student confidence
  (https://note.com/kenichiro/n/na07db0c4432b?hl=en ; https://news.ycombinator.com/item?id=46467677 ;
  https://arxiv.org/pdf/2509.01814 ; https://arxiv.org/pdf/2606.20064).

# Why the live interview does not feel like a conversation (2026-12-14)

Sources: the 4 stored interviews (read-only query, 2026-12-14), the code at this date, and a throwaway test that ran
the real `createSession` with fake audio (not kept in the repo). "Confirmed" means reproduced or read directly from
data or code. "Likely" means it fits the evidence but was not proven.

## Complaint 1: "Why do I have to press Done answering?"

Automatic detection exists, but ordinary room noise defeats it.

| Background loudness (RMS) after the student stops | Result |
| --- | --- |
| 0.002, 0.007 | Answer ends 1,520 ms after speech |
| 0.009, 0.012 | Answer never ends within 30 s, until the button is pressed |

- **Confirmed.** `hasSpeech` in `server/src/viva/live/session.ts` treats any frame above a fixed RMS of 0.008 as
  speech. During the 700 ms grace window one such frame calls `speechStart()`, which cancels the finished answer and
  opens a new transcription connection. The same frames keep resetting the 20 s silence backup and the batch backup,
  so all three automatic paths fail together. The browser also asks for automatic gain control, which raises quiet
  room noise.
- **Confirmed.** 8 of the 12 spoken turns in the three interviews run on the current design ended with no grace delay.
  In this code only the button does that. The press itself is not logged, so this is an inference from timing.
- **Confirmed.** A new transcription connection is opened for every answer. ElevenLabs documents that processing
  starts after the first 2 s of audio and that a connection with no client messages closes after 15 s. The browser
  sends nothing until speech starts, so a student who thinks for 15 s can lose the connection (**likely** cause of the
  4 of 12 turns that fell back to slower batch transcription).
- **Confirmed.** Provider turn prediction commits at probability 0.9 **or** after 0.8 s of silence. A thinking pause
  and a finished answer are therefore treated alike, so the opposite failure (cutting off a pausing student) is also
  built in.
- The screen shows "Done answering" as the biggest button while the text says "Pause when you're done".

## Complaint 2: "Why doesn't it follow up on weak or half answers?"

- **Confirmed.** 9 of 13 judged answers used the failure path, and 7 never received a first token. The judge gets
  1.5 s after the answer is committed; when it did answer, the first token took 0.66 to 1.33 s.
- **Confirmed.** Every judge failure (`TIMEOUT`, `BAD_HEADER`, `BAD_QUESTION`, `PROVIDER_ERROR`) produces
  `next_topic` with no verdict. A slow model call looks to the student like an examiner who was not listening. The
  code is thrown away (`run.onError(() => resolve())`), so nobody could see it happening.
- **Confirmed.** Starting the judge early, while the student is still finishing, was built and tested
  (`speculativeJudge.ts`) but is never used by the session.
- **Confirmed.** Nothing tracks which understanding points a student has shown. The judge returns a `gap`, which is
  discarded. There is one verdict per answer, not per point, so "half right" cannot be followed up precisely.
- **Confirmed.** Rules cut probing short even when the judge works: 4 questions per topic including the opener, 90 s
  per core topic, a second "I don't know" ends the topic, one wrong answer after any probe ends it, and the interview
  closes as soon as each core topic is "clear". It never returns to a weak topic.
- Result: the last interviews lasted 67 to 155 s. In the linked one, two real answers got no follow-up at all.
- **Unfair marking (confirmed).** Points never asked about are marked `not_shown` and cost marks. The linked interview
  lost marks for a point the examiner never raised.

## Complaint 3: "It doesn't feel conversational"

- **Confirmed.** The examiner remembers only the last 3 exchanges of the current topic, each cut to about 75
  characters. It cannot say "earlier you said…" across topics.
- **Confirmed.** Acknowledgements must match a fixed list, and any other wording fails the whole turn. Questions must
  be one sentence of at most 25 words in a few allowed shapes. Natural phrasing is rejected, and rejection skips the
  topic.
- **Confirmed.** The acknowledgement is a separate canned clip, then a second clip or stream. It never reflects what
  the student said.
- **Confirmed.** In the linked interview the student waited about 2 s for "Okay" and about 5 s for the question.
- **Confirmed.** 7 of 13 judged answers were transcribed in Hindi (Devanagari) script. The "I don't know / I don't
  understand" phrase matching does not read that script, and captions show it to Urdu speakers.

## The process cause

Specs 01, 40, 47 and 56 each had a check that needed real speech or AI calls. All were deferred and the specs were
still marked Done. The interview has never been measured with real audio before a student used it. Specs 84, 98 and 99
make those measurements a gate.

## What was ruled out

- Not the PDF or topic guide: the guides contain understanding points, wrong beliefs and probe ideas.
- Not the marking model: it marked what was said.
- Not yet known: whether ElevenLabs updates turn probability during silence, and which judge model is fastest with
  acceptable quality. Spec 84 measures both.

# The new way of talking: what was checked

Checked on 2026-12-17 on the laptop. Nothing here used a paid AI model, and nothing is live.

| Check | Result |
| --- | --- |
| Server unit tests | 768 of 768 |
| Browser unit tests | 244 of 244 |
| Browser flows (Playwright) | 186 of 186: 184 in the full run, and the two Get ready pictures after looking at both and saving them |
| Typechecks and builds | pass |
| One interview on the local database, with stand-in speech and AI | pass |

## The interview on the local database

A student did not understand three times, in words that are in no list (two of them in Roman Urdu), and got easier words, an example and a small part. The connection was lost after the second step, and the same easier wording was asked again. The three requests were saved without any judgement. A reply that asked two things was spoken as one question. After 683 seconds the planned end moved from 720 to 900 seconds. The interview got a mark and a report.

## The new checks on past questions

Read only, 12 interviews. Counts only, because this repository is public.

| | Before | With the new checks |
| --- | --- | --- |
| Live questions that ask two things | 0 of 115 | 0 |
| Live questions over 20 words, without their opening clause | 5 | 0: they were a statement and a question in one sentence, and are now spoken as two |
| Opening clauses over 14 words | 6 | left out |
| Lines that begin like one of the last two | 36 of 115 | the opening is left out when the question is clear without it |
| First questions that ask two things | 5 of 37 | used only when the topic has no other |
| Rewordings that asked the student to reword | 7 of 14 | refused |

This replay found a fault in the first version of the check: it would have cut "You said X; what happens?" to its first half. Fixed, with tests.

## Not proven

- How well the small model rewords real questions, and how often it recognises unusual ways of saying "I don't understand". The user wants no paid test runs, so this needs a real interview.
- How 0.9 sounds to students. `VIVA_SPEECH_RATE` changes it without new recordings.
- Whether the new guide prompt sends more first drafts back for a repair. A repair takes longer, but a question's style never costs an assignment.

## Trial for the user

1. Say "I don't get it" in your own words, in Urdu or English, three times for one question, and then once more.
2. Give a half answer and listen for one short question.
3. Say nothing for ten seconds.
4. Make a new assignment, and take the same interview twice. The first questions should differ.

## Going live, when the user asks

Server and worker together first, then the website, while nobody is in an interview. No migration is needed. Old browser tabs go on working. The worker then records the new short lines once.

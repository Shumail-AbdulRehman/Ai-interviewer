# Conversational interview acceptance (2026-12-14)

**Not accepted yet.** The code is finished and tested, but three things are open: recordings of a person, one real interview, and
the reply time, which misses its target.

## Before and after

"Before" comes from the stored interviews in the [diagnosis](./conversational-interview-diagnosis.md). "After" comes from the
[conversation test](./conversation-eval-results.md): scripted students with the real model, and 10 **computer-generated** voices with
the real speech services. The two were not measured the same way, so read this as a direction, not an exact comparison.

| | Before | After |
| --- | --- | --- |
| Answers that needed the button | 8 of 12 (inferred from timing) | None; the button is gone |
| Failed replies | 9 of 13, and each one changed the topic | A failed reply asks a recorded follow-up and stays on the topic |
| Follow-ups | At most 3 per topic; two real answers got none | Until the points are clear, up to 5, then a return to weak topics |
| Points never asked because of time or a fault | Cost marks | Left out of the mark |
| Answers cut off | Not measured | 0 of 10 in the last two runs, 1 of 10 in the first |
| Wait for the examiner's question | About 5 s in the linked interview | Median 2.4 s in the latest run (2.2 s and 3.0 s in the two before); target 1.5 s |

## Conversation checks

47 of 50 passed (target 90%). The three misses:

- Two questions named an idea before the student did.
- One student got no question about the missing point in one topic.

## Why replies are still slower than the target

Two causes were fixed on 2026-12-14: connections to OpenAI now stay open between answers, and a line in quotation marks is no
longer rejected. The median went from 2,955 to 2,399 ms and the 95th percentile from 3,728 to 3,005 ms (one run each, 10 recordings).

What is left:

1. **The wait after the last word.** Five of the eight finished answers were rated "unsure", which means a 1.2 s wait. Shorter waits
   need recordings of people, because the rating is unreliable on computer voices.
2. **The model.** OpenAI's priority tier was about 20% faster in 15 paired calls (median 696 against 877 ms to the first sentence)
   but costs more. It is not switched on.

## Browser flows (mocked connection)

64 browser checks passed, including these:

| Flow | Test |
| --- | --- |
| Speaks, presses nothing, next question arrives; half answer gets a follow-up on the same topic | `hands-free-interview.spec.ts`, "the student speaks, presses nothing, and a follow-up on the same topic arrives" |
| Pauses and continues as one answer | same file, "a pause and then more words appear as one answer, because the microphone stays on" |
| Slow reply shows the thinking state | same file, "a slow reply shows that the examiner is thinking, then asks the question" |
| "I need a moment" gives extra time | same file, the test of that name |
| Teacher sees the examiner-problem notice | same file, "the teacher sees that the examiner had a technical problem" |

## Still to do with the user

1. Make the 10 recordings in `server/scripts/latency-samples/README.md` and run the one command there.
2. Do one interview on a **newly created** assignment. Record: answers cut off, follow-ups per topic, length, waiting time, and
   whether it felt natural.

## Older assignments

Assignments published before spec 86 have no recorded follow-ups. They still work: after a failed reply the easier question is used.
To get the follow-ups, create the assignment again from the same PDF. A finished preparation is not run a second time.

## Limits to know about

- Each interview holds one transcription connection. The ElevenLabs account used here allows 6 requests at once, so only a few
  students can be interviewed at the same time.
- Speech was tested only with computer-generated voices.

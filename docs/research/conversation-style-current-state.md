# How the examiner talks today

Read on 2026-12-17 from the code and from the 12 interviews held since 2026-12-14 (read only). Counts only: no line of an interview is copied here, because this repository is public.

| What | Found |
| --- | --- |
| Interviews | 12, from 0.3 to 9.4 minutes |
| Questions | 115 live, 37 first questions, 34 prepared, 13 easier, 14 repeated |
| Length of live questions | middle value 15 words, longest 28, 15 of them over 20 |
| Live lines starting with "You said" | 60 of 115 |
| Students' turns asking to clarify | 22, the most common turn that is not an answer |
| Turns asking for time | 17, some of them several times for one question |
| First or prepared questions that ask two things | 7 seen, all from courses made with older prompts |

## Why "I don't understand" goes wrong

- Only the first request gets a new wording. The second counts as "I don't know" and gives a prepared question about something else; two of those end the topic (`server/src/viva/live/policy.ts`, `recordIntent`).
- One prompt judges the answer and rewords the question in the same reply (`examinerPrompt.ts`). The small model sometimes repeats the question nearly word for word, or asks the student to say it in easier words.
- `matchTurnIntent` knows only complete phrases. Longer requests go to the model, which at times judged them as answers.

## Other facts

- Double questions: the prompt forbids them, but the check only counts question marks (`questionProblem`).
- Time: the plan is 5 to 11 minutes by topics, plus 1 minute; the hard end is 720 seconds (`interviewBudget.ts`). The database columns already allow 15 minutes. The latest end is stored once at the start (`session.default.ts`).
- Waiting: a kind line at 10 seconds, no answer at 25 seconds, 30 more when asked (`endpoint.ts`, `policy.ts`). Unchanged by this plan.
- Randomness: only the first question of a topic, one of three, drawn from the attempt (`preparedQuestions.ts`). The order of topics is fixed.
- Voice speed: AssemblyAI's create-speech reference says `speed` is "accepted when it equals 1; any other value is refused" (https://www.assemblyai.com/docs/tts/api-reference/http-api/create-speech, read 2026-12-17). ElevenLabs has a speed setting, which would need new recordings. The browser plays MP3 through an audio element, which can slow down and keep the pitch; its other way, for browsers without MP3 streaming, cannot.
- The server waits for a clip's normal length plus 3 seconds if the browser does not report the end (`voiceOutput.ts`), so slower playback has to be counted.
- An old tab ignores extra fields, but treats an unknown message as a fault.

## Seen, and left alone

In about 10 of 239 turns the transcript stops in the middle of a word or sentence. The user said that today's waiting is correct, so this plan does not change it.

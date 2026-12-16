# The whole pipeline, from PDF upload to marks (planner draft, revised 2026-12-10)

## What the product is (user's correction, 2026-12-10, verbatim)
"teacher will upload an assignment with the topics he want to test student with. it will not be like 4-6 questions
whose answer ai will ask from student. no, it will be like extract the topics from pdf and questions are being asked
from those topics and also analyzing the student answer so if his answer isn't right or half answered ai can dig
deeper and test his reasoning. it won't be like question answer, like ai will need to dig deeper to actually know does
the student actually understand these topics or what"

So: **topics come from the PDF; questions are conversation, not a fixed list.** Every follow-up is written live from
what the student just said. The AI keeps probing a topic (why, how, what if, apply it) until it can tell whether the
student understands it. A fixed question bank is only used for the first question of each topic.

Design rule: heavy thinking happens **before** (preparing the topic guide) and **after** (marking). During the
interview, one fast call per answer both judges and writes the next question, streamed straight into the voice
(see `../research/answer-judging-latency.md`).

## Stage 1. Upload (teacher, seconds)
1. Teacher enters a title, uploads the PDF, picks first/last interview day and daily hours. Students = all approved
   class members (can change).
2. Server checks the PDF has readable text. A scan → immediate error with the fix.
3. Assignment saved as `PREPARING`; background job `prepare-assignment` queued; the request returns at once.

## Stage 2. Prepare (background, ~1 to 2 minutes, nobody waits)
1. **Read**: extract text, split into sections.
2. **Build the topic guide** (one call, strong model with reasoning, strict schema). This is the judging basis, below.
3. **Make the fixed audio**: greeting, each topic's opening question, neutral acknowledgements ("Achha", "Theek hai",
   "Hmm, okay"), "take your time", closing. Stored once.
4. **Schedule**: one slot per student inside the days and hours (12-minute spacing, 15-minute join window). Publish.

Fails 3 times → teacher sees "Couldn't prepare the interview" with Retry. The teacher never edits the guide.

## The basis of judging: the topic guide (built from the PDF, frozen at publish)

```
Assignment
└─ Topics (the ones the PDF actually covers; each "core" or "extra"; each cites its PDF section)
   ├─ Understanding points: what a student who truly understands can explain, including the WHY
   │    e.g. "an emptied slot stops the probe sequence, so keys placed after it can't be found"
   ├─ Reasoning checks: how to tell real understanding from a memorised line
   │    e.g. "can predict what a search returns after a delete"; "can say why a tombstone fixes it"
   ├─ Wrong beliefs: common misconceptions and what each one would wrongly predict
   │    e.g. "delete = set slot to null"  → predicts the later search still finds the key
   ├─ Probe ideas (prepared material for the live AI to adapt, not a script):
   │    why-question · apply-to-a-case · predict-the-outcome · counterexample · compare-with-X · step-down (simpler)
   ├─ Model explanation: 3 to 5 sentences, the marker's reference
   └─ Opening question: one, spoken first, audio pre-made
```

Rules for the guide:
- Topics come only from the PDF. A topic with no PDF section behind it is dropped.
- Understanding only: never language, accent, grammar or fluency. Urdu, English or mixed answers are equal.
- At most 5 core topics, so a 10-minute interview can dig into each.

Doing the deep thinking here is what lets the live call be fast: during the interview the AI adapts prepared probe
ideas to the student's actual words instead of reasoning about the subject from scratch.

## Stage 3. The interview: how the AI digs deeper (5 to 10 minutes)

For each topic, starting with its opening question, every answer is judged against the topic's understanding points
and the AI chooses one move:

| What the student did | Move | Example follow-up (written live from their words) |
| --- | --- | --- |
| Right, and explained why | **Confirm by applying** once, then next topic | "Achha, to agar table 70% full ho aur aap ek key delete karein, phir uske baad wali key search karein, kya hoga?" |
| Right but only a memorised line, no reason | **Ask why / how** | "Aap ne kaha tombstone lagate hain. Kyun? Seedha null kyun nahi kar sakte?" |
| Half right | **Target the missing point**, using their phrase | "Aap ne bola keys copy ho jati hain. Same index pe hi kyun?" |
| Wrong | **Don't correct. Let them test their own claim** with a case where it breaks | "Theek hai, aap ke hisaab se slot null kar diya. Ab key C search karein jo uske baad thi. Search kahan rukegi?" |
| Self-corrects after the probe | Note it, one confirm question, move on | |
| "I don't know" / silence | **Step down** to a simpler question once, then move on | |
| Off-topic | Bring back to the question once | |

Limits: up to 4 questions per topic; time is shared so every core topic is reached. After 5 minutes the interview
ends as soon as every core topic has a clear verdict; unclear students go to 10. At 10 minutes the closing plays.

The AI never tells the student whether they were right, never teaches, never gives the answer.

Connection drop → rejoin within 2 minutes resumes; otherwise it ends and is marked on what was said. "Leave" ends and
marks it.

## Stage 4. Marking (background, ~30 to 60 seconds after the interview)
One `mark-attempt` job, one call (strong model, reasoning on, strict schema) reads the whole transcript with the guide.
For each topic:
- each understanding point: `shown with reasoning` / `stated without reasoning` / `not shown` / `contradicted`,
  with the exact quote (answer number + words);
- every wrong statement: quote, which point or wrong belief it matches, why it is wrong, and what is correct;
- whether a probe revealed the gap ("could state the rule but couldn't apply it to a case");
- topic verdict: **understood** / **partly** / **not understood**.

Server checks (not AI): every quote must appear word-for-word in that answer (else re-ask once); a later
self-correction overrides the earlier mistake.

### Score out of 10 (computed by the server)
Topic points: understood = 1, partly = 0.5, not understood = 0. Core = weight 2, extra = 1.
Score = 10 × Σ(weight × points) ÷ Σ(weights of core topics + extra topics that were asked), rounded to 0.5.
Teacher override stores a new score and reason beside the AI score.

## Stage 5. Results (teacher)
As in design v3: gradebook (status, topic squares, score), distribution, most-missed topics across the class, per-student
report with each wrong answer quoted, why it's wrong, what's correct, and the follow-up that exposed it.

## What is removed from today's system
| Today | Replaced by |
| --- | --- |
| Teacher reviews/edits/publishes the plan | Auto-publish after Prepare |
| Classifier → rule policy → concept selector → seeded order → bank resolver → custom-question LLM → template fallback | One streamed call per answer: judge + move + next question |
| Question bank of 3 to 5 fixed questions per concept | One opening question per topic + live follow-ups from prepared probe ideas |
| Live TTS from scratch (`gpt-4o-mini-tts`, shuts down 2027-01-06) | Fixed phrases pre-made; follow-ups streamed into a streaming voice as the words are generated |
| Per-concept deep analysis during the interview (leases, attempt counters, reconciliation) | One marking job after the interview |
| Synchronous plan generation in the HTTP request | Background job |
| Roman-Urdu rewrite on the live path (up to 1.2 s) | Done at marking, display only |

## Open questions for the user
1. A core topic the interview never reached: 0, or "incomplete"? (Planner default: 0 if the student used the time;
   "incomplete" only after a technical failure.)
2. Do students see their own score and wrong answers, or only the teacher?

# Intake (2026-12-10) — questions and answers verbatim

1. Q: How should each student's interview schedule work? (Today there is one open window: the student can start any time before the due date.)
   A: "Auto-assigned slots (Recommended)" — Teacher only sets a date range (and optionally daily hours). The system gives every student a personal time slot and shows it to them. A student can join from a few minutes before their slot until shortly after it starts.

2. Q: How much should the teacher do? You said 'nothing'. Today the teacher must review the AI's objectives and click Publish.
   A: "Upload + dates, auto-publish (Recommended)" — Teacher uploads the PDF and picks the date range. The AI builds the plan and publishes it automatically. The teacher may optionally view or edit the plan, but is never required to.

3. Q: Which of these are OUT of scope for this version? Pick everything to leave out.
   Options offered: Email/SMS reminders; Rescheduling; Teacher score override; Remove legacy CV product.
   A: "Email/SMS reminders, Rescheduling, Remove legacy CV product, tecaher can manually editthe score if he wnats to"
   Planner interpretation:
   - OUT: email/SMS reminders; student rescheduling; removing the legacy CV product (legacy code is left as is).
   - IN: teacher score override ("teacher can manually edit the score if he wants to").

4. Q: What visual input should the design pipeline use for the new and changed screens (schedule, interview, results)?
   A: "Open redesign" — the pipeline decides a new look for the whole app.

## Decided by the planner (not asked), recorded in spec 00
- Stack is fixed by the repo (React/Vite client, Node/Express/Prisma server). Auth (Supabase), persistence (PostgreSQL) and multi-user exist.
- Latency strategy: keep the cascaded STT → LLM → TTS pipeline (keeps question-bank control and Urdu STT) and optimise it, rather than switching to a speech-to-speech model.

# Intake round 4: UI redesign (2026-12-12)

Brief (verbatim): "use the plan project skill  please deisgn the UI current Ui looks shit and is very bad  ui.  deisgn a  new one a unique and make it look unique but extremenly good i mena it"

1. Q: What bothers you most about the current UI?
   A: "Looks generic/plain" (grey and blue, feels like a default admin template with no personality)
2. Q: How should I start?
   A: "3 directions first" — build 3 very different looks of one screen, user picks one, then every screen in it.
3. Q: Which apps' look do you like?
   A: "Stripe / Arc, Linear / Vercel, Notion / Apple"
4. Q: Who builds the design prototypes?
   A: "Claude designs" (Codex still implements in the app later)

Constraints carried from rounds 1–3: not stark white with a serif (round 1), not all-dark with many colours (round 2),
not generic grey + one blue (round 3). Quality bar: unique, "extremely good", must not look AI generated.

# Intake: conversational interview (2026-12-14)

1. Q: When should the AI decide the student has finished speaking?
   A: "Fully automatic (Recommended)": No Done button at all. The AI waits for a finished thought, and waits longer after an unfinished sentence or 'umm'. A small 'I'm still thinking' control stays.
2. Q: Should the student be able to interrupt the AI while it is speaking, like in a real call?
   A: "No, not in this round": The mic stays off while the AI talks. Simpler and safer; natural turn-taking and follow-ups still improve.
3. Q: How deep should the AI dig on each topic?
   A: "Dig until clear, 8-12 min (Recommended)": Up to about 5 follow-ups on weak or half answers, then it returns to weak areas at the end if time is left. Hard cap moves from 10 to 12 minutes.
4. Q: May the plan include paid test runs with your existing test keys?
   A: "Yes, with a small cap (Recommended)": Each test run has a hard limit on calls. You would also record about 10 short sample answers in Urdu, English and mixed.

Not asked, decided by the planner and recorded in spec 83: keep the current speech pipeline; keep the approved v3 look
and remove only the button, so the design pipeline is not re-run.

## Round 5 intake (2026-12-15)

| Question | Answer (verbatim option) |
| --- | --- |
| Which style is closest to what you want for the new design? | Clean and sharp: like Mercor or Linear's light mode: white and soft grey, near-black text, one strong accent colour, crisp modern font |
| Which main colour should replace the green? | Deep blue: a strong, rich blue, not the plain grey-and-blue look rejected before |
| What should students see after the interview? | Keep it as now: only the teacher sees results. Visual redesign with no server changes |
| What will most students use? | Both equally: both sizes get their own designed layout |

### Round 5, v3 review (2026-12-15), verbatim
- First review: "it is bettwer than ebof ebut teacher cn have multiple courses and each courses can have multipl studnet and in ecah course ther ecan be mulriple assigemnts intrviews so isuse is in sidebar it looks unfinsuhed imrpoevd thsi also add cahrts etc to show etc"
- "make it look good"
- "alos in your intevriew studnets page i dont liek that [age hoem age loos very simple maybe add some grpajs etc alos imprve the sidebar make it good"
- Approval of `design/v3` after the second pass: "Approve it" (option text: design rules and build steps from this design, including the small read-only server addition).
- "you build it" (Claude builds specs 100-119). Then: "alos mak eit look good te see full transcript button" (spec 111).
- On the transcript: "make it a sepertae scetion not like a button".

## Interview recording (2026-12-17), verbatim from chat

- "how muhc time it will take to store the studet and intevriew audio for ecah studet wiht thrie trnascript"
- "alos teacher able to hear each interview audio"
- "and where would you stire it the audios ?" Answer given: private Cloudinary files, references in Postgres, 90 days suggested. The question "Is 90 days okay?" was not answered.
- "use the plan proejct skill to impment this fetaure into this dont live it first do it locally"

Not asked: no new design round, because the player is one bar inside an approved page.

## Continue after a lost connection (2026-12-17), verbatim from chat

- "add a one more feature which is if studnet gets disconnected due to internet issues he should be able to continue the interview form where he left and alos there should be a limit so plan thus feature using plan projects kisll how to impment it"
- Offline time in one interview, all disconnections together? First answer: "i dont undertsand this what it means and how it works". Asked again with an example: **5 minutes**.
- How many times can a student come back? **3 times.** Drops of a few seconds do not count.
- Should the clock stop while offline? **Yes, stop it.**
- What happens at the limit? **Mark it and warn the teacher.** Marked as incomplete; the teacher can give a retake.

Chosen by the planner, not by the user: "a few seconds" means under 30 seconds; a lost connection is noticed within 20 seconds. The planned 60 connections for one network were rejected by the user: "rmeve this limittaion".

## A more conversational examiner (2026-12-17), verbatim from chat

- "Now tell me i wnat to make the inetrview more conversational mnaing if studnet syas i dont udnertand your quetsion it simplifies the question and go step by step alos currently it sometimes ask 2-3 things at one time it shouldnt do that it should ask one by one if the things he aksing are small things then we can ask them in oen quetsion alos when ai ask a quetsion give some time for studnet to think so he can asnwer the quetsion and alos it shoudlbt be too long and alos thw quetions ai aksing please make it use eays english alos the itevriew can go to 15 mnutes if there are soem things ai need to quetsio for studnet regaridg  topi etc"
- "i wnat the intevriew to felel more converstaional and use easy english and speak a litle bt slow"
- "alos add random ness menaing the goal is to chekc cncept of a topic so ther ecan be differnent varioation of questios to tets the knwolede of that topic"
- How long to stay quiet so the student can think? "current impmentation is correct"
- How many times should the AI make a question simpler? **3 steps.**
- Should asking for a simpler question change the marks? "look the goal is to tets stdnet conecept not answer quetsion so when i said simpler quetsions i meanst smae quetsion but easy working and maybe an example for him to undetand thwe qutsion not an easy quetsion"
- Practice interviews with the OpenAI key? **No, only free checks.**

Read by the planner: the third step was offered as "the easiest question on the topic", but the answer about marks rules that out, so step 3 is the same question in small parts. "It shouldn't be too long" is taken as the questions. Chosen by the planner: 16 words, speed 0.9, five first questions.

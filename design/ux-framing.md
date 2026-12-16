# UX framing (product-designer pass, 2026-12-10)

Written before any pixels this round. The two rejected directions were styled before the product was framed.

## Who, where, what they need

**Teacher (professor).** At a desk in daylight, between classes; opens Viva a few times a week for minutes at a time.
Does nothing to set up beyond the upload. Their real questions, in the order they ask them:
1. "Is it running? Who still hasn't done it?" (status)
2. "Did the class get it? What do I need to re-teach?" (topics across the class)
3. "Who is struggling, and is the AI's judgement fair?" (individual reports, with proof)
4. "Give me the marks." (export, occasional override)

**Student.** Laptop or phone, often at home, nervous. Uses Viva once per assignment. Needs:
1. "When is it and what do I do?" (slot, setup check)
2. "What will it be like?" Crucially: being asked "why?" or "what if?" is normal, not a sign they're failing.
3. A calm conversation with no surprises: clear whose turn it is, no scary timer, no right/wrong feedback mid-interview.

## Principles
1. **Attention first.** Every teacher page opens with what needs action, not with statistics.
2. **Topics are the unit**, not questions. The class view leads with "how each topic was understood" and the most
   common mistake per topic, because that is what a teacher acts on (re-teach).
3. **Show the dig.** The AI's value is probing. A report shows the trail per topic: what was asked, what the student
   said, how the AI probed, and where understanding broke. Proof (exact quotes) beats a summary.
4. **Colour means something or it isn't there.** Ink and grey for everything. One blue for actions, selection and
   "understood". Light blue for "partly". Red only for "not understood" and problems. Nothing else.
5. **Trust through transparency.** The teacher can always see the basis: the topic guide from the PDF, and each mark's
   evidence. Low-confidence marks are flagged for a glance, never hidden.
6. **Calm student side.** One thing on screen at a time. Time shown as "about N minutes left" only near the end.

## Information architecture
Teacher: Assignments (home, attention list + table) → Assignment (class view: topics, scores, students) →
Student report · Topics (the judging basis) · New assignment.
Student: My interviews → Setup + join → Live → Done.

## Screens this round
| Screen | File | Job |
| --- | --- | --- |
| Assignments (teacher home) | `home.html` | What needs attention; every assignment at a glance |
| New assignment | `create.html` | Upload + dates, nothing else |
| Assignment (class view) | `results.html` | Topics understood across the class, scores, students |
| Student report | `report.html` | Score, weakest topics with the probing trail and quotes, override |
| Topics (judging basis) | `plan.html` | What every student is judged against, from the PDF |
| My interview (student) | `my-interview.html` | Slot, what to expect, setup check |
| Live interview | `live.html` | The conversation |
| States | `states.html` | Preparing, unreadable PDF, empty, marking, flagged, mic blocked, missed, leave, done |

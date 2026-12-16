# v3: polish (round 5, 2026-12-15)

Copy of v2, reviewed at 1440 and 390, then fixed.

## Changed
- Font is now Schibsted Grotesk. The impeccable detector lists Instrument Sans as overused on AI-made sites, which was the user's complaint. Proportional figures everywhere: its tabular figures space out "6.5" and "11:59".
- Live: question and answer start at the same height. Long questions (over 110 characters) use a smaller size. The time cue sits under the question. The phone header no longer wraps, and text no longer runs off the right edge.
- Verdict bars use the same marks as the key: filled, half, outline.
- Rejoin shows its own facts (time left to rejoin, answers saved), not the length and attempts.
- Phones: 44px controls, page actions share one row, notices and invite field stack, sign-in goes straight to the form.
- Contrast of the selected sidebar count, landmark names and heading order.

## Checked
- axe: 18 screens and states at 1440 and 390. Nothing left except the preview bar, which is not part of the product.
- No sideways scroll on the checked screens at 1440, 1366, 1024 (main pages), 390 and 320. A 240-character question fits at 1366x650 and 390x664, and scrolls inside its half at 320x568.
- Get ready steps, turn change, change mark form and account menu work.

## Detector findings left
- Pulsing dots: they only show while the examiner is thinking.
- "Hamza" repeated in the report: it labels each quote.
- Flush borders in the numbers row, and histogram label contrast: false positives. Text is inset 20px, and the labels sit above the bars on white.

## For the specs
- Start interview needs a working microphone. The prototype shows it already allowed.
- "Took 7 min", length and rejoin time use existing fields (`durationSec`, `estimatedDurationSec`, `rejoinUntil`).
- The invite field accepts a full `/join/...` link or the code and opens the existing join page.
- The preview bar and its height rule in `styles.css` are prototype only.
- Not drawn: Topics, Students, create class, sign up, choose role. They reuse the patterns here.

## Second pass (2026-12-15), after user feedback
User: "better than before, but a teacher can have multiple courses, each with many students and many assignments. The sidebar looks unfinished. Add charts." Then: "I don't like the student home page, it looks very simple, maybe add some graphs. Also improve the sidebar."

- One sidebar for both roles: every course listed, the open one expanded to Overview, Assignments and Students. Phones get a course menu and tabs. This replaces v1's student pages without a sidebar.
- New teacher pages: All courses, Assignments, Students (marks grid). One course opens on an overview with charts.
- Student home: next interview, progress by course, deadline timeline, interview length, all interviews with a filter. New page per course. No marks are shown.
- Roll numbers removed: the server always sends `roll: null`.

| Chart | Data | Source today |
| --- | --- | --- |
| Interviews taken, interviews each day | `students[].takenAt` | class view, one request per assignment |
| Marks by assignment | `median`, `distribution` | teacher home and class view |
| Who took it | `taken`, `missed`, `participants` | teacher home |
| Hardest topics | `topics[].notUnderstood` / interviewed | class view |
| Students to help, marks grid, trend, marks in this course | one student's marks across assignments | **Missing.** `StudentRow` has no user id that matches the roster |
| Mark within the class | `distribution` | class view |
| Student progress, timeline, length | `state`, `closesAt`, `durationSec` | `GET /student/viva` |

Server work to plan: one read-only course summary for the teacher (students by user id, marks per assignment, topic totals, interviews per day). No migration. The other charts could use existing requests, but one per assignment gets slow for a teacher with many courses.

The middle half of the class is worked out from whole-mark counts, so it is approximate.
Chart colours: the validator passes colour-blind separation. It fails the brand blue on lightness (darker than its band) and warns on amber contrast. Both accepted: every segment has a number or a legend, and shapes differ.
Trend lines use a scale of 2 to 10, with a grey line at 5. Chart motion: none. Tooltips open on hover and focus. The app needs a table view for each chart.

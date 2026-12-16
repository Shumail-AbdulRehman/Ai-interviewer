> HISTORICAL ARCHIVE — superseded by the oral-assessment refactor on 2026-09-26. This file describes the previous product, not current requirements. Original relative links were written for the repository root.

# AI Interviewer — classroom workspace redesign

Date: 2026-09-24. Status: approved direction for the next implementation; not implemented or visually verified.

Read this with [UI_REDESIGN_IMPLEMENTATION_PLAN.md](UI_REDESIGN_IMPLEMENTATION_PLAN.md).
This replaces the previous mineral/teal/sidebar UI specification, archived at
[docs/archive/DESIGN_2026-09-24_pre_redesign.md](docs/archive/DESIGN_2026-09-24_pre_redesign.md).
PRODUCT.md remains authoritative for assessment rules and access permissions.
IMPLEMENTATION_PLAN.md remains authoritative for backend behavior. Where either older
plan prescribes visual styling, navigation composition, or primitive ownership that
conflicts with this document, this document and the new UI plan take precedence.

## 1. Design intent: an academic working document

Build a recognizable teaching and assessment workspace. Teachers should feel that
classrooms are organized registers, assignments are authored documents, and reviews
are evidence dossiers. Students should feel that they are submitting coursework and
having a focused oral interview. These tasks require three different compositions,
held together by typography, spacing, navigation, and controls.

The visual signature is a paper-colored workspace, ink-colored text, a restrained
oxblood action color, readable serif document titles, and precise sans-serif controls.
Use course codes as useful identifiers, numbered rubric sections as navigation, and
message references as evidence links. These are real product objects, not decoration.

Preserve the name **AI Interviewer**. Use a typographic wordmark. Remove the current
rounded square containing “AI”; do not replace it with a robot, sparkle, graduation
cap, waveform, or an invented university crest. A small typographic “ai” favicon may
be drawn as an SVG asset. The visible product wordmark always spells the name out.

Distinctiveness comes from the composition and information hierarchy. A font swap
and recolored cards do not satisfy this brief. A screen must show what the user is
working on, what state it is in, and the next useful action within its first viewport.

### Visual exclusions

- No gradient backgrounds, glass panels, glow, decorative noise, stock photography,
  generated illustrations, fake waveforms, AI orbs, or decorative dashboard charts.
- No repeated eyebrow/title/description/card-grid template across every route.
- No giant greeting banners or KPI card rows. Counts belong beside the item counted.
- No pill-shaped primary buttons, floating ornamental badges, or multicolor course cards.
- No border plus shadow on routine sections. Use a divider or spacing; a paper surface
  is justified for a document or table, not every paragraph inside it.
- No nested panel wrappers around the rubric, evidence list, and each evidence item.
- No fake activity feeds, invented due dates, grades, elapsed percentages, testimonials,
  avatar portraits, or “reviewed” states unsupported by the backend.
- No aesthetic rewrite of the voice protocol, role permissions, or attempt lifecycle.
- No marketing animations, scroll hijacking, entrance staggering of working data,
  or typography animation. Screen changes must feel immediate.

## 2. System tokens

These are implementation values, not a request to invent another palette.
Verify every actual foreground/background pairing before release. If a pairing fails
the contrast target, change its central token and recheck all usages.

| CSS token | Value | Role |
|---|---|---|
| `--ui-canvas` | `#F4F3F0` | Entire page canvas |
| `--ui-paper` | `#FFFFFF` | Main document/table surface, floating controls |
| `--ui-subtle` | `#ECEAE6` | Muted grouping and disabled surface |
| `--ui-ink` | `#222320` | Main text |
| `--ui-secondary` | `#575953` | Supporting text |
| `--ui-muted` | `#686B64` | Dates and secondary metadata |
| `--ui-rule` | `#D8D9D2` | Decorative separators; never sole control boundary |
| `--ui-control-border` | `#85897F` | Input outlines and control boundaries |
| `--ui-accent` | `#783849` | Primary action, active tab and useful links |
| `--ui-accent-hover` | `#602737` | Primary hover/pressed state |
| `--ui-accent-soft` | `#F3E8EC` | Selected option/evidence target surface |
| `--ui-on-accent` | `#FFFFFF` | Filled button text |
| `--ui-success` | `#356147` | Saved/completed/approved text |
| `--ui-success-soft` | `#EBF2ED` | Compact success indicator background |
| `--ui-warning` | `#77551E` | Attention or approaching deadline text |
| `--ui-warning-soft` | `#F7F0DF` | Attention background |
| `--ui-danger` | `#A3312D` | Failed/destructive text |
| `--ui-danger-soft` | `#F9ECEA` | Error background |
| `--ui-focus` | `#315FA0` | Keyboard focus only; intentionally distinct from selection |

Use accent for actions and current selection. Destructive actions use the danger
token and explicit wording. Do not use the oxblood accent to imply failure.
Semantic state color always has a readable text label and, where useful, a small icon.
Most of the interface remains canvas, paper, and ink.

### Typography

- Self-host **Source Sans 3** for English interface text, weights 400/500/600/700.
- Self-host **Source Serif 4** at weight 500 for page/document titles only.
- Preserve bundled **Noto Sans Arabic** for Urdu, with a system fallback. Urdu-heavy
  headings and all interview speech text use sans/Arabic rather than the Latin serif.
- Add packages `@fontsource-variable/source-sans-3` and
  `@fontsource-variable/source-serif-4`; keep Noto Sans Arabic. Use `font-display: swap`.
  Import only necessary subsets/weights; audit emitted font files. Remove Geist only
  after all active consumers have migrated.
- Page title: 32px/40px serif, 500; mobile 28px/36px. At most two lines in the normal
  fixture; longer real titles wrap naturally without hiding content.
- Section title: 20px/28px sans, 600. Row title: 16px/24px sans, 600.
- Body/form values: 16px/24px. Table cells/buttons/labels: 14px/20px.
- Metadata: 13px/18px; nothing actionable smaller than 14px. No tiny uppercase eyebrows.
- Interview question: 26px/40px sans, 500 on desktop; 22px/34px on mobile. Mixed Urdu
  uses line-height 1.8 and no tracking override. Keep answer text at least 16px.
- Use tabular numerals for deadlines, attempt numbers, counts, and the timer.
- Keep prose at 60–70ch; question text at about 48ch. No display type inside data tables.
- Use `dir="auto"` on individual user-authored text blocks and `bdi` around filenames,
  emails, course codes, and technical fragments where needed. Navigation stays LTR.

### Geometry and motion

- Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64px.
- Radius: 4px for small state labels; 6px for inputs/buttons; 8px for actual paper
  workspaces; 12px for dialogs. Lists themselves need no rounded outer box.
- Desktop top navigation: 64px tall; mobile 56px. Content width: 1200px normally,
  1320px for review/results, 760px for document forms, 840px for the interview.
- Page gutters: 40px at >=1280px, 24px at 768–1279px, 16px below 768px.
- Header to content: 28–32px. Between major document sections: 32px.
- Buttons and input/select controls: 44px minimum height. Dense desktop table links
  may look smaller but retain a 44px hit target without overlapping neighbors.
- Rows: normally 64–76px; classroom directory rows 88px. Rows grow for wrapping.
- Use document scrolling. Avoid simultaneous independent scroll panes except a
  named overflowing table region. Never fix the whole document to a viewport height.
- `min-height: 100dvh`; account for mobile safe-area insets on sticky controls.
- Hover/focus color transitions: 120–160ms. Dialog opacity: <=150ms. No translate/scale
  on table rows or text links. Disable nonessential motion with reduced-motion.
- Shadows only on menus/dialogs: `0 8px 28px rgb(34 35 32 / 12%)`.
- Z-index tokens: base 0, sticky 10, menu 30, scrim 40, dialog 50, toast 60.

## 3. Navigation and composition

Replace the permanent 232px sidebar. It currently spends a full column on only two
global destinations. Use a 64px top bar with the wordmark left, the actual role-specific
navigation alongside it, and a role/account menu right.

Teacher: “Classrooms” links to `/`; creating a classroom is an action in that page,
not a permanent navigation destination. Student: “Overview” links to `/`, and
“Assignments” links to `/student/assignments`. Do not add dead Inbox, Analytics,
Settings, or Calendar destinations. Account menu shows email, role, and existing sign out.

Inside teacher classroom pages, show the classroom title followed by local links
“Assignments” and “Students”. These resolve to existing overview/roster routes.
Editor/review pages use short breadcrumbs and a route-specific workspace. Active
links use a quiet underline, readable weight difference, and `aria-current`.

Below 768px: wordmark + named menu button. Open an accessible dialog/drawer containing
the same links and account actions. Trap focus, make the background inert, support
Escape, restore focus, and close on navigation. Do not implement a bottom tab bar.

Interview routes retain the focus layout without global navigation. Before starting,
a visible “Back to assignment” link is safe. During the active session, exiting uses
the existing incomplete-attempt confirmation; do not add a pause button.

### Screen composition A: teacher classroom directory

```text
AI Interviewer     Classrooms                              Teacher · Account
────────────────────────────────────────────────────────────────────────────
Classrooms                                              [Create classroom]
Your teaching spaces and assignment interviews.

Course          Classroom                         Students   Assignments
────────────────────────────────────────────────────────────────────────────
SE-301          Software engineering lab           28         4          →
                3 join requests waiting →
────────────────────────────────────────────────────────────────────────────
CS-214          Data structures                    31         2          →
────────────────────────────────────────────────────────────────────────────
```

Use one register, no collection of cards. Counts are existing API values; absent
counts show “—”, not zero. A row has a title link and a separate requests link; do
not wrap nested interactive controls in one giant anchor. Small datasets should
look intentional through restrained content width and spacing, not filler graphics.

### Screen composition B: assignment authoring

```text
Classrooms / Software engineering lab / New assignment
Assignment details                                 Unsaved changes
────────────────────────────────────────────────────────────────────────────
1  Details          Title
2  Materials        [Library service API                         ]
3  Rubric           Instructions
4  Schedule         [                                             ]
5  Review           [                                             ]
                    Interview language [Urdu with English terms v]
────────────────────────────────────────────────────────────────────────────
[Back]                                          [Save draft] [Continue]
```

At >=1024px use a 180px local step index + 32px gap + flexible document column.
Below that use a horizontal, scrollable numbered step list with the current step
visible; the page itself must not scroll sideways. Keep forms in a single main
column. Footer actions are sticky only if they do not obscure focused content.

The rubric is a numbered document. Each objective has a heading and summary row;
expand to edit label, description, weight, required evidence, required flag, and
three evidence levels. Use labeled stacked fields or a clear evidence matrix at
wide widths. Never wrap each field in its own card. Repeated sections are separated
by rules. Render one objective expanded initially and preserve expansion while typing.
An objective has one stable ID even if its label changes.

### Screen composition C: teacher evidence review

```text
Classrooms / Library service API / Results
Ayesha Khan                                    Attempt 2 · Primary
Completed · Submitted solution v3               [Attempt actions v]
────────────────────────────────────────────────────────────────────────────
Understanding review                       │ Interview transcript
Overall level: Partial understanding       │ Interviewer · 01
Confidence: Medium                         │ Why did you choose ...?
                                           │
1. Error handling                          │ Student · 02
Partial evidence                           │ ... answer text ...
Explains validation; ...                   │
Evidence: [Answer 02] [Answer 06]            │ [evidence target highlight]
────────────────────────────────────────── │
2. Testing                                 │ ...
No supporting answer                       │
                                           │
Solution files [Show 2 files]               │
```

At >=1100px: 380px findings column + 32px gap + flexible transcript with at least
480px. One vertical rule, no two chunky shadowed cards. The transcript uses role,
sequence, timestamp, and paragraphs; never chat bubbles or decorative avatars.
Below 1100px use accessible “Review / Transcript / Files” tabs. Clicking a reference
switches to Transcript, focuses the exact message, and marks it with accent-soft.
Provide “Back to finding” to restore focus and context. Respect reduced motion.
No numeric grade, grade gauge, editable teacher note, or review-complete toggle unless
an actual persisted contract exists. This redesign does not create those contracts.

### Screen composition D: focused interview

```text
Library service API                          09:42 remaining   [End interview]
────────────────────────────────────────────────────────────────────────────
Interviewer speaking · Microphone off

Why did you separate validation from the request handler
in your submitted solution?

────────────────────────────────────────────────────────────────────────────
Latest saved answer
I used a separate validator because ...

                                            [Finish answer]
Microphone: Headset                          Available while you are speaking
```

The question is the focal point, typeset directly in the reading area. No enclosing
white question card and separate answer card stack. The status uses plain words;
only the actual mic level animates, in a small horizontal meter beside its label.
The meter must be zero/inactive while the microphone is disabled.

Use a flex column with natural overflow; keep controls visible at 1366×768 for the
normal question fixture. Long questions, browser zoom, and mobile keyboards scroll
instead of clipping content. Timer is quiet and never pulses; announce a useful
threshold once rather than every second. Do not calculate a percentage completed.

## 4. Route-by-route specification

### Authentication, onboarding, and invitations

- `/login`, `/signup`: use an `AuthLayout` with typographic identity above a 400px
  form. At >=1024px allow a simple left text column (max 320px) explaining “Assignment
  interviews, grounded in your work.” and three short workflow lines: submit work,
  explain decisions, teacher reviews evidence. It is actual explanatory copy, not
  a testimonial or faux dashboard. Hide that extra copy on small screens.
- Form sits directly on paper/canvas with a rule, not a floating shadow card. Preserve
  email/password/OAuth and role query/return URL logic. Use appropriate autocomplete.
- One primary sign-in button, bordered Google action, and simple account links.
  Do not show password reset or privacy links unless their destinations are implemented.
- `/onboarding`: two accessible radio choices in a vertical list, “Student” and
  “Teacher”, with one sentence of role consequences. Continue stays disabled until a
  choice is made. This is role confirmation, not a switchable role picker in navigation.
- `/join/:classCode`: classroom identity followed by request form or state notice.
  Pending is “Request sent. Your teacher needs to approve it.” Already-member links
  to permitted assignments. Invalid/expired links explain recovery. Preserve the
  invitation through auth and never display internal code hashes.

### Teacher classrooms and roster

- `/` teacher: directory shown above. Empty state is a heading, one explanatory line,
  and “Create classroom”. No imaginary student figures or chart silhouette.
- `/classrooms/new`: single 640px form with existing fields and validation. Visible
  timezone is a labeled choice. Clear create/cancel actions; preserve typed values
  after errors. Do not introduce semester or institution fields without a contract.
- `/classrooms/:id`: course code, classroom title, description, then local navigation.
  Assignments form the main register: title, state, due date, contextual action. Draft
  goes to edit; published goes to results with a secondary read-only detail link.
  Inviting students is a compact secondary disclosure, not the biggest panel.
- Invite generation must say “Generate new invite link” when it invalidates the old
  link. After generation, show the real link in a selectable read-only input, copy
  action, and inline copy result. Never imply that an old full link can be recovered
  from `joinCodeLast4`.
- `/classrooms/:id/roster`: local Students link active; join requests appear before
  active students when nonempty. Use compact request rows with Approve/Reject, then
  semantic roster rows with name, email, joined date, and an action menu. Surface
  remove only in the row menu and confirmation. Do not promise bulk approval/export.
  Show server pagination; never label a current-page count as whole-class total.

### Teacher assignment editor

Preserve the existing five steps and server review/publication gates.

1. Details: title, instructions, language. Put explanations below their corresponding
   fields. Required fields say required; never rely on placeholder text as a label.
2. Materials: a compact PDF picker and file rows with extraction result if returned.
   Explain that changing materials clears rubric review. No fake extraction percentage.
3. Rubric: numbered objectives and evidence criteria as described above. “Generate
   draft rubric” is a secondary action with clear loading text. Editing the generated
   result is the main task. Regeneration requires a destructive-change confirmation.
   Show errors at the incomplete objective; keep partially edited content in memory.
   The current API rejects a partial populated blueprint: do not display “Saved”
   until the canonical blueprint was accepted. No auto-save claim.
4. Schedule: opening/due date-time, visible classroom timezone, target and maximum
   interview duration. Display a readable schedule sentence from validated values.
   Reuse `classroomTime.ts`; never substitute browser timezone for classroom timezone.
5. Review: readable summary with “Edit” links to actual steps, active student count,
   material list, rubric-review state, and explicit publication consequences. List
   blocking issues beside Publish; each issue moves to the relevant field/step.
   Rubric approval and publishing remain separate server actions.

“Save draft” is secondary; Continue/Publish is primary when available. Save state sits
near the title: Unsaved changes / Saving… / Saved / Save failed. Published/closed
assignments render read-only controls or document text; no nonfunctional clone button.

### Teacher results and attempt review

- `/assignments/:id/results`: assignment title, classroom breadcrumb, counts as inline
  text. One toolbar contains search and two labeled filters. Preserve URL search/page/
  interview/evaluation filters. Use only the actual allowed server values.
- Desktop semantic table: Student / Solution / Interview / Evaluation / Action.
  “No attempt” is plain text. Mobile rows become labeled definition lists with a clear
  Review link. Do not turn the mobile version into giant cards.
- Make selected primary vs latest attempt explicit. If the row has a primary attempt,
  default its review link to that attempt; otherwise use the latest attempt. A separate
  attempt selector/list exposes all returned attempts with status and primary label.
- The server filters participants by ANY matching attempt. State “Filters match any
  attempt” beside filters; show which attempt supplies each displayed status. Do not
  silently imply the selected attempt is the one that matched all filters.
- `/attempts/:id`: composition C. Findings use objective labels from the attempt's
  frozen blueprint, not the current assignment or raw database IDs. See API task.
  Confidence is text, never a colored percentage or approval seal.
- Preserve links to saved student evidence only. Empty evidence says “No supporting
  answer recorded.” A failed evaluation leaves transcript/files usable.
- Primary selection, retake, and retry use their existing APIs. Retake form shows the
  actual chosen closing time, timezone, and consequence. No hidden timezone changes.
- Queued/processing status offers refresh or bounded polling. Failed offers retry;
  repeated clicks cannot enqueue duplicate UI requests. Completion never implies a grade.

### Student overview, assignment directory, detail, and submission

- `/` student: “Your coursework” with the next actionable assignment section from the
  existing student assignments endpoint, followed by classroom rows. Order in-progress,
  available interview/retake, solution needed, upcoming, completed/closed. Use real
  dates and data; a zero-work view explains joining via the teacher's link.
- `/student/assignments`: a course-grouped task list. Each row shows title, course,
  status, explicit date, and one action. Completed/closed entries follow active items
  behind a labeled disclosure or filter. Search/filter may be local only because
  this endpoint returns the full list; label this behavior in implementation notes.
- `/student/assignments/:id`: assignment as a document. Title + compact deadline and
  duration metadata; instructions and materials on the left; 272px next-step column
  at >=1024px. Below that, next action appears before long instructions.
- A three-step “Solution / Audio check / Interview” list explains the sequence using
  actual server state. It is not an estimated progress percentage.
- Submitted + interviews disabled: “Solution submitted”, then “Interviews are
  temporarily unavailable. Your solution is saved; you do not need to upload it again.”
  Never simultaneously show “Ready to interview” or an enabled start button.
- In progress + resumable: Resume interview, including rollback mode if server permits
  resumption. Completed: neutral confirmation. Closed: visible date and next step.
- `/student/assignments/:id/submission`: one document containing file rows, optional
  repository link, and submission action. Keep the picker modest. Drag-and-drop is
  optional and must call the same validation/upload path as the keyboard picker.
- Display 3 files maximum, 10 MB per file, 25 MB total. Show real upload progress; after
  upload reaches 100% but before server completion, use “Processing uploaded files…”.
  Never leave “100% uploading” as a misleading finished state.
- Show Uploaded draft / Submitted / Locked from the real submission state. Editing
  files or repository can require resubmission; show that consequence beside actions.
  Locked keeps downloads usable and explains that the interview has frozen the solution.
- Confirm removal with a file-specific dialog. Validate server conflict responses and
  preserve editable values until the user chooses to reload.

### Audio check, active interview, and completion

- `/student/interviews/preflight?assignmentId=…`: a real route convention using the
  existing `:attemptId` path. Show assignment identity, expected duration, then two
  numbered rows: Microphone and Speaker. Device selection belongs in those rows.
- Microphone check shows actual input level and the existing calibrated/detected state.
  Speaker check plays the existing test tone and requires “I heard it”. Start becomes
  available only after the existing checks pass. No attempt is consumed by preflight.
- Active `/student/interviews/:attemptId`: composition D. Preserve current text arriving
  before synthesized audio. Render that text immediately without unmuting the mic.
- Latest answer means the latest completed transcription in the current session; do
  not claim unsent audio is saved. Never add stored transcript/history for students.
- Completion: a simple receipt-like document with assignment title, confirmed interview
  submission, and “Your teacher can review your interview.” No confetti, score, praise,
  trophy, download-recording control, or fake completion timestamp.
- Terminated/expired/technical failure: distinguish those states using server facts.
  Offer only valid resume/new reservation/return actions. Never show a Resume action
  after the resume deadline or hide a still-valid server-authorized resume.

### Utility screens

Use the same typography, width, button system, and navigation context for auth callback,
role mismatch, missing page, loading failure, and offline states. Show recovery actions
that actually exist. A route-loading skeleton resembles the destination's geometry.
No skeleton animation is required under reduced-motion. Keep useful stale content when
an ordinary background refresh fails; do not replace it with a full-page error.

## 5. Voice state presentation contract

| Existing hook state | Visible message | Mic presentation | Main available action |
|---|---|---|---|
| PREFLIGHT / READY | Audio check / Ready to start when all checks pass | Real test input only | Check / Start |
| CONNECTING | Connecting to your interview… | Off | Wait; recovery on actual failure |
| THINKING | Preparing the next question… | Off | No finish-answer action |
| AI_SPEAKING | Interviewer speaking | Off | Playback retry only if failed |
| LISTENING | Your turn. Take a moment, then answer. | On, real meter | End interview in secondary position |
| USER_SPEAKING | Listening to your answer | On, real meter | Finish answer |
| RECONNECTING | Connection interrupted. Previously saved answers are preserved. | Off | Resume if valid |
| COMPLETING | Saving your interview… | Off | Wait; bounded status recovery |
| COMPLETED | Your interview was submitted | Off | Back to assignments |
| ENDED | Interview ended | Off | Back to assignment |

The current THINKING state combines transcription, question generation, persistence,
and synthesis. Without new server phase events, do not fabricate a timed sequence
of “Transcribing / Thinking / Speaking” statuses. After 8 seconds in the same pending
state, optional help can say “This is taking longer than usual. Keep this page open.”
The timer measures waiting, not remaining work. Reset it on state/session changes.
Never auto-reconnect, consume a new attempt, unmute, or mark complete to make the UI
appear faster. A separate future backend performance task can stream audio; this UI
redesign preserves the existing protocol.

## 6. Accessibility, resilience, and content rules

- Target WCAG 2.2 AA and verify in the browser; do not claim certification from this plan.
  Check normal text contrast >=4.5:1, large text >=3:1, and meaningful control/focus
  boundaries >=3:1 on their rendered backgrounds.
- One main landmark and one primary heading per page. Provide skip-to-content. Route
  changes update document title and focus the page heading except during the live
  interview, where state updates preserve focus.
- Use native form controls where sufficient. Native table semantics for tabular data.
  No clickable divs, nested links, or icon-only actions without accessible names.
- Input errors use `aria-invalid` and `aria-describedby`. Error summary links to fields.
  Reserve space for async status where possible to reduce layout shift.
- Confirmation dialogs trap/restore focus, prevent background interaction, and support
  keyboard dismissal appropriately. The early-end dialog defaults to Keep interviewing.
- Preserve browser `beforeunload` protection for unsaved drafts. Replace application
  click confirmations with accessible dialogs and cover back/forward navigation with
  a router-compatible strategy; do not assume the current BrowserRouter supports a
  blocking hook without configuration changes.
- Do not announce mic level or countdown every frame/second. Use polite status for
  meaningful changes, alert for actionable failures, and no repetitive live regions.
- Mixed-script fixture: “میں نے validation کو middleware میں رکھا تاکہ API errors واضح ہوں۔”
  Test text selection, wrapping, punctuation, and long English identifiers inside it.
- Dates include a clear timezone where a decision depends on it. Do not silently mix
  a classroom schedule, browser-local datetime input, and UTC labels.
- User names, filenames, titles, and emails can wrap. Truncation requires an accessible
  full value. Do not depend on hover-only tooltips to reveal critical mobile content.
- Do not expose HTTP codes, migration flags, provider names, database IDs, or model
  names in ordinary student flows. Diagnostics remain in developer tools/logs.

## 7. Visual acceptance fixtures

Use synthetic data only in test fixtures, not production fallback arrays.

| Fixture | Required content |
|---|---|
| Teacher directory | 3 classrooms, one long title, one missing course code, pending requests |
| Classroom | 1 draft + 2 published assignments, no invitation link until generated |
| Roster | pending + rejected request feedback + long email + second results page |
| Rubric editor | 6 objectives, one incomplete evidence band, duplicate-ID rejection |
| Results | no attempt, multiple attempts, primary differs from latest, failed evaluation |
| Review | 24 messages, Urdu/English answers, sparse evidence, 2 snapshot files |
| Student list | 8 assignments across 3 courses, all main lifecycle statuses |
| Submission | 0/1/3 files, long filename, upload processing, conflict, locked version |
| Interview | short and 500-character questions, slow synthesis, playback failure, reconnect |
| Empty account | no classrooms or assignments, no fabricated counters/activity |

Capture populated and critical state views at 1440×900, 1366×768, 1024×768,
768×1024, and 390×844. Use 360×800 and 200% zoom for stress checks. The representative
screens are directory, rubric editor, evidence review, student assignment detail,
preflight, and active interview. Inspect actual screenshots, not only source code.
An implementer must attach a short visual review explaining remaining defects and
changes between first and final captures. A passing build alone is not completion.

# AI Interviewer: UI Implementation Specification

Date: 2026-09-24. Status: target design for implementation, not a description of
completed screens. Read PRODUCT.md and IMPLEMENTATION_PLAN.md first. The user
asked the planning agent to choose the direction. No additional visual approval
round is needed to begin implementing this specification.

## 1. Direction and scope

Build a calm, polished teaching workspace with light mineral surfaces, dark ink
text, and a restrained deep-teal action color. Preserve the product name **AI
Interviewer**. The interface should feel coherent across authentication, classroom
management, submission, interviewing, and teacher review.

Physical scene: a teacher scans a class roster on a laptop in a bright classroom,
while a student prepares a spoken assessment on a small laptop at home. Light
surfaces and strong text contrast support both. The interview room uses the same
light theme with fewer surrounding controls to reduce distraction.

This is a product interface. Favor task clarity, aligned rows, readable forms,
and stable layouts. Use a restrained color strategy: the accent identifies primary
actions, selection, and focus. It should occupy roughly ten percent or less of
most screens. This extends the existing teal direction instead of introducing a
new brand. No external reference product is a dependency.

The deliverable is production interface code. These written layouts are the
design reference; bitmap mockups are optional during implementation, not a reason
to delay working screens. Verify the actual browser rendering at the specified
viewports before declaring UI work complete.

## 2. Component and styling ownership

- Keep React, Vite, React Router, Chakra UI, Tailwind, React Hook Form, Axios, and
  TanStack Query already installed. Do not migrate frameworks.
- Use Chakra for accessible interactive primitives, including dialog, menu,
  field, select, tabs, tooltip, and toast behavior. Wrap them in local components
  so pages do not independently invent styling.
- Use Tailwind for layout, spacing, responsive composition, and text placement.
- Put shared colors and measurements in CSS custom properties in
  `client/src/index.css`; map the Chakra theme to the same values through
  `client/src/theme.ts`. Maintain the existing CSS layer ordering.
- Do not combine Chakra, Base UI, and shadcn implementations of the same control.
  Remove unused Base UI/shadcn imports and dependencies only after an import audit.
- Use one outline icon family from the existing `react-icons` dependency. Default
  to Feather (`react-icons/fi`), 18px in controls and 20px in navigation. Every
  icon-only action needs an accessible name and tooltip when useful.
- Do not use platform implementation messages in visible UI. Replace the current
  student interview placeholder with meaningful availability or recovery copy.

## 3. Design tokens

These are starting values with named roles. Measure contrast in the rendered UI;
adjust a token centrally if a required contrast pair fails.

| Token | Value | Use |
|---|---|---|
| `--surface-page` | `oklch(0.976 0.006 175)` | Application background |
| `--surface-panel` | `oklch(0.993 0.003 175)` | Forms, tables, main workspace |
| `--surface-subtle` | `oklch(0.953 0.008 175)` | Sidebar, subdued areas |
| `--surface-selected` | `oklch(0.928 0.025 175)` | Active navigation, selected row |
| `--text-primary` | `oklch(0.235 0.014 175)` | Headings, important values |
| `--text-secondary` | `oklch(0.435 0.015 175)` | Supporting body text |
| `--text-muted` | `oklch(0.49 0.012 175)` | Metadata, never essential low-contrast text |
| `--border-subtle` | `oklch(0.865 0.01 175)` | Dividers and panel outlines |
| `--border-control` | `oklch(0.60 0.016 175)` | Inputs and required control boundaries |
| `--action-primary` | `oklch(0.425 0.075 180)` | Primary button fill and key links |
| `--action-hover` | `oklch(0.365 0.069 180)` | Primary hover/pressed surface |
| `--on-action` | `oklch(0.99 0.004 175)` | Text on primary buttons |
| `--focus-ring` | `oklch(0.46 0.09 180)` | Visible keyboard focus |
| `--success-text` | `oklch(0.385 0.08 150)` | Completed/approved labels |
| `--success-surface` | `oklch(0.951 0.021 150)` | Success badge background |
| `--warning-text` | `oklch(0.425 0.09 65)` | Deadline/attention labels |
| `--warning-surface` | `oklch(0.963 0.033 85)` | Warning background |
| `--danger-text` | `oklch(0.425 0.135 28)` | Errors and destructive actions |
| `--danger-surface` | `oklch(0.961 0.018 28)` | Error background |

Typography:

- Keep locally bundled Geist Variable for Latin UI. Use a self-hosted licensed
  Noto Sans Arabic font for Urdu glyphs; fetch at build/setup time, not from a
  third-party font service on every page load. Keep a system sans fallback.
- Body: 16px/24px; secondary labels: 14px/20px; essential text never below 14px.
- Page title: 30px/38px, weight 600; section heading: 22px/30px, weight 600;
  compact heading: 18px/26px, weight 600. Mobile page title: 26px/34px.
- Interview question: 22px/36px, weight 500. Urdu text uses line-height at least
  1.8; test real mixed Urdu/English strings for clipping and shaping.
- Labels: 14px/20px, weight 500. Buttons: 14px/20px, weight 600.
- Use tabular numerals for times/counts and a monospace font only for actual code.
- Prose max-width 70ch. No uppercase paragraphs or widely spaced form labels.

Measurements:

- Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64px.
- Inputs and main buttons: minimum 44px tall. Compact desktop table actions can
  be 36px visually with an adequate hit area; mobile actions are at least 44px.
- Controls: 8px radius. Workspace panels: 12px. Dialog: 16px. Full pill shapes
  are reserved for compact status badges, not every button.
- Desktop page gutters: 32px; tablet: 24px; mobile: 16px.
- Header to page content: 32px. Separate major sections by 32 or 40px. Inside a
  form field group, use 16px, and use 8px from label to control.
- Flat workspace panels get a 1px border. Use a subtle shadow only for floating
  menus/dialogs. Avoid stacking multiple bordered panels around one item.

## 4. Shell and responsive rules

Create `AppShell`, `TeacherNav`, `StudentNav`, `PageHeader`, and `Breadcrumbs`.
The sidebar contains the wordmark, current navigation, classroom navigation where
relevant, and the account menu at the bottom. Display the account role as text.

| Width | Behavior |
|---|---|
| At least 1200px | 232px sidebar; content max-width 1240px; review may have two columns |
| 768–1199px | Compact navigation/header or collapsible sidebar; content uses available width |
| Below 768px | Header with accessible menu drawer; one content column; actions wrap/stack |
| Interview route | Focus layout without normal sidebar at all widths |

Use an approximately 64px application header. Keep normal pages in document
scroll. Tables can have horizontal scroll inside a named region when needed,
but the page itself must not overflow at 360px. Prefer stacked result rows on
mobile instead of squeezing six columns into unreadable cells.

Sidebar current state uses a subtle selected surface, icon, and `aria-current`.
Do not use a thick colored side stripe. Navigation follows the account and
classroom permissions. A route guard must render a useful unauthorized or missing
page instead of showing the wrong role's shell.

## 5. Reusable component inventory

| Component | Required behavior |
|---|---|
| `Button` | Primary, secondary, quiet, danger; stable width during loading; disabled reason where needed |
| `FormField` | Label, hint, error, required indication, accessible associations |
| `StatusBadge` | Explicit label and optional icon; semantic colors; no color-only status |
| `DataTable` | Semantic headers, loading rows, empty row, pagination and keyboard-accessible row actions |
| `AsyncState` | Distinct initial loading, failure with retry, empty, and loaded states |
| `EmptyState` | Specific explanation and one next action; no fake data |
| `InlineAlert` | Tinted surface, icon, concise message, recovery action; no accent side stripe |
| `FileList` | Name, type, size, upload progress/status, permitted download/remove actions |
| `UploadField` | File picker and drop zone, limits before selection, progress, cancel/retry |
| `ConfirmAction` | Used for real destructive/irreversible actions; describes exact consequence |
| `DateTimeField` | Classroom timezone label, input errors, UTC conversion, read-only localized summary |
| `EvidenceLink` | Focuses and scrolls to an identified transcript message; never a dead citation |
| `DeviceSelector` | User choice and system default; explains unsupported speaker selection |
| `MicLevelMeter` | Real measured level; accessible text status; reduced-motion support |

Implement every interactive component's default, hover, focus-visible, active,
disabled, loading, error, and success states where relevant. Toasts supplement
inline state; they must not be the only place an upload failure or deadline error
appears. Do not use a modal when an inline form or ordinary page fits better.

## 6. Screen specifications

### 6.1 Login, signup, verification, role onboarding

- Desktop: a narrow brand/context column and a 400–440px form column in a quiet
  centered layout. Mobile: form first; omit decorative/context column.
- Keep role choice explicit on signup. Public teacher signup remains supported;
  it does not confer access to another teacher's classrooms.
- Provide proper email/password labels, autocomplete values, password reveal,
  submit loading, invalid-credentials copy, and actionable OAuth errors.
- A signup requiring email verification shows “Check your email to continue,”
  with retry/resend feedback. Do not redirect repeatedly between root and login.
- Preserve a validated internal return path through login, OAuth, signup, and
  verification. In particular, a classroom invite must survive authentication.
- New OAuth users choose a role once after sign-in; existing users do not get a
  client-controlled role switch. Use the backend canonical role.

### 6.2 Teacher dashboard

Primary action: create a classroom or open an existing classroom requiring work.

```text
Sidebar       Your classrooms                         [Create classroom]
              Manage assignments and review student understanding.

              Needs attention
              3 pending join requests        2 evaluations need review

              Classroom          Students   Assignments   Next deadline
              Web Engineering    32         4             27 Sep, 5 pm
              Data Structures    28         3             29 Sep, 5 pm
```

Use a short action summary and a flat classroom list with meaningful metadata.
Do not create an ornamental grid of giant counts. Show a first-class create
action in the empty state. If `/user/me` fails, show the error and Retry instead
of the current indefinite loading screen.

### 6.3 Classroom overview and invitations

- Breadcrumb: Classrooms / classroom name. Header includes course code, title,
  description, and New assignment.
- Use tabs: Assignments and Roster. Counts come from authorized server data.
- Assignment rows show title, status, opening/due dates, assigned count, and one
  contextual action: Edit draft or View results.
- Keep invitation actions in a compact section with join availability and expiry.
  Copying must not silently rotate a code. A newly created/rotated plaintext
  code is shown once and copyable in that session. On later visits say “Create
  a new invite link” because the database stores only its hash.
- Rotation explains that previous links stop accepting new join requests. Keep
  existing requests/memberships. Copy success is shown only after clipboard success;
  otherwise show a selectable link and manual-copy instruction.

### 6.4 Roster

- Separate Pending requests and Active students tabs; paginate both.
- Pending rows: student name/email, request time, optional note, Approve, Reject.
- Disable only the affected row while processing. Move successfully handled rows
  out of Pending and update the count. Do not optimistically grant access.
- Active rows: student identity, joined date, assignment count, Remove action.
- Removal confirmation explains future access is revoked while previous work
  remains available to the teacher. Do not delete historical submissions.
- Empty Pending: “No requests waiting. Share an invite link with your class.”

### 6.5 Assignment editor and publishing

Primary action: produce a complete teacher-reviewed assignment and publish it.
Use a real five-step workflow: Details → Materials → Rubric → Schedule → Review.
Desktop shows a compact step rail and a form canvas; mobile shows the current
step and a progress label. Do not hide errors behind inaccessible steps.

- Details: title, instructions, language. Save an incomplete draft without adding
  fabricated “pending rubric” dimensions.
- Materials: PDF upload, extraction state, view/download, replace/remove while
  draft. Show unreadable-PDF errors close to the file.
- Rubric: Generate button, editable objective labels/descriptions/weights,
  implementation/debugging/edge-case tracks, and explicit review confirmation.
  Show a summary of changes after regeneration. Never erase blueprint fields on
  a later ordinary Save.
- Schedule: dates in classroom timezone; interview target 10 minutes and maximum
  15 minutes initially. Provide a timezone-labeled summary before continuing.
- Review: selected classroom, approved roster count, material version, objectives,
  schedule, and clear publishing consequence. Block publishing with a list of
  unresolved issues, each linked to its field/step.
- Show Unsaved changes / Saving / Saved / Save failed correctly. Navigate away
  with unsaved changes only after a confirmation. Persist on explicit save and
  step transition; avoid adding autosave races in the first implementation.
- Published assignments open read-only with View results and Clone assignment.
  Changes to objectives/materials require a new draft, not regeneration in place.

### 6.6 Teacher results

Primary action: identify a student's state and open their attempt for review.

```text
Classroom / Assignment
API authentication assignment                    [Assignment details]
Due 27 Sep, 5:00 pm · Asia/Karachi

[Search students] [Interview status] [Evaluation status]
Student             Solution     Interview      Evaluation       Action
Ayesha Khan         Locked       Completed      Ready            Review
Hamza Ali           Submitted    Available      Not started      Details
Sara Ahmed          Locked       Interrupted    Not available    Details
                                                             Page 1 of 3
```

- Distinguish interview completion from evaluation readiness and teacher review.
- Use “Did not interview” for elapsed unused windows; preserve a completed first
  attempt even if a later retake window expires.
- Display “No primary attempt selected” until the teacher chooses one. Never
  silently select the latest, highest, or first result.
- Keep filters/search/pagination in URL parameters and implement them server-side.
- Avoid loading all transcripts with the results list. Mobile uses labeled rows
  with a Review action and expandable secondary metadata.

### 6.7 Teacher attempt review

Desktop: transcript takes approximately 60% of the width; evidence/rubric takes
40%. Keep a single document scroll with a sticky compact review toolbar; avoid
two independently scrolling cramped panes. On mobile use Transcript / Evaluation
tabs with preserved scroll position and an obvious switch.

- Header: student, assignment, attempt number, status, start/duration, submission
  version, and Primary indicator if applicable.
- Transcript: numbered turns, speaker names, readable mixed-script content,
  timestamps, and distinct assistant/user styling through spacing and label.
- Evaluation: overall understanding level, confidence, each rubric dimension,
  evidence links, missing concepts, misconceptions, and manual-review flags.
- An evidence click reveals/focuses the target transcript message and applies a
  temporary outline/background, respecting reduced motion.
- Pending/failed evaluation has honest status and a teacher retry action when
  allowed. No invented findings, numeric grade, or competence confetti.
- Actions: inspect locked solution files, grant retake with date/reason, select
  this completed attempt as primary. These actions persist and refresh data.

### 6.8 Student dashboard, assignment list, and detail

- Put upcoming work and the nearest relevant deadline first. Use a list with
  assignment title, classroom, deadline/timezone, status, and next action.
- Separate Available, Upcoming, and Completed using tabs or grouped sections.
  A granted retake should be visible even after the original assignment deadline.
- Detail page presents instructions and material downloads, then a simple progress
  sequence: Submit solution → Check microphone → Complete interview.
- Display server-derived actions: Upload solution, Edit solution, Check microphone,
  Resume interview, View submission, or Return to assignments.
- Never display teacher rubric findings, stored transcripts, question plans,
  scores, teacher-only review status, or links that fetch them.
- Preflight navigation must not create an attempt or lock a submission.

### 6.9 Submission

- Clear file limits before the upload control: at most 3 active files, 10 MB each,
  25 MB combined. State permitted formats and that no uploaded code is executed.
- Files appear as flat rows with progress, size, type, and actions. Provide retry,
  remove, replace, and authorized download. Display extraction limitations without
  pretending a ZIP/DOCX was fully analyzed.
- Separate Upload from Submit solution. Show the submitted revision and a clear
  lock explanation when interviewing begins.
- A retake uses the locked solution. Do not show replacement controls during a
  retake unless a separate future versioning feature has been implemented.

### 6.10 Preflight

- Use a centered 760px working area: assignment title, interview duration/window,
  selected submission revision, and a short readiness checklist.
- Microphone permission is a user action. Show live mic level and device picker.
  Include a speaker test started by a click and explain system-default routing
  where browser output selection is unavailable.
- Calibrate for about two seconds, then show “Microphone ready” or an actionable
  low/no-input message. Do not upload preflight audio or consume a grant.
- Explain AI voice, transient audio processing, teacher-only transcript/evaluation,
  and inability to interrupt while the interviewer speaks.
- Main action: Start interview. Disable with an explicit reason if permission,
  supported browser, submitted files, or the server's access window is missing.
- On successful activation navigate to the attempt URL. Permission denial or
  speaker-test failure keeps the student here with retry.

### 6.11 Active interview

Use a focused room with no dashboard navigation. The full primary question and
main controls should fit in a 1280×720 viewport with ordinary browser chrome.

```text
Assignment title                               04:32 / 15:00
Interview in progress                          Connection: Connected

                         Your turn
                  [real microphone level]

                 Current interviewer question
                 Urdu/English text, readable,
                 comfortably spaced.

                 Your latest answer text

Microphone: Headset                 [Finish answer] [End interview]
```

- Show distinct states: Connecting, Preparing question, Interviewer speaking,
  Your turn, Capturing answer, Reconnecting, Finishing, Completed.
- The level meter reflects real input. Never run fake bars or a decorative AI orb.
- Microphone is visibly and actually muted during model generation/playback.
- Provide Finish answer as an accessible fallback for silence detection.
- End interview asks for confirmation and explains that an early exit may require
  a teacher-granted retake. It records abandonment, not successful completion.
- Network interruption offers Resume once eligible. Avoid repeated auto-starts,
  resetting elapsed time, or losing the current question.
- Only current question/current answer text is displayed. Keep no browser-stored
  transcript. Clear text when leaving; completion does not expose history.
- Do not use a polite live region for an entire repeatedly updating transcript.
  Announce state changes briefly and let users read content normally.

### 6.12 Completion and recovery

- Completed: “Your interview was submitted.” Supporting text: “Your teacher can
  review your interview.” Action: Back to assignments. No score or transcript.
- No completion event but server status confirms completion: show the same result.
- Recoverable interruption: explain what is saved and show Resume interview.
- Attempt unavailable/expired: show a clear status and link to assignment; explain
  teacher retake access only when necessary. Never leak internal provider errors.
- Unsupported browser: explain required microphone/AudioWorklet support and offer
  return navigation. Browser capability determines availability, not user-agent
  guessing alone.

## 7. Shared state and copy rules

- Loaders occupy the shape of real content. A request error replaces the loader
  with a recoverable error panel; empty data is not an error.
- Backend statuses map to product language centrally, never repeated
  `status.replaceAll('_', ' ')` inside pages.
- Keep server-derived `allowedActions` and `blockingReason` visible where needed;
  client rendering is not the security boundary.
- Use concise labels: “Publish assignment”, “Submit solution”, “Resume interview”,
  “Select primary attempt”, “Request to join”. No vague “Proceed” on consequential
  actions.
- Do not imply a clipboard write, file upload, save, or completion succeeded until
  it actually does.
- Toast duration must allow reading; error details remain available inline.

## 8. Motion, accessibility, and quality checks

- Use 150–200ms opacity/transform/color transitions. No page-load choreography,
  spring/bounce effects, animated layout properties, or perpetual decorative motion.
- Respect `prefers-reduced-motion`. Keep interview indicators useful without motion.
- Test keyboard order, escape/return focus for drawers/dialogs, screen-reader
  labels, validation focus, 200% zoom, and 360px reflow.
- Aim for at least 4.5:1 normal text contrast and 3:1 for relevant controls/large
  text; verify actual computed colors. These are implementation targets.
- Use `dir="auto"` on transcript/question blocks and bidirectional isolation for
  user-generated identifiers and mixed-script labels. Do not reverse the whole
  English UI because one question is Urdu.
- Keep sticky controls from covering content/focus; include safe-area bottom
  spacing on phones. Do not rely on hover for essential actions.

## 9. Visual acceptance checklist

Capture and inspect login, teacher dashboard, roster, assignment editor, results,
attempt review, student assignment detail, submission, preflight, active interview,
and completion at 1440×900, 1280×720, 768×1024, and 390×844. Also check 360px width.

For each screen verify:

1. One clear primary action, consistent header/breadcrumb/navigation.
2. Aligned typography, spacing, controls, icons, and statuses from shared tokens.
3. Realistic content: long names, 30–100 students, zero items, long filenames,
   multiline instructions, mixed Urdu/English, unavailable data, expired deadlines.
4. No clipped text, inaccessible icon actions, overlapping sticky bars, page
   overflow, or deeply nested cards.
5. Loading, error, empty, success, disabled, permission-denied, and retry states.
6. Every visible control calls the intended authorized API or navigation action.
7. No teacher-only data is fetched into student pages, even when hidden visually.

Record screenshots under `artifacts/ui/` as local verification artifacts. Do not
commit real student names, transcripts, files, or credentials in screenshots.

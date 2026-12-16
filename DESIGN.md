# AI Interviewer — academic viva workspace

Updated 2026-09-26. Product rules: [PRODUCT.md](PRODUCT.md). Current components and styles are authoritative; this describes the visual system retained through the viva refactor.

## Intent

Use an academic working document: classroom registers, authored assignment pages, focused voice interviews and evidence-based result reviews. Paper canvas, ink text, oxblood actions and serif document titles distinguish the workspace without ornamental graphics. Keep the AI Interviewer typographic wordmark.

No gradients, glass panels, generated illustrations, AI orbs, fake activity, dashboard KPI rows or decorative charts. Avoid nested cards; use spacing and rules. Do not fabricate scores, deadlines, completion states or evidence.

## System tokens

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
- Installed packages `@fontsource-variable/source-sans-3` and
  `@fontsource-variable/source-serif-4`; Noto Sans Arabic remains. Use `font-display: swap`.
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

## Navigation and screens

The top bar contains role-appropriate navigation and account controls. Teachers browse Classrooms; students use Overview and Assignments. Mobile navigation is a named drawer with focus trapping, inert background, Escape support and focus restoration. Classroom pages provide Assignments and Students links. Interview routes use a focused layout.

### Classroom directory and roster

Use compact registers with real course codes, titles, dates and counts. Keep create/join actions visible. Rosters distinguish pending requests from admitted students; approve, reject and remove actions require explicit labels and appropriate confirmations.

### Teacher assignment editor

Use one document with title, instructions, assignment PDF, start deadline, target duration and maximum duration. Below it show **Assessment Objectives**. Each objective edits a title, description and expected-knowledge list. Show the 4–7 objective and 2–6 knowledge-item constraints clearly. Provide Generate/Regenerate Assessment Plan, Save Draft, Review and Publish actions. Do not display weights, question tracks or a criterion-paragraph editor.

Published documents are read-only. Explain that edits require a new assignment. Display local timezone alongside the start deadline. Explain that interviews started before it may finish afterward. Preserve unsaved-change protection.

### Student assignment

Show title, classroom, deadline, instructions and assignment PDF. The next action is microphone preparation/start, resume, view result, or an explicit unavailable reason derived from server eligibility. There is no upload form, repository URL, submission state, solution download or resubmission action. Retake access shows its own explicit start window.

### Interview

Preflight retains microphone calibration, speaker test and confirmation. State clearly that answers can use Urdu, English or both. During the interview display the saved question, current status, recent transcript text, timer and Finish answer control. Microphone state must reflect protocol gating. Reconnecting and finishing states must never falsely show success or invite a second answer. Active exit uses the existing abandonment confirmation.

### Student result

Show processing/failure states or the real final score as **N / 100**. Below, list objective titles and **N / 4**, concise educational reasons, strengths and areas to improve. Do not expose private prompts, hidden reasoning or model debugging metadata. A historic unscored result is not a fabricated numeric zero.

### Teacher results and attempt review

Use a student register with latest/primary attempt selection, score and evaluation status. Attempt review shows overall score, objective scores and concise reasons. Evidence links focus the cited student answer with its corresponding question. Keep the complete numbered transcript accessible. Retake controls specify one additional allowance and the student-specific window. Retain historical attempts.

## Responsive behavior and accessibility

Use semantic tables where useful on desktop and labelled rows on mobile. Keep main actions visible without horizontal overflow. Mixed-language question/answer blocks use `dir="auto"`; numeric technical fragments stay readable. Support keyboard navigation, labelled inputs, associated validation messages, visible focus, loading/error/empty states and reduced motion. Do not communicate eligibility or score solely by color.

Browser fixture and accessibility checks cover deterministic layouts only. Actual microphone/provider behavior needs a separate live verification; see [implementation status](IMPLEMENTATION_STATUS.md).

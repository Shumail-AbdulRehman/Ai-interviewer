> HISTORICAL ARCHIVE — superseded by the oral-assessment refactor on 2026-09-26. This file describes the previous product, not current requirements. Original relative links were written for the repository root.

# UI/UX redesign implementation handoff for GPT-6 Sol

Date: 2026-09-24. Deliverable: implementation-ready plan, not completed application code.
Owner: implementing GPT-6 Sol agent. Scope: active classroom product UI and supporting
presentation contracts. The user asked for a substantial redesign that fits the
assignment interview product and avoids the repeated visual patterns of generated UI.

## 1. Read this before changing code

Read in order:

1. This plan: task order, code ownership, behavior constraints, and acceptance gates.
2. [DESIGN.md](DESIGN.md): exact visual system, screen compositions, state copy, and responsive rules.
3. [PRODUCT.md](PRODUCT.md): users, assessment integrity, permissions, product exclusions.
4. [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md): current application verification limits.
5. Relevant implementation files named in each task. The older
   [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) remains the backend/lifecycle reference.

The new DESIGN.md and this plan supersede older visual prescriptions: teal palette,
permanent sidebar, repeated rounded panels, and Chakra ownership of new controls.
They do not supersede permission rules, canonical blueprint validation, attempt limits,
private file storage, or existing HTTP/WebSocket contracts.

Do the redesign in working application code. Do not stop after changing tokens, shipping
one impressive sign-in page, generating a static mockup, or writing another design plan.
Do not add a marketing homepage to satisfy this request. Keep the product name.
The visual direction has been chosen; implementation does not need another preference
question or approval round before beginning.

This handoff is based on a source-code audit. No new authenticated browser screenshots
were captured during this planning pass. Source observations below are verified;
visual fit and usability outcomes must be established during implementation in a browser.

## 2. What is wrong now, and how the redesign addresses it

| ID | Source evidence | User consequence | Required change |
|---|---|---|---|
| U01 | `AppShell.tsx` gives a 232px rail to two links; New classroom is a global destination | Lost work area; navigation feels like a generic admin template | Compact top navigation; creation stays a contextual action |
| U02 | Repeated `uppercase tracking-[.16em]`, large heading, description, rounded panel across active pages | Different tasks have the same hierarchy | Distinct register, document, review, and interview compositions |
| U03 | `index.css` has shadcn defaults plus appended product tokens; pages use stone/slate/teal utilities | Shared tokens cannot reliably control the interface | One semantic token system; migrate active page color usage |
| U04 | `main.tsx` does not mount the existing Chakra Provider; earlier DESIGN referenced nonexistent `src/theme.ts` | Following the old plan would add conflicting styling/provider assumptions | Use installed Base UI for new behavior primitives and Tailwind v4 for styling |
| U05 | `StudentAssignments` uses two-column cards for every assignment | Harder to compare due dates and next actions | Course-grouped task rows with explicit status/action |
| U06 | `ClassroomOverview` puts count cards and a large invite section ahead of assignments | Frequent assignment work is pushed down | Assignment register first; compact invite disclosure |
| U07 | `AttemptDetail` renders `dimension.objectiveId` as a heading | Teachers see implementation identifiers instead of criteria | Teacher-only labels from frozen attempt blueprint |
| U08 | Results uses a CSS grid of divs and chooses `row.attempts[0]` despite `primaryAttemptId` | Weak table semantics and ambiguous attempt under review | Semantic table, explicit selected/primary/latest attempt |
| U09 | Results filters match any attempt on the server | A row may appear to disagree with the displayed latest/primary evaluation | Explain filter scope; expose returned attempts without inventing a new contract |
| U10 | Editor combines large form rendering, native confirms, and global click guard | Dense rubric editing and inconsistent confirmation behavior | Numbered rubric document, accessible dialogs, reliable dirty-state handling |
| U11 | Submission uses native confirm; progress and controls live in separate repeated panels | State and next action are harder to track | One submission document with file rows and explicit draft/submitted/locked states |
| U12 | Interview displays question and latest answer as large rounded panels with repeated uppercase labels | The core conversation feels like another dashboard | Focused reading area and concise, truthful voice status |
| U13 | Interview end confirmation is hand-built dialog markup | Focus trapping/restoration/background behavior need verification | Shared tested dialog primitive |
| U14 | Single THINKING state covers multiple server stages | UI cannot honestly describe detailed progress | Neutral waiting copy; elapsed-wait help only; preserve early question text |
| U15 | Multiple pages return a plain loading paragraph or inconsistent error block | Transitions change geometry and recovery behavior | Shared page skeleton, scoped failure, empty and feedback treatments |
| U16 | Auth repeats the same rounded card and generic AI-square mark | No credible product identity at entry | Typographic identity and restrained educational context |
| U17 | Some teacher review metadata is tiny and low contrast | Long review sessions become tiring | Consistent 14px controls, readable metadata, mixed-script text testing |
| U18 | `PROJECT_CONTEXT.md` previously described the voice room as a placeholder | A new agent could undo completed work | Read current source/status; historical sections are not current requirements |

The issue is structural repetition, hierarchy, density, and missing interaction polish.
Replacing teal with burgundy while leaving those patterns intact fails this assignment.

## 3. Scope and non-negotiable behavior

### Implement

- Active authentication, onboarding, invitation, classroom, assignment authoring,
  student submission, audio preflight, live interview, results, and evidence review.
- Shared layout, typography, controls, state presentation, keyboard/focus behavior,
  responsive layouts, and developer visual test fixtures.
- A minimal teacher-only objective label projection if required by the review layout.
- Realistic loading/error/empty/permission/long-content/slow-service states.
- A tested CSS and component migration that removes active styling conflicts.

### Preserve

- React 19, Vite 8, Tailwind 4, React Router, TanStack Query, Supabase auth, existing API helpers.
- Current route URLs, bookmark behavior, invitation return paths, and role enforcement.
- Five editor steps, revision checks, explicit rubric review and publication gates.
- Canonical blueprint structure and evidence criteria; no parallel legacy rubric model.
- Classroom timezone conversion and all file count/size/type limits.
- Solution versioning/locking, grant policy, attempt consumption only on activation,
  reservation/ticket behavior, reconnect epochs, playback acknowledgement and mic gating.
- Student access to their own work and active interview text; stored transcripts and
  evaluations remain teacher-only. No browser-to-provider audio connection.
- Early-end consequence: incomplete attempt. There is no pause/resume guarantee after
  intentionally ending. “Finish answer” only completes the current spoken answer.

### Outside this redesign

New grading features, teacher notes/review-complete persistence, analytics dashboards,
public marketing pages, organization billing, dark mode, language switching for the
whole UI, backend audio streaming, library/framework replacement, and a product rename.
Leave unused legacy CV pages unmounted; do not spend redesign time on Home/Profile/
Result/legacy Interview merely because they remain on disk.

No new database migration should be necessary for this visual work. The earlier
`20260924005000_canonical_assignment_blueprint` migration was pending at the last
verified check; recheck status when performing real integration, because it may change.
Do not apply remote migrations or enable interviews merely to capture attractive screens.
Use a dedicated test database or browser-only fixtures for visual work, and clearly label
mocked verification separately from a real authenticated integration run.

## 4. Code organization and component contracts

Existing pages keep data/route ownership initially. Extract presentational sections
rather than rewriting all data fetching at once. Preserve working query keys and
invalidation behavior. Consolidate repeated hooks only where there is a demonstrated
bug or shared behavior, not as an unrelated application architecture rewrite.

Proposed files (new unless already present):

```text
client/src/styles/tokens.css
client/src/styles/workspace.css
client/src/components/product/
  Button.tsx                 PageHeader.tsx
  Field.tsx                  Feedback.tsx
  StatusLabel.tsx             EmptyState.tsx
  PageSkeleton.tsx            ConfirmDialog.tsx
  ActionMenu.tsx              Breadcrumbs.tsx
  FileList.tsx                Pagination.tsx
  CourseIdentity.tsx          DateTimeLabel.tsx
client/src/layouts/
  AppShell.tsx               (replace permanent sidebar composition)
  AuthLayout.tsx
  FocusLayout.tsx
client/src/features/assignments/
  AssignmentStepNav.tsx       RubricObjectiveEditor.tsx
  AssignmentReviewSummary.tsx
client/src/features/review/
  AttemptSelector.tsx         EvaluationFindings.tsx
  EvidenceLink.tsx            Transcript.tsx
client/src/features/interview/
  AudioCheck.tsx              InterviewStatus.tsx
  InterviewQuestion.tsx       InterviewControls.tsx
  InterviewReceipt.tsx
client/src/lib/
  statusPresentation.ts       (pure, allowlisted state labels)
  datePresentation.ts         (display only; reuse classroomTime conversion)
client/e2e/
  fixtures/                  (synthetic HTTP/WebSocket data)
  visual.spec.ts              workflows.spec.ts
  accessibility.spec.ts
client/playwright.config.ts
```

Do not implement a generic schema-driven page builder or a universal Card component.
Not every section needs an abstraction. A component earns its place through repeated
behavior or a clearly bounded complex interaction.

Core contracts:

```ts
type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
  busy?: boolean; disabled?: boolean;
  // Include native button attributes; default type is button.
};
// Navigation uses a styled Link component with correct anchor semantics.

type FieldProps = {
  id: string; label: string; hint?: string; error?: string;
  required?: boolean; children: React.ReactNode;
};
// Associate id/hint/error with the actual control. Labels never replace placeholders.

type StatusLabelProps = {
  label: string;
  tone: 'neutral' | 'attention' | 'success' | 'danger';
};
// No automatic conversion of arbitrary server strings to celebratory colors.

type ConfirmDialogProps = {
  open: boolean; title: string; description: string;
  confirmLabel: string; cancelLabel?: string; busy?: boolean;
  destructive?: boolean; onConfirm: () => void; onCancel: () => void;
};
// Caller owns async mutation/errors. Do not close before a failed action can be shown.
```

Use installed `@base-ui/react` for Dialog, Menu, and Tabs where needed, after checking
its actual installed exports/types. Use native input/select/radio controls where they
already meet the interaction needs. Wrap behavior once and style it with semantic
Tailwind/CSS tokens. Existing `react-icons/fi` is sufficient; keep one icon family.
Do not change icon libraries to manufacture visual novelty.

`index.css` becomes imports + base styles. Map semantic tokens with Tailwind v4
`@theme inline`; there is no Tailwind v3 config migration. Audit CSS layers before
removing shadcn/Chakra styles. Retain old utility/provider modules if any mounted
consumer still needs them; remove unused dependencies only after an import/build audit.
The active UI remains light regardless of a stale `.dark` class from unused legacy code.

## 5. Implementation sequence — 36 tasks, 8 phases

Each task is complete only when its listed result and acceptance gate are satisfied.
Use the task IDs in progress reports and a checked implementation log. Do not count
a screenshot mockup as implemented behavior or a skipped test as a passing test.

### Phase 0 — baseline and fixtures

**T01 — Capture the current route and contract baseline**
Files: `main.tsx`, active pages, route guards, `platform.api.ts`, voice hook, status docs.
List all mounted routes, their role, data endpoints, mutations, and expected loading/
empty/error states. Record client build/test/lint results, retaining existing warnings.
Deliver `docs/ui-redesign/BASELINE.md` with source observations and screenshots where
available. Do not overwrite existing work to obtain a clean baseline.
Gate: every route in DESIGN §4 appears once, and legacy unmounted pages are excluded.

**T02 — Create repeatable visual fixtures**
Files: `client/e2e/fixtures`, Playwright config, package dev scripts/dependencies.
Use Playwright HTTP routing and WebSocket mocking or a local fake socket server for
synthetic browser tests. Inspect auth helpers to mock the actual Supabase/session/API
boundary without adding a production auth bypass. Block unhandled network calls in
fixture runs. Add scripts `test:ui`, `test:ui:update`, and `test:a11y`; use a local web
server and stable fixture dates. Add `@playwright/test` and `@axe-core/playwright` only
as dev dependencies. Keep fixtures out of production imports/build output.
Gate: one teacher route and one student route render repeatedly with no real accounts,
provider calls, or remote writes; screenshot diff is stable after fonts load.

**T03 — Record the route/state matrix**
Files: `docs/ui-redesign/ACCEPTANCE.md`, fixture modules.
Implement the fixtures in DESIGN §7, including primary-vs-latest and Urdu cases.
Map each case to a screenshot and/or workflow assertion. Cover missing values honestly.
Gate: baseline screenshots and fixtures can be reproduced with one documented command.

### Phase 1 — shared foundations

**T04 — Install typography and define semantic tokens**
Files: `package.json`, lockfile, `styles/tokens.css`, `index.css`.
Implement DESIGN §2 exactly as the initial design. Add Source Sans 3/Source Serif 4,
preserve Noto Sans Arabic, and inspect actual emitted fonts. Map Tailwind colors,
font families, radius, and focus roles to tokens. Set document title defaults and
light color scheme. Do not add arbitrary hardcoded page colors.
Gate: a local specimen shows headings, body, Arabic, controls, all status tones, and
keyboard focus with measured contrast. Font loading does not cause clipped controls.

**T05 — Build layout/feedback primitives**
Files: product PageHeader, Breadcrumbs, StatusLabel, Feedback, EmptyState, PageSkeleton.
Implement normal/compact headers with one optional primary action, accessible feedback,
and skeleton geometry for document/list/review. Model expected statuses explicitly.
Gate: five working states use the same visual grammar without a generic enclosing card.

**T06 — Build accessible action and form primitives**
Files: Button, Field, ConfirmDialog, ActionMenu, product styles.
Preserve native semantics; add busy/disabled/error affordances, focus return, and
menu keyboard operation. Confirm dialogs support in-flight and failure states. Keep
browser beforeunload separate from app-level dialogs.
Gate: keyboard-only open/confirm/cancel/error/retry flow works, and disabled actions
explain prerequisites near the action rather than in hover-only tooltips.

**T07 — Build reusable rows and display helpers**
Files: FileList, Pagination, CourseIdentity, DateTimeLabel, status/date presentation helpers.
Wrap long values; format actual byte sizes; pair display dates with explicit timezone
where relevant. Do not introduce local conversion rules that disagree with classroomTime.
Gate: long names, missing metadata, mobile layout, and 200% zoom remain usable.

### Phase 2 — shell and three representative screens

**T08 — Replace the global sidebar with compact navigation**
Files: `layouts/AppShell.tsx`, `styles/workspace.css`.
Implement DESIGN §3, role-specific links, account menu, skip link, active state, and
mobile dialog navigation. Preserve onboarding/role redirects and interview bypass.
Only content scrolls normally; the menu handles focus/inert background correctly.
Gate: teacher, student, unauthorized, mobile menu, and direct deep links all work.

**T09 — Establish the classroom register design**
Files: `pages/Dashboard.tsx` teacher branch, product row components.
Implement composition A with actual classroom counts and separate request links.
Preserve query loading/error states; no zero fallback for unavailable counts.
Gate: populated and empty teacher directories look coherent at 1440 and 390 widths;
no sidebar, marketing banner, KPI cards, or nested links remain.

**T10 — Establish the rubric document design**
Files: AssignmentEditor, AssignmentStepNav, RubricObjectiveEditor.
Implement the local step index and rubric composition B while retaining form state,
canonical IDs, revision handling, and existing save behavior. Number objectives for
navigation, not as persisted replacement IDs. Keep incomplete local changes visible.
Gate: edit a rubric, navigate to a blocked save, correct a field, save, and return with
values intact. Six objectives remain scannable on a laptop.

**T11 — Establish the focused interview design**
Files: student/Interview, FocusLayout, interview feature components.
Implement composition D and the existing state mapping. Extract presentation around
the current voice hook; keep its lifecycle owner stable across UI rerenders.
Gate: pending question text appears before audio; mic remains disabled while thinking/
speaking; recording, finish-answer, reconnect, and completion states are distinguishable.

**T12 — Visual checkpoint on the three representative screens**
Files: screenshot artifacts + `docs/ui-redesign/REVIEW.md`.
Capture T09–T11 at 1440×900, 1366×768, 390×844. Inspect each image and fix typography,
density, control placement, and horizontal overflow before broad rollout. Compare to
DESIGN wireframes, not the previous card treatment. Do not wait for user approval to
fix visible defects already covered by this specification.
Gate: an explicit review explains how each of the three compositions differs and lists
no unresolved blocker in the rubric editing or interview controls.

### Phase 3 — teacher classroom and authoring workflows

**T13 — Classroom creation and overview**
Files: ClassroomCreate, ClassroomOverview.
Build the single-column creation form and assignment register. Move invite generation
into a compact disclosure; retain clipboard failure fallback and destructive rotation
confirmation. Display counts inline and route contextual assignment actions correctly.
Gate: creation failure preserves input; generated link is usable/copyable; old link
replacement is explained; assignments are visible before a large invitation block.

**T14 — Roster and join requests**
Files: ClassroomRoster.
Use request rows and semantic roster presentation, per-row pending state, action menu,
and removal confirmation. Keep pagination and server authorization. Focus the next
logical row or section heading after a request is resolved.
Gate: approve/reject/remove failures recover in place; pagination and keyboard order work.

**T15 — Details and materials editor steps**
Files: AssignmentEditor, optional bounded editor section components.
Migrate field labels, language, PDF upload, delete/download, and save state. Preserve
expectedVersion and review invalidation. Use explicit generation/extraction feedback
only for states the server actually returns. Link errors to the relevant section.
Gate: changing materials clears review visibly; failed upload cannot display success;
removing material describes the effect on the rubric before mutation.

**T16 — Complete the rubric editing interaction**
Files: RubricObjectiveEditor, assignmentEditorModel usage.
Render objective label/description/weight/required evidence/required flag and evidence
bands with progressive disclosure. Put rubric-wide issues above the objective list
and field issues by controls. Generation remains a secondary action with replace
confirmation; preserve unsaved text until a successful reload is intended.
Gate: incomplete/duplicate evidence and IDs block review; IDs survive label edits;
empty draft remains valid; “Saved” never appears after a rejected blueprint update.

**T17 — Schedule, review, and publication**
Files: AssignmentEditor, AssignmentReviewSummary, classroomTime usage.
Render readable timezone/schedule summary, durations, reviewed revision, participant
count, and actionable blockers. Review step is a document, not a checklist inside
nested cards. Keep explicit review and publish operations and read-only published view.
Gate: timezone conversion tests pass; stale revision shows recovery; invalid schedule,
missing materials/rubric, and pending review each focus the correct editor section.

**T18 — Protect unsaved work during redesigned navigation**
Files: AssignmentEditor, dialog integration, router setup only if necessary.
Replace the document-wide click confirm with a navigation strategy compatible with
the installed router. Cover in-app links, step changes, back/forward, and reload.
If adopting a data router for supported blocking, preserve the exact route tree,
loader-free behavior, role guards, lazy boundaries, and auth return URLs. Keep native
beforeunload for browser closure. Do not mix an unsupported useBlocker with BrowserRouter.
Gate: cancel leaves values/route/focus intact; confirm leaves once; failed save does not
navigate. Do not expose a “save and leave” option unless its full async path is tested.

### Phase 4 — teacher results and evidence review

**T19 — Results table and filter toolbar**
Files: AssignmentResults, product Pagination.
Replace grid divs with desktop table/mobile labeled rows. Preserve URL filters and
server pagination. Show exact scope “Filters match any attempt”; never invent an
aggregate total from one page. Keep typed search while requests load.
Gate: refreshing a filtered URL reproduces it; back from review restores list context;
no-attempt and failed-evaluation rows have correct actions.

**T20 — Explicit attempt selection**
Files: AssignmentResults, AttemptSelector, links into AttemptDetail.
Use primaryAttemptId when valid, else latest attempt. Display the selected attempt's
number/state and allow all returned attempts to be opened. Carry safe list return
context through router state or validated query values; support direct links.
Gate: primary attempt 1 + failed latest attempt 2 does not silently show attempt 2 as
primary; switching attempts changes both review destination and displayed metadata.

**T21 — Add teacher-only frozen objective labels**
Files: `server/src/controllers/result.controller.ts`, narrow DTO types in AttemptDetail.
Extend GET `/attempts/:id` with `objectives: Array<{ id: string; label: string }>` from
`attempt.assignmentSnapshot.blueprint.learningObjectives`, after existing teacher
authorization. Validate stored JSON shape and project only these fields; never expose
submission context or a full blueprint through this convenience projection. Do not
fetch current assignment labels, which may differ from the frozen attempt. Legacy
missing label fallback: “Assessment criterion 1/2/…” with raw ID only in diagnostics.
Gate: teacher DTO shows frozen labels, another teacher/student remains forbidden, and
legacy malformed/missing snapshot cannot crash review. No schema migration required.

**T22 — Findings and transcript workspace**
Files: AttemptDetail, EvaluationFindings, Transcript, EvidenceLink.
Implement composition C, objective labels, readable overall level/confidence, evidence
links, missing evidence, strengths/misconceptions, manual flags, and snapshot files.
Use stable message sequence anchors. Mobile evidence navigation switches tabs and
restores focus on return. No grading widget or decorative chart.
Gate: every evidence link lands on the intended USER message; long Urdu answers wrap;
review stays usable when the evaluation endpoint fails but transcript succeeds.

**T23 — Review actions and evaluation waiting states**
Files: AttemptDetail and action forms.
Move retake/primary actions into appropriately weighted controls; retry stays beside
failed evaluation. Show retake timezone explicitly and preserve its existing server
semantics. Use independent loading/error state for transcript/evaluation/action areas
so a failed secondary request does not blank the whole record.
Gate: duplicate clicks are guarded; queued/failed/ready states update accurately;
primary selection refreshes associated cached result views; no false “reviewed” state.

### Phase 5 — student coursework and submission

**T24 — Student overview and assignment directory**
Files: Dashboard student branch, student/Assignments.
Use existing assignments endpoint for prioritized work and course grouping. Keep
classroom rows secondary. Replace uniform cards with rows, due dates, actions, and
completed/closed grouping. Current-page local filters are allowed only on full-list data.
Gate: empty, mixed lifecycle, multiple courses, long title, and completed-only accounts
all have useful layouts; no teacher-only content is requested or rendered.

**T25 — Assignment document and next step**
Files: student/AssignmentDetail.
Implement instructions/materials and responsive next-step column. Model button/label
selection from server status plus interview capability; avoid hardcoding “ready” from
submission alone. Keep valid Resume visible when new starts are disabled.
Gate: upcoming, solution required, submitted/disabled, ready, retake, in-progress,
missed, and completed fixtures each have exactly one correct next action or explanation.

**T26 — Submission document and file states**
Files: student/Submission, FileList, ConfirmDialog.
Consolidate upload, files, repository, and submit action. Preserve cancellation,
progress, version conflicts, file restrictions, download and locking behavior.
Show Processing after bytes upload while server response is pending. Keep local edits
on error; allow reload deliberately. Provide submission-state feedback near the action.
Gate: 0/1/3 files, oversized individual/total, failed/cancelled upload, remove confirm,
resubmission, conflict, and locked downloads work on keyboard and mobile.

### Phase 6 — audio preparation and session resilience

**T27 — Complete audio preflight**
Files: AudioCheck, student/Interview, existing voice hook integration.
Implement numbered microphone/speaker checks, selections, measured meter, clear
permission/device errors, heard-tone confirmation, and readiness summary. Keep Start
button's current all-checks requirement; preflight navigation never consumes an attempt.
Gate: denied mic, absent device, speaker mismatch, retry, device change, and valid
start/resume fixtures show the correct control availability and clear explanation.

**T28 — Complete live interview controls and truthful waiting**
Files: InterviewStatus, Question, Controls, student/Interview.
Apply DESIGN §5 state labels, delayed-wait helper, quiet countdown, real meter, and
prominent Finish answer only while speaking. Preserve early assistant text and audio
acknowledgement. Never infer processing stage with timed fake progress. Keep the current
question and saved answer visible during reconnect.
Gate: replay/retry cannot open mic early; countdown expiry respects server closure;
controls fit normal 1366×768 and 390×844 scenes without hiding the question.

**T29 — End, resume, and terminal states**
Files: student/Interview, InterviewReceipt, ConfirmDialog.
Replace manual end dialog. Differentiate completed, abandoned, expired reservation,
resume window closed, and technical failure using existing facts. Keep confirmed
completion receipt neutral. Do not claim a partially sent answer is saved.
Gate: cancel end keeps session running; confirm follows actual end request; socket
loss and refresh do not display completion before server confirmation.

### Phase 7 — entry routes, polish, and release evidence

**T30 — Authentication and role confirmation**
Files: AuthLayout, SignIn, SignUp, RoleOnboarding, AuthcallBack.
Implement document-like entry design, typographic mark, field states, role radio list,
and mobile layout. Preserve OAuth/email paths, returnTo sanitation, and role confirmation.
Gate: invite return path survives both auth flows; wrong-role access stays guarded;
errors retain typed values; social action is a real existing provider action.

**T31 — Join and utility screens**
Files: JoinClassroom, main.tsx missing route, ProtectedRoute/RoleRoute presentation.
Apply shared waiting/error/permission/missing page components and actual recovery links.
Pending invitation and invalid invitation have distinct content. Preserve auth logic.
Gate: routes never flash an unauthorized shell; callbacks, 404, missing resource, and
network error have readable headings and working keyboard-accessible recovery.

**T32 — Responsive and mixed-script pass**
Files: all changed layouts/styles/components.
Inspect DESIGN §7 sizes; test long content, 200% zoom, narrow height, mobile safe areas,
Urdu punctuation and code fragments. Remove page-level overflow and overlapping sticky
actions. Do not fix overflow by hiding information or adding `overflow-x:hidden` globally.
Gate: all representative screenshots pass visual inspection; long content remains reachable.

**T33 — Accessibility and interaction pass**
Files: e2e accessibility/workflow tests, shared components.
Run axe on representative loaded and open-dialog states. Manually test keyboard flows,
focus/return, contrast, screen-reader landmarks, announcements, reduced motion, and touch
controls. Automated checks alone are insufficient for interview state announcements.
Gate: no serious/critical automated issues; documented manual findings are resolved or
explicitly scoped with a concrete reason before claiming readiness.

**T34 — Remove active styling conflicts and polish content**
Files: index.css, active pages, package dependencies, index.html, favicon asset.
Audit mounted imports. Remove superseded .app-sidebar styling and stray teal/stone/slate
palette usage from migrated pages, unused resets/themes if safe, and stale page copy.
Use semantic tokens; keep legitimate semantic status colors. Add product favicon and
route titles. No global CSS overrides targeting arbitrary child tag structures.
Gate: navigation, forms, statuses, and dialogs visibly belong to one system; no duplicate
provider/theme ownership and no unreferenced runtime design library added by this work.

**T35 — Integration and visual acceptance**
Files: e2e tests + screenshots + docs/ui-redesign/ACCEPTANCE.md.
Run the existing checks and added scripts. Distinguish fixture visual tests from actual
authenticated HTTP/WebSocket/database and real microphone testing. Complete the scenario
matrix below and inspect before/after images. Fix demonstrated regressions; do not merely
update screenshot baselines to hide them.
Gate: report pass/fail/skipped and prerequisites for skipped external checks. An
unverified real interview is a release limitation, not an automatic code-complete claim.

**T36 — Final implementation handoff**
Files: UI implementation log, IMPLEMENTATION_STATUS, README, PROJECT_CONTEXT current notice.
Document changed screens, component ownership, commands, screenshots, remaining issues,
and any required deployment action. Do not mark old backend release gates as passed
because the UI looks finished. State clearly whether source changes are deployed/running.
Gate: another engineer can reproduce tests and review the new UI without reading this chat.

## 6. Optional parallel agent work

The user previously authorized parallel agents. If that remains available, use at most
three implementers plus an integrating lead after T01–T12 establish shared foundations.
Avoid different agents inventing their own tokens or editing the same page concurrently.

| Owner | Exclusive scope | Dependencies |
|---|---|---|
| Lead | tokens, index.css, shell, primitives, package files, main.tsx, final integration | All phases |
| Teacher implementer | teacher classroom/editor pages and assignments feature components | T04–T12 |
| Review implementer | results/review components and teacher-only DTO projection/tests | T04–T12 |
| Student implementer | student directory/detail/submission/interview presentation | T04–T12 |

Lead owns shared dialogs and date/state components. Agents request additions through
lead instead of creating duplicate controls. Integrate at the end of each phase and
run the checks affected by actual changes. This is optional acceleration, not a reason
to skip the representative-screen checkpoint or browser review.

## 7. Acceptance scenario matrix

| Case | Flow or state | Required evidence |
|---|---|---|
| A01 | Teacher first visit, no classrooms | Honest empty state, Create classroom action |
| A02 | Three classroom directory | Aligned rows/counts, readable long course name |
| A03 | Classroom assignments + invite rotation | Assignments first; copy and invalidation feedback |
| A04 | Approve/reject/remove member | Per-action busy/error, keyboard confirmation, focus restored |
| A05 | New assignment five-step flow | Save/review/publication gates preserved |
| A06 | Six-objective rubric with incomplete band | Inline error, no false save, correction retained |
| A07 | Regenerate existing rubric | Confirmation, new review required, no silent overwrite |
| A08 | Edit label without editing ID | Snapshot/objective references stay valid |
| A09 | Stale draft version | Recoverable conflict, local work not silently discarded |
| A10 | Invalid schedule and classroom timezone | Correct field errors and display conversion |
| A11 | Dirty navigation/back/reload | Cancel/leave behavior and native unload protection |
| A12 | Published editor | Read-only document, no dead clone/edit controls |
| A13 | Filtered results URL and pagination | State survives refresh and returning from review |
| A14 | Primary differs from latest attempt | Explicit selected attempt; correct destination/status |
| A15 | Any-attempt filtering | Scope explained; returned attempts inspectable |
| A16 | Review label from frozen blueprint | Human label, stable after current assignment differs |
| A17 | Desktop/mobile evidence link | Correct USER anchor focused, return to finding works |
| A18 | Evaluation queued/failed/retried | Transcript remains useful; no false grading state |
| A19 | Retake and primary selection | Real mutation feedback and timezone clear |
| A20 | Student mixed coursework | Ordered actionable tasks, no inaccessible results links |
| A21 | Submitted but interviews unavailable | No contradictory Ready/start, saved work explained |
| A22 | Active resume while new starts disabled | Valid Resume still available |
| A23 | File limits/cancel/process/remove | Actual limits/progress; processing distinguished |
| A24 | Submitted changed / locked solution | Resubmit consequence / frozen state with downloads |
| A25 | Mic denied or absent; speaker retry | Clear recovery, Start remains unavailable |
| A26 | Preflight refresh/back | No consumed attempt before activation |
| A27 | Question text before slow TTS | Text readable, mic stays off, no fake speech state |
| A28 | Spoken answer + Finish answer | Same existing turn event and recording boundary |
| A29 | Delayed transcription/generation | Honest neutral waiting, no fabricated stage/progress |
| A30 | Playback failure and retry | Retry visible; no overlapping audio or early mic |
| A31 | Network loss/reconnect/refresh | Saved question/answer visible; server-authorized resume |
| A32 | Early end cancel/confirm | Focus-safe dialog and truthful incomplete consequence |
| A33 | Complete vs technical failure | Separate terminal copy; no false submission receipt |
| A34 | Invite through signup/signin | Safe return path and role selection preserved |
| A35 | Permission/404/error/background refetch | Useful recovery; no unauthorized data flash |
| A36 | Urdu, long filename, narrow layout, 200% zoom | Readable text, no clipping or hidden action |
| A37 | Keyboard/menu/dialog/evidence focus | Logical order and no focus escape/loss |
| A38 | Reduced motion + screen-reader voice status | No noisy meter/timer announcements |
| A39 | Full visual route audit | All active routes use new system; legacy remains unmounted |
| A40 | Production build and fixture boundary | No mock data/auth bypass/provider secrets shipped |

Visual fixtures may verify presentation of a state. They do not establish that real
backend authorization, audio hardware, persistence, or provider behavior is correct.
Use existing server unit/integration tests for server changes and real browser/audio
smoke checks when those dependencies are available. Report unavailable checks accurately.

## 8. Commands and definition of done

Existing commands:

```bash
cd client
npm run build
npm run lint
npm test
```

Add and document in T02 before using:

```bash
cd client
npm run test:ui
npm run test:a11y
```

If T21 or another server presentation contract changes:

```bash
cd server
npm run typecheck
npm test
```

Use the guarded `server` integration harness with an isolated `TEST_DATABASE_URL` for
database-backed authorization checks. It intentionally skips without that variable;
record this as skipped. No production database is a visual test fixture.

The redesign is implementation-complete when all 36 tasks are checked, every active
route is migrated, affected tests pass, actual screenshots have been reviewed, all
critical keyboard/responsive defects are fixed, and release limitations are documented.
A visually finished fixture is not proof of a deployable full interview system.

The visual review must answer these specific questions:

1. Does the teacher directory read as a course register rather than a generic card dashboard?
2. Can a teacher edit one rubric objective without losing the whole assignment context?
3. Can a teacher connect a finding to the exact answer and return without searching?
4. Can a student tell what to do next and whether the microphone is actually listening?
5. Is the main question and the correct control visible on an ordinary small laptop?
6. Are unavailable, unsaved, incomplete, and failed states presented as carefully as success?
7. Do the screens remain visually distinct in structure with the accent color removed?
8. Is every decorative element justified by actual content or interaction?

## 9. Copyable prompt for GPT-6 Sol

```text
Implement the UI/UX redesign in /home/shumail/Ai-Interviewer.

Read UI_REDESIGN_IMPLEMENTATION_PLAN.md, DESIGN.md, PRODUCT.md, and
IMPLEMENTATION_STATUS.md, then inspect the active source files. Follow the 36-task
sequence in the UI plan. The new DESIGN.md supersedes older UI styling, permanent
sidebar, and primitive-library prescriptions. The original backend plan and product
permissions remain authoritative.

Build the specified academic workspace: compact top navigation, course registers,
assignment documents, evidence-linked teacher review, and focused student interviews.
Use the exact initial tokens and type system, then adjust only for measured contrast,
actual browser fit, or documented usability defects. Do not produce another teal card
dashboard, decorative AI visuals, invented statistics, a marketing page, or a static
prototype. Preserve the name AI Interviewer and all role/attempt/privacy rules.

Start with baseline fixtures and shared controls. Complete teacher directory, rubric
editor, and active interview as representative screens and inspect browser screenshots
before rolling the system across the remaining routes. Keep real state and request
behavior connected. Preserve early question text, audio acknowledgement, mic gating,
reconnects, canonical rubric IDs, version checks, and publication rules.

You are authorized to implement reversible source changes and tests. If parallel agents
are available and the existing authorization still applies, use the exclusive ownership
split in section 6 after shared foundations are ready. Keep package files, tokens,
routing, and shared components owned by the integrating lead.

Track T01–T36 in docs/ui-redesign/IMPLEMENTATION_LOG.md. Report meaningful progress and
continue until the defined UI scope is implemented and verified. Do not stop at a plan,
a font/color swap, or a few attractive screens. Do not claim screenshots, integration,
or audio checks passed unless they actually ran. A missing test database can block real
integration verification, but does not block fixture-based UI implementation.

Finish with changed screens, actual test results, before/after screenshot paths,
remaining release limitations, and whether any server restart/deployment is needed.
Do not apply remote migrations or enable real interview starts solely for visual tests.
```

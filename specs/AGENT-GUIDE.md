# Agent guide — how work happens in this repo

You are a fresh session with no prior context (Codex, Claude Code, or another agent). Everything you need is on
disk, and everything you leave behind must be on disk too.

## Read before implementing

In this order, then the spec you were pointed at:

1. `specs/README.md` — what this project is, the spec index, open questions
2. `specs/ARCHITECTURE.md` — folders, layers, data model, API + socket contracts, invariants
3. `specs/DESIGN-SYSTEM.md` — the closed token list *(UI specs)*, and the screen in `design/v3/` your spec cites
4. `specs/INVENTORY.md` and every file in `specs/inventory/` — what already exists
5. `specs/PROGRESS.md` — current state, what is actually done, known gaps
6. `docs/planning/pipeline-design.md` — the product behaviour (how the interview digs deeper, how marking works)

`PROGRESS.md` is the single source of current state. Its status table and the tail of its Log outrank any
assumption carried in from a previous session.

## What this project is, in one paragraph

Viva: a teacher uploads an assignment PDF and picks interview days and hours. In the background the server builds a
**topic guide** from the PDF (the judging basis), makes the fixed audio, gives every student a slot, and publishes.
Each student has a 5 to 10 minute spoken interview in Urdu/English: the AI asks about each topic and **digs deeper with
follow-ups written live from the student's own words** until it can tell whether they understand. After the interview
one marking call produces, per topic, quoted evidence of what was wrong and why; the server computes a score out of 10.
The teacher sees class-level topic understanding and per-student reports. The teacher sets no parameters.

## One spec per session

Implement exactly the spec you were given. Its `Explicit non-scope` is **binding**: if you notice work that belongs to
another spec, write one line about it in the Log and leave it alone. Do not start the next spec.

If a spec turns out to combine two boundaries (UI + background job, persistence + realtime), say so in the Log and stop.

## Other specs are running right now

This set runs in parallel under Orchestro: other agents implement other specs in other worktrees, and every PR merges
into the same branch.

- **Write only inside your spec's `**Owns:**` line.** A file outside it that seems to need a change is a Log line.
  Exception: a test file you create for your own code is always yours; add it to the Log if it was not listed.
- **Hot files have one owner each** (see `ARCHITECTURE.md#hot-files`). Never edit `server/prisma/schema.prisma`,
  `server/src/app.ts`, `server/src/index.ts`, `server/src/jobs/worker.ts`, `server/src/config/env.ts`,
  `server/.env.example`, `client/src/main.tsx`, `client/src/index.css`, `client/package.json` or
  `server/package.json` unless your spec owns them.
- **Do not touch the `PROGRESS.md` table or your spec's `**Status:**` line** under Orchestro; the lead sets them.
  *(Under `spec-run`, one spec at a time, you update both.)*
- **Record what you created in `specs/inventory/NN-<slug>.md`**, never in `INVENTORY.md` itself.

## Claim the GitHub issue before writing code

One spec is one issue is one pull request. The repo currently has no GitHub remote configured; if `git remote -v`
prints nothing, skip this section and say so in the Log.

1. Search first: `gh issue list --state all --search "Spec NN in:title"`.
2. If none exists, create it: title `Spec NN — <spec title>`, labels `spec` and `spec:NN`, body = Goal + `Done when`.
3. Assign it to yourself and write `#<n>` into the spec's `**Issue:**` line before any code.
4. When `Done when` passes: branch `spec/NN-<slug>`, commit, push, open a PR with `Closes #<n>`. **Never merge your own PR.**
5. Put the issue and PR URLs in the Log.

## The model on the spec is the model to run

Each spec's `**Model:**` line names a tier and one model per provider. If you were started on a lower tier than the
spec names, say so in the Log. A `Light` spec that turns out to be `Standard` work gets re-tiered, not retried.

## Verify before you assert

Never write "X is already installed" or "the existing Y" without checking.

- A package → read `server/package.json` / `client/package.json` and `node_modules/<pkg>/package.json`.
- A path → resolve it against the tree.
- A library export → grep the installed `.d.ts`, or the provider's docs (ElevenLabs, OpenAI). Provider APIs for
  ElevenLabs realtime STT and streaming TTS move quickly: read the current docs page before coding against them and
  put the URL + date in the Log.
- A prior-state claim → the ancestor spec's `Done when`.
- An env var behaving oddly → print what the process received before suspecting the code.

## Reuse before creating

Before creating any component, hook, constant, type, or util: search `INVENTORY.md` and `specs/inventory/`, then grep
for the concept. Extend a near match instead of creating a second one. Record anything reusable you create, in this
same session, in `specs/inventory/NN-<slug>.md`.

## Design tokens are a closed list

A token not in `DESIGN-SYSTEM.md` does not exist. Never a raw hex value, never a raw Tailwind palette class
(`bg-gray-100`, `text-red-600`). Use the token utilities `DESIGN-SYSTEM.md` names (`bg-surface`, `text-ink-2`, …).

A UI spec rebuilds its screen from `design/v3/<screen>.html` in React components. The approved component styles live in
`client/src/styles/viva.css` (spec 100 §5); use those class names and add no second version. Never copy the prototype's scripts, and
never edit `design/`.

## Unit tests prove every spec

Both packages use Node's built-in test runner (`node:test` + `node:assert/strict`). There is no jsdom/Testing Library
in this repo (decided in spec 00): **UI specs put their logic in a pure view-model module under `client/src/lib/` and
unit-test that**. A page can also be drawn to HTML with sample data: write `<name>.test.tsx` with `renderPage` from
`client/tests/support/render.tsx`, and load it from a small `<name>.test.ts` with `loadRenderTests`. Clicks and layout are
proven by the browser tests.

| | Server (`cd server`) | Client (`cd client`) |
| --- | --- | --- |
| One file | `node --import tsx --test tests/<name>.test.ts` | `node --experimental-strip-types --test tests/<name>.test.ts` |
| Whole unit suite | `npm test` | `npm test` |
| Typecheck | `npm run typecheck` | `npx tsc -b` |
| Lint | — (no server linter; typecheck is the gate) | `npm run lint` |
| Build | `npm run build` | `npm run build` |
| End-to-end | — | `npx playwright test` — **browser-flow specs only** (33, 99, 118) |

- Test files are flat: `server/tests/<name>.test.ts`, `client/tests/<name>.test.ts` (the `npm test` globs do not
  recurse). Client test files must be plain TypeScript with no JSX (they run under `--experimental-strip-types`, so
  also no TS `enum`s or parameter properties in modules they import); page tests are the exception described above.
- Tests that need PostgreSQL go in `server/tests/integration/` and run with `npm run test:integration`; tag their
  bullet `[requires: PostgreSQL test database]`. Prefer unit tests with injected fakes (see `ARCHITECTURE.md#seams`).
- Never call a real AI or speech provider from a unit test. Fake the client at the seam.
- Tick a `[unit]` box only after the command ran and passed **in this session**, with the real count in the Log.

A good unit test names a behaviour ("a wrong answer under the probe limit yields move `test_claim`"), covers the normal
case and the edge that matters, and mocks only at the boundary.

## Acceptance criterion tiering

| Tier | Tag | Meaning |
| --- | --- | --- |
| S | `[static]` | Typecheck, lint, build, or file inspection |
| U | `[unit]` | Unit tests that ran — this spec's files, then the whole unit suite |
| R | `[runtime]` | Needs the app running, single process |
| E | `[e2e]` | The end-to-end suite — spec 33 only |
| F | `[suite]` | Both whole suites from a clean install — spec 34 only |
| X | `[requires: …]` | Needs live external services (ElevenLabs, OpenAI, Cloudinary, PostgreSQL) — named |

## Live measurements in specs 84, 98 and 99

Earlier sets deferred every check that needed real speech or AI calls and shipped an interview nobody had measured. In this set
the coding agent still never makes paid calls: it builds the tool, leaves the `[requires: …]` box unchecked and says so in the
Log. The operator runs it, as described in `specs/README.md#running-specs-8399`. Spec 99 must stay `Blocked` while either results
file is missing real tables. Never write estimated or invented numbers into a results file.

## Before finishing a spec

1. The spec works within its defined scope.
2. No invariant in `ARCHITECTURE.md` was violated.
3. Typecheck clean, lint clean where the package has one (0 errors, 0 warnings), build passes.
4. Every `[unit]` command in `Done when` actually ran, with real counts in the Log.
5. `specs/inventory/NN-<slug>.md` records anything new and reusable.
6. The spec's Log reflects the work **and any verification gaps** (e.g. "could not run against live ElevenLabs").
7. Nothing outside `**Owns:**` was edited.
8. Issue/PR steps done, or the Log says why they were skipped.

## Leave the handoff before finishing

Record what was built, what was verified, and what could not be verified here. Tick only boxes you confirmed. Append a
dated Log entry with real paths and numbers. **The Log is the only thing the next session inherits.**

## When blocked

Write in the Log what you tried and what decision is needed, set `Blocked`, and stop. Do not guess past a real decision.

## Review checklist — flag these

- A service that reads `req`/`res`, or a controller with business logic beyond parse → call → respond.
- A new module that imports `prisma` or an AI/speech SDK directly instead of receiving it through its `deps` (new
  `server/src/viva/` code only; legacy files are left as they are).
- An LLM output used without Zod validation, or a quote shown to a teacher that was not verified against the transcript.
- Any LLM or TTS call on the live path that is not streamed, not cancellable, or has no timeout.
- A database read of the whole message history on every live turn.
- `useEffect` used to derive state, or to sync one piece of state into another (the existing client already has 6
  `react-hooks/set-state-in-effect` warnings; do not add more).
- Hand-rolled `isLoading`/`error` flags around a fetch instead of react-query.
- Raw hex, raw palette classes, or a font family not in `DESIGN-SYSTEM.md`.
- Student-facing text that tells the student whether an answer was right, or teaches.
- An em dash in UI copy (house style: commas, colons, periods).

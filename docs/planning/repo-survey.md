# Repo survey (2026-12-10)

Source: full read of server/ and client/, plus checks run this session.

## State
- git: single commit `c42c04f first commit` on `master`; 91 modified files (+1958/-5293) and many untracked files (5 migrations, adaptive services, docs). The viva refactor is **uncommitted**.
- Server: Express 5, ws, Prisma 7 + PostgreSQL, pg-boss worker, Supabase auth, Cloudinary, OpenAI (planner, fast turn classifier, deep concept analysis, TTS, fallback STT), ElevenLabs Scribe v2 realtime STT. Node >=22.12, TS 7, tests via `node --test` + tsx.
- Client: React 19, Vite, Tailwind 4, react-query, react-router 7; legacy Chakra/Redux code unreachable from the router.
- Checks run: server typecheck pass, 81/81 unit tests; client tsc pass, 15/15 tests, oxlint 0 errors / 6 warnings.

## What already matches the brief
- Teacher uploads an assignment PDF → LLM generates objectives → concepts → question bank (`server/src/services/assignmentBlueprint.service.ts`).
- Adaptive voice viva with concept selector, policy, question bank (`server/src/services/adaptive/*`).
- Per-concept deep analysis with evidence citations, misconceptions, missing evidence (`conceptAnalysis.service.ts`) and weighted scoring 0–100 (`conceptScoring.service.ts`).
- Teacher attempt view with transcript and evidence (`client/src/pages/teacher/AttemptDetail.tsx`).
- Live pipeline: browser loudness-based speech start, ElevenLabs VAD commit (default 1.2 s silence), fast classifier ≤3 s, bank question, OpenAI TTS streamed as MP3.

## Gaps against the brief
- Teacher must review and publish the plan (review gate in `assignment.controller.ts`) — brief wants zero teacher work.
- No per-student **schedule**: one window opensAt→dueAt; student starts any time.
- Duration: single max 5–15 min; `targetDurationMinutes` unused at runtime; no 5-min minimum; no understanding-based extension.
- Score is 0–100, not /10. No per-answer "wrong answer + why" view; misconceptions are per concept.
- Latency path is serial: classifier (≤3 s) → maybe custom question (≤1.8 s) → full TTS request; VAD 1.2 s silence fixed.
- Known bug: concept analysis exhausting 3 attempts permanently blocks evaluation; teacher retry cannot recover.
- Students reaching end-of-time while disconnected lose the attempt with no evaluation.

## Existing docs
DESIGN.md, PRODUCT.md (stale), PROJECT_CONTEXT.md (stale), docs/CURRENT_PIPELINE.md (accurate), docs/archive/.
No specs/, design/, .claude/, AGENTS.md, CLAUDE.md.

## Round 5 survey (2026-12-15)

Read from the 1440 px and 390 px baselines in `client/e2e/visual.spec.ts-snapshots/`, `client/src/main.tsx` and `design/README.md`.

- Looks rejected so far: ledger (white, serif), midnight (dark, many colours), product (grey, one blue), and now paper + signal (sage, forest, Bricolage Grotesque).
- The sage tint covers canvas, sidebar and notices, so nothing stands out. Headings are heavy with tight letter spacing.
- A focus outline is drawn around the page title. `RouteFrame` in `client/src/main.tsx` focuses the h1 after navigation. Keep the focus for screen readers and remove the visible box.
- The sidebar background stops at 900 px on long pages in the full-page baselines.
- My interviews: "What it's like" and the setup check come before Start interview. On a phone Start is about 1,500 px down.
- Student pages today: My interviews, Courses, Join class, Live interview. Students see no marks or feedback, only "Your teacher will receive the results".
- Spec numbers 00-99 are used. The runner and validator must accept three digits before new specs are added.

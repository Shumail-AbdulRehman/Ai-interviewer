# Classroom oral-assessment frontend

React, TypeScript and Vite application with Supabase authentication, a shared academic workspace, and teacher/student routes.

## Product flow

Teachers create classrooms, approve students, upload an assignment PDF and review a lightweight assessment plan before publication. The editor supports 4–7 objectives with title, description and 2–6 expected-knowledge items. Students read the assignment, check their audio and start an oral interview. There is no student solution upload or repository-link step.

Completed interviews expose a student score page at `/student/attempts/:id/result`: overall score, objective scores, strengths and areas to improve. Teachers retain evidence-linked review, full transcripts, primary-attempt selection and explicit retakes. Historical qualitative assessments are identified without inventing numeric grades.

## Deadline behavior

The deadline is the latest activation time. Already-active interviews run on their own session clock. The UI uses the backend's `effectiveStartDeadline` for an individual retake and removes start actions at that time. Reservation, activation and resource authorization remain server responsibilities.

## Local commands

Run from `client/`:

```sh
npm ci
npm run dev
npm run build
npm test
npm run lint
npm run test:workflow
npm run test:a11y
npm run test:ui
```

Use `.env.example` for configuration. Supabase browser settings are required for authentication. Do not put server keys in `VITE_*` variables.

## Browser fixtures

Playwright tests use synthetic user sessions and intercepted API responses; they do not authenticate against Supabase or call AI/storage providers. The harness requires `VITE_SUPABASE_URL` in `.env` to match the application's local storage key and system Chrome at `/usr/bin/google-chrome` (see `playwright.config.ts`). Tests start a local Vite server on port 4173.

Run browser suites sequentially: their server lifecycle and artifacts directory are shared. `npm run test:ui:update` updates screenshot baselines after deliberate UI changes; inspect captures in `e2e/artifacts/` before accepting them.

These checks validate UI contracts and interactions, not real microphone quality, backend authorization, provider outputs or live database behavior. Those require server integration/provider testing.

### `viva-round4-auth-layout`
`client/src/layouts/AuthLayout.tsx` — Provides the centered sage auth column, shared form field styling and the `VivaWordmark` used by sign-in, sign-up and onboarding.
**Use instead of:** building another auth layout or repeating the wordmark within the account setup flow.
**Added by:** spec 75.

### `viva-round4-account-pages`
`client/src/pages/SignIn.tsx`, `client/src/pages/SignUp.tsx` and `client/src/pages/RoleOnboarding.tsx` — Present the existing auth and role selection flows with round-4 page heads, buttons and notices.
**Use instead of:** rebuilding account forms or their return-to and role selection flows.
**Added by:** spec 75.

### `viva-round4-classroom-pages`
`client/src/pages/JoinClassroom.tsx`, `client/src/pages/teacher/ClassroomCreate.tsx`, `client/src/pages/teacher/ClassroomOverview.tsx` and `client/src/pages/teacher/ClassroomRoster.tsx` — Present invitation states, classroom creation, assignments and roster management with round-4 headings, fields, notices and semantic tables.
**Use instead of:** duplicating classroom forms, membership screens or the roster review flow.
**Added by:** spec 75.

### `viva-round4-invite-students`
`client/src/components/viva/InviteStudents.tsx` — Keeps invitation rotation, the accessible confirmation and clipboard fallback together with the round-4 link field and dialog sizing.
**Use instead of:** generating or copying class invites directly in a page.
**Added by:** spec 75.

### `viva-round4-other-pages-tests`
`client/tests/otherPagesRound4.test.ts` and `client/tests/otherPagesRound4.test.tsx` — Render the account and classroom routes with seeded data and check headings, token styles, form controls, notices, table semantics and action destinations.
**Use instead of:** needing an auth provider or classroom API to verify the page markup.
**Added by:** spec 75.

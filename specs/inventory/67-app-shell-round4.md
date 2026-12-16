### `viva-round4-app-shell`
`client/src/layouts/AppShell.tsx` — Renders the 292 px desktop sidebar, role-specific navigation, compact top bar, course switcher, and grouped assignment links with shared progress ticks. Uses cached Viva reads to select the current assignment and course on nested and direct routes. The desktop creation link is labeled “Create assignment” and preserves the selected course.
**Use instead of:** page-level course navigation, a separate assignment sidebar, or duplicated progress displays.
**Added by:** spec 67.

### `viva-round4-shell-render-tests`
`client/tests/appShellRound4.test.tsx` and `client/tests/appShellRound4.test.ts` — Render the routed shell with seeded React Query data and verify assignment grouping, status, tick proportions, current assignment, and role navigation, including the course-scoped creation link and its distinct label.
**Use instead of:** a browser or live API for shell markup and route-selection unit tests.
**Added by:** spec 67.

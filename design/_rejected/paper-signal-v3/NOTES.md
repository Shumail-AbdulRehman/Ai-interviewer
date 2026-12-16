# v3 — polish (round 4, 2026-12-12)

Copy of v2, critiqued at 1440px and 390px, then fixed. Changes are the "v3 polish" block at the end of `styles.css`
plus one copy fix in `plan.html`.

## Fixed
- `[hidden]` was overridden by `display: grid` on the change-mark form (it showed while closed): `[hidden]` now always wins (fixed in v1 too).
- Mobile top bar: "New assignment" wrapped onto two lines; it's hidden in the mobile bar (Home has it as the page action), nav items no longer wrap.
- Mobile page actions wrapped unevenly beside the back link: actions now take the full row and share it.
- Mobile live screen: "Leave" dropped to its own line; the topic label is hidden on small screens (bars remain, with an aria-label).
- Mobile live controls: "Done answering" is now the full-width first control; "Repeat question" and "I need a moment" share the row below; the time-left line only appears when there's something to say.
- Report on mobile: smaller avatar, score and verdict so the summary fits above the fold.
- Topics page: the "Language" figure read awkwardly; now "English questions · answers in Urdu, English or both".

## Checked and left
- Contrast: `ink-3` on `sidebar` ≈ 5.1:1, on `canvas` ≈ 5.6:1; clay-ink on clay-tint and ochre-ink on ochre-tint pass AA.
- Verdicts are never colour alone: understood = solid forest, partly = ochre hatching, not understood = solid clay, and every chart has a text label or aria-label.
- Reduced motion: every animation in `motion.css` has a rest state; the spinner becomes a slow fade.
- The pulsing "interviewing now" marker is kept on purpose: it only appears for interviews that are actually live.

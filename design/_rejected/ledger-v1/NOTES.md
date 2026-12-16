# v1 — gpt-taste stage (2026-12-10)

## Direction
"The examiner's ledger": an academic instrument, not a SaaS dashboard. Editorial serif for headings and every
student quote and score; a quiet grotesk for interface text; hairline-ruled tables instead of cards; one examiner's
highlighter colour that marks exactly the words a student got wrong.

## Type and colour (and why)
- Display / quotes / scores: **Source Serif 4** — reads as academic and makes a student's own words look like evidence.
- Interface: **Satoshi** (gpt-taste list) — Geist was the first pick and was flagged by impeccable as overused; Inter is banned by gpt-taste.
- Urdu script: **Noto Naskh Arabic**, RTL isolated.
- Palette: cool ledger grey paper (#f2f4f6) with white working surfaces. A warm cream paper was tried first and rejected as an "AI tasteful default" (impeccable `cream-palette`).
- Ink near-black (#141a21) for primary actions; accent blue-black (#1f3352) used only for focus and "examiner speaking".
- Verdicts: understood #3f6b34, partly #85560a, not understood #a3362c, each on its own tint, all ≥ 4.5:1.
- Highlighter #f3e3a0 for wrong-answer quotes.

## Deviations from gpt-taste (deliberate)
gpt-taste prescribes a marketing page (AIDA hero, bento grid, scroll-pinned imagery, picsum photos, glass nav).
These are working app screens and the brief bans decorative imagery and glassmorphism, so only its craft rules were
applied: randomised font choice from its list, no meta-labels, button contrast, no emoji, wide headings.
The simulated RNG pick was: typography = Satoshi (after Geist rejected); hero = editorial split (used as page-head
with actions right); components = none from the arsenal (all landing-page specific).

## Fixes made during the stage
- `--ink-3` #767b82 → #5b636d and `--partial` #9a6408 → #85560a (failed WCAG AA).
- `.live` class collided with `.status.live`; status renamed to `.status.active`.
- Figures strip given an inset so text never touches a rule.

## Known v1 limits (for v2/v3)
- Native date inputs show browser locale formats.
- No empty, loading, error or "plan still being prepared" states yet.
- Mobile gradebook table is not adapted.

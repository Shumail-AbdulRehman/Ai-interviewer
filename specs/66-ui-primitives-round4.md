# Spec 66 — Round-4 UI primitives

**Status:** Done
**Depends on:** 65
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** `client/src/components/viva/ui/UnitChart.tsx`, `client/src/components/viva/ui/ScoreHistogram.tsx`, `client/src/components/viva/ui/MetricStrip.tsx`, `client/src/components/viva/ui/StatusTag.tsx`, `client/tests/uiPrimitivesRound4.test.tsx`, `specs/inventory/66-ui-primitives-round4.md`
**Reuses:** `client/src/components/viva/ui/`, `specs/DESIGN-SYSTEM.md`, `design/v3/results.html`, `design/v3/report.html`, `design/v3/states.html`

## Goal

Give every screen spec the same small set of building blocks, styled exactly as
[Component conventions](DESIGN-SYSTEM.md#component-conventions) describes.

## Scope

- Restyle the existing primitives: Button (primary forest, secondary, ghost, danger; sizes sm/default/lg; the old
  blue variant becomes primary), VerdictMark (hatched partly), ScoreText, Notice (neutral, forest, ochre, clay),
  PageHead (back link, actions, title, meta row), SectionHead, SegmentedFilter, Avatar, Spinner,
  ProgressSegments (sidebar tick), EmptyBlock, Card (raised panel; used sparingly), TopicBar.
- Add: UnitChart (one square per student, counts as an aria-label, wipe-in), ScoreHistogram (0–10, clay below 5,
  median line and label, grow-in), MetricStrip (cells split by rules, optional clay/forest value, live marker),
  StatusTag (dot + text variants of the design system).
- Keep existing props working so current pages still compile; add new props rather than renaming old ones.
- This spec may edit these existing files and their unit tests: every file in `client/src/components/viva/ui/`.

## Explicit non-scope

- Page layouts → specs 67–75.

## Steps

1. Read the design system and the cited v3 screens.
2. Write failing render tests for each new component and each restyled variant, then implement until they pass.
3. Run the whole client unit suite, `tsc -b`, lint and build; record results in the Log.

## Done when

- [x] UnitChart renders one square per student in understood → partly → not order with a counts aria-label. [unit]
- [x] ScoreHistogram renders 11 bars, clay below 5, and a median label. [unit]
- [x] StatusTag renders every status of spec 59 §5 with text, never colour alone. [unit]
- [x] Button, Notice and VerdictMark render every listed variant with round-4 tokens only. [unit]
- [x] `cd client && npm test && npx tsc -b && npm run lint && npm run build` pass (lint: 0 errors). [static]

## Log

- **2026-12-13** — Added UnitChart, ScoreHistogram, MetricStrip and StatusTag to the shared UI exports. Restyled the existing primitives with the round-4 tokens and motion. TopicBar uses UnitChart with visible counts, and ScoreHistogram reuses the existing bin scaling. StatusTag accepts the existing class status type and an optional display label for the caller's formatted retake deadline.

  The new PageHead layout is opt-in through `back` or `layout="round4"` to preserve the 26px title regression for current screen callers during the rollout. Added `client/tests/uiPrimitivesRound4.test.ts` as a unit-test entry because the existing npm glob loads `.test.ts` files. It uses Vite to load the owned `.test.tsx` render tests without adding dependencies or editing package scripts. The segmented filter uses the approved `shadow-raise` token for its selected item, and low-score text uses `clay-ink` for contrast.

  All nine initial render cases failed before implementation. The final focused run passed 9/9, and the full client suite passed 124/124 with no skips. Client typecheck passed, including a separate check of the new test pair. Client lint finished with zero errors and 17 existing warnings. The production build passed with the existing chunk-size advisory. The compiled CSS contains the new primitive styles and utilities.

  No requirements-tagged checks to defer. GitHub issue and PR steps were skipped because the repository has no remote.

### `viva-unit-chart`
`client/src/components/viva/ui/UnitChart.tsx` — `UnitChart({ understood, partly, notUnderstood, index? })` shows a square per student in verdict order, with accessible counts and a staggered wipe. `TopicBar` uses it and adds visible counts.
**Use instead of:** drawing individual verdict tiles or calculating chart accessibility text in screens.
**Added by:** spec 66.

### `viva-score-histogram`
`client/src/components/viva/ui/ScoreHistogram.tsx` — `ScoreHistogram({ distribution, median })` displays the eleven score bins, their counts, the below-five split, and an optional median marker. Pass the class distribution and nullable median directly.
**Use instead of:** building a second score distribution, scaling the bars in a page, or positioning a median marker by hand.
**Added by:** spec 66.

### `viva-metric-strip`
`client/src/components/viva/ui/MetricStrip.tsx` — `MetricStrip({ metrics, index? })` accepts cells with `label`, `value`, optional `detail`, `tone` and `live`. It provides responsive rules and the animated live marker.
**Use instead of:** adding card grids for adjacent metrics or styling individual metric cells.
**Added by:** spec 66.

### `viva-status-tag`
`client/src/components/viva/ui/StatusTag.tsx` — `StatusTag({ status, needsReview?, label? })` uses the class row status type, also supports `scheduled`, and renders visible status text with its marker. Pass a formatted `label` to include the retake deadline.
**Use instead of:** building page-level status maps and dot styles.
**Added by:** spec 66.

### `viva-round4-shared-primitives`
`client/src/components/viva/ui/index.ts` — Exports the new primitives and the existing shared components restyled for round 4. `PageHead` takes `back={{ label, to }}` or `layout="round4"` for the new header. `ProgressSegments` takes `showSummary={false}` for a standalone sidebar tick. `VerdictMark` defaults to the table size, and `VerdictLabel` supplies the smaller mark beside text.
**Use instead of:** restyling these primitives or rebuilding a round-4 page heading in an individual screen.
**Added by:** spec 66.

### `viva-ui-primitives-render-tests`
`client/tests/uiPrimitivesRound4.test.tsx` and `client/tests/uiPrimitivesRound4.test.ts` — Render shared primitives through React's static renderer. The TypeScript entry loads the JSX cases through Vite for the existing Node unit suite.
**Use instead of:** adding a DOM dependency or duplicating the component fixtures in page tests.
**Added by:** spec 66.

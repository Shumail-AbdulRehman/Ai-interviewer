## 72 Topics page

### `viva-topics-round4-tests`

`client/tests/topicsRound4.test.tsx` — Renders the routed Topics page with cached fixtures to verify the header, metrics, topic order, PDF sources, judging lists, bilingual first questions, and guide states. The existing `client/tests/topicsModel.test.ts` entry loads it through Vite.
**Use instead of:** duplicating the Topics render setup or calling the guide API to verify display behavior.
**Added by:** spec 72.

# Spec 29 — Topics page (what the AI checks)

**Status:** Done
**Depends on:** Spec 07, Spec 13
**Model:** Light — `claude-haiku-5-5` · `gpt-6-luna` · `gemini-3.5-flash-lite`
**Issue:** —
**Owns:** `client/src/pages/teacher/Topics.tsx`, `client/src/lib/topicsModel.ts`, `client/tests/topicsModel.test.ts`, `specs/inventory/29-topics-page.md`
**Reuses:** `design/v3/plan.html`, `client/src/components/viva/ui/`, `client/src/api/viva.api.ts`

## Goal

The teacher can read exactly what each student is judged on: the topics taken from their PDF, where each comes from,
what understanding looks like, and the common wrong ideas the examiner listens for. Read-only.

## Scope

- Layout from `design/v3/plan.html`: page head (assignment title, PDF name, "Topics taken from your PDF"); one section
  per topic: `h2` name, core/extra badge, source ("Section 3.2, page 4"), "A student understands this when they can"
  list (understanding points), "Common wrong ideas we listen for" list (wrong beliefs), the opening question in a
  `surface-2` inset with the Urdu font where needed. Core topics first.
- A short explainer line at the top: "Core topics count double. The examiner asks follow-up questions until each topic
  is clear."
- States: loading, error notice, guide missing while preparing → "Topics appear when preparation finishes."
- `topicsModel.ts`: ordering (core first, guide order within), source label formatting.

## Explicit non-scope

- Editing topics → spec 00 (decided out of scope). Routes → spec 32.

## Reuse first

- Spec 13 components and `vivaKeys.topics`.

## Steps

1. Model + tests. 2. Page.

## Done when

- [x] `node --experimental-strip-types --test tests/topicsModel.test.ts` passes: core topics come first with guide
      order kept; a source with section and page formats as "Section 3.2, page 4"; with only a page "Page 4". [unit]
- [x] `npm test` (client) passes with 0 failures; count in the Log. [unit]
- [x] Heading levels go h1 → h2 → h3 without skips (checked by reading; noted in the Log). [static]
- [x] `specs/inventory/29-topics-page.md` lists the page and model. [static]
- [x] `npx tsc -b` and `npm run lint` pass with 0 errors and no new warnings. [static]
- [x] `npm run build` passes. [static]

## Log

- **2026-12-11** — Built the read-only Topics page with core topics first, PDF citations, understanding points,
  wrong beliefs, and opening questions in a surface-2 inset. Reused shared Viva components and the report's
  Urdu text runs. The two lists sit side by side on desktop and stack on narrow screens.
- The Topics DTO carries the PDF name and guide. The page reads the assignment title through the existing class
  query and uses the prototype's title while the assignment title is unavailable. The API signals a missing
  guide with `TOPICS_UNAVAILABLE`. The page shows the preparation notice and a refresh action for that state.
  The citation formatter recognizes the PDF extractor's `Page 4` fallback and preserves named headings.
- All 5 focused tests and all 75 client unit tests passed with 0 failures and 0 skips. `npx tsc -b`,
  `npm run lint`, and `npm run build` passed. Lint had 0 errors and the same 27 baseline warnings.
  Source inspection confirmed one h1 from `PageHead`, an h2 per topic, and h3 headings for the lists and opening
  question. The inventory lists the page, model, and tests.
- No Done-when items required deferral. Route wiring and browser coverage belong to specs 32 and 33.
  GitHub issue and PR steps were skipped because the repository has no remote.

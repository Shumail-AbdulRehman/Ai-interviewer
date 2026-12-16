# Spec 100 — Round 5 design decisions

**Status:** Done
**Depends on:** 99
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** —
**Reuses:** `design/v3/`, `design/README.md`, `docs/planning/intake.md`

## Goal

Record what was decided for the round 5 redesign, so no later spec has to decide it again.

## Scope

1. **Look:** clean and sharp with one deep blue, as in `design/v3`, approved by the user on 2026-12-15.
2. **Students see no marks and no feedback.** Their charts use progress, deadlines and interview length only.
3. **A teacher works by course:** all courses, then one course with Overview, Assignments and Students.
4. **Server:** two read-only endpoints (spec 102). No database change. The user approved this with the design.
5. **Styles:** the approved class names and rules are written once in `client/src/styles/viva.css` with tokens, and pages use them. This
   replaces the earlier rule against reusing the prototype's styles, because the approved design is defined there. Scripts are not copied.
6. **Roll numbers are gone:** the server has never had any.
7. **Transcript:** the report gets its own full transcript section, shown as a chat, not behind a button (user request, 2026-12-15).
8. **Who builds:** Claude, at the user's request on 2026-12-15, for this set only.
9. **Not in this set:** socket behaviour, marking, voice, sharing or printing transcripts, and transcripts for students.

Options not taken: marks for students (the user chose to keep it as now), a chart library (the six small charts do not need one), and
one request per assignment for the course charts (slow for a teacher with many courses).

## Explicit non-scope

- Writing any code → spec 101.

## Steps

1. Record the decisions above.

## Done when

- [x] The decisions are written here and the approval is in `docs/planning/intake.md`. [static]

## Log

- **2026-12-15** — Recorded by the planning session after the user approved `design/v3` and asked Claude to build it. No issue or PR: the repository has no remote.

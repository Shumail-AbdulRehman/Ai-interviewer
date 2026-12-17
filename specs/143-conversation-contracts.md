# Spec 143 — Contracts and settings for the new style

**Status:** Done
**Depends on:** 142
**Model:** Standard — `claude-sonnet-5-5` · `gpt-6.2-sol` · `gemini-3.8-flash`
**Issue:** —
**Owns:** `server/tests/vivaConversationContract.test.ts`
**Reuses:** `server/src/viva/contracts/coverage.ts`, `server/src/config/env.ts`, `client/src/lib/vivaTypes.ts`

## Goal

The stored details, the message fields and the setting that later specs share exist and are checked.

## Scope

- A stored question may say at which step it was made simpler: `simplified`, 1 to 3. A stored answer may say that the interview was given more time then: `extended`, true. Old records without them still read.
- `ready` may carry `speechRate`. `topic.progress` may carry `closingNotice`, for when the interview gets more time. Both are optional, because old tabs ignore extra fields but treat an unknown message as a fault.
- New setting `VIVA_SPEECH_RATE`: 0.8 to 1, default 0.9. An empty line means the default.
- This spec may edit: `contracts/coverage.ts`, `env.ts`, `.env.example`, the frame types in `server/src/viva/live/session.ts`, and `client/src/lib/vivaTypes.ts`.

## Explicit non-scope

- Sending the new fields → spec 154.
- Reading them in the browser → spec 152.

## Reuse first

- `readQuestionDetails` and `readAnswerDetails`, which already drop unknown or broken values.

## Steps

1. Add the fields and the setting.
2. Test good, broken and missing values.

## Done when

- [x] `cd server && node --import tsx --test tests/vivaConversationContract.test.ts` passes: steps 1 and 3 are kept, 0, 4 and text are dropped, an old record reads as before, and rates 0.7 and 1.1 are refused. [unit]
- [x] `cd server && npm test` passes with 0 failures. [unit]
- [x] `cd server && npx tsc --noEmit && npm run build` passes. [static]
- [x] `cd client && npm run build` passes. [static]

## Log

- **2026-12-17** (Claude, at the user's request) — New optional fields and `VIVA_SPEECH_RATE`.

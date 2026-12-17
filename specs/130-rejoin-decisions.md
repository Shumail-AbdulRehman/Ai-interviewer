# Spec 130 — Decisions for continuing after a lost connection

**Status:** Done
**Depends on:** 129
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** —
**Reuses:** `docs/research/rejoin-current-state.md`, `ARCHITECTURE.md#live-socket-protocol`

## Goal

What happens when a student's internet drops is decided before any code. The student continues at the same question, inside clear limits.

## Scope

- **Total offline time: 5 minutes for one interview** (user, 2026-12-17). All disconnections count together. The timer runs only while the student is offline. Lost: 2 minutes for each drop, without an end (today).
- **Three returns** (user). The fourth disconnection ends the interview. A drop shorter than 30 seconds does not use up a return, but its time still counts for the 5 minutes. After the third return, a new drop may still last up to 30 seconds.
- **The interview clock stops while the student is offline** (user). They come back with the same time left.
- **At the limit, mark and warn** (user). What was said is marked as incomplete, so topics that were never asked do not lower the mark. The teacher sees why and can give a retake from the report. Lost: an automatic retake, because it can be misused.
- **Same question again.** Saved answers stay. A half-spoken answer is dropped and its question is asked again, as today.
- **Closing the tab, reloading or losing power counts as a disconnection.** The server cannot tell them from lost internet. Pressing Leave still ends the interview at once.
- **A disconnection starts when the server last heard from the student**, not when it noticed. It notices within 20 seconds, so at least 10 seconds of a short drop are left to return.
- **Known risk:** a student can disconnect to look up an answer. The limits keep it small and the teacher sees every disconnection. Asking a different question on return was left out, because a fair student would lose a question.
- **Fixed numbers in one server file, not settings.** The website gets them from the server.
- **No new design round.** The screens use the approved design v3.

## Explicit non-scope

- Changing the 2 minutes a student has when saving the end of an interview fails → spec 133 keeps it as it is.
- Going live → spec 141 records it as waiting for the user.

## Reuse first

- Rejoining, replaying the stored messages and the cleanup of abandoned interviews already exist. See the research note.

## Steps

1. Record the decisions above.

## Done when

- [x] The decisions, the alternatives that lost and who decided them are in this file. [static]

## Log

- **2026-12-17** — Written by Claude from the user's answers. Planning only; nothing is built.
- **2026-12-17** — The user also removed the limit for one network address completely. Only the limit for the whole server stays.

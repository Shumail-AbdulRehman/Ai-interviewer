# Spec 142 — Decisions for a more conversational examiner

**Status:** Done
**Depends on:** 141
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-astra` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** —
**Reuses:** `docs/research/conversation-style-current-state.md`

## Goal

One place records how the examiner should talk, what the user decided and which ideas lost.

## Scope

- **The test is about the concept, not about the question's wording** (user). When a student does not understand a question, they get the SAME question in easier words, with an example that explains the question. Never a question about an easier idea.
- **Three steps, then move on kindly** (user). 1: easier words. 2: an everyday example, then the same question. 3: the same question in small parts, one part at a time. Asking for this never counts as "I don't know" and never changes the marks.
- **Recognised by meaning, not by a list of phrases** (user). The model decides, in any language.
- **One question at a time** (user). Two short facts may share a question. A "why" or "how" always stands alone.
- **Short and easy** (user). A question has at most 16 words, the opening clause at most 8.
- **The waiting times stay as they are** (user: "current implementation is correct"): a kind line after 10 seconds, giving up after 25 seconds, 30 extra seconds when the student asks for time.
- **A little slower** (user). 0.9 of normal speed, done in the browser. AssemblyAI refuses any other speed than 1, so it cannot be done there. This also works for ElevenLabs and for clips that are already recorded, and it costs nothing.
- **Up to 15 minutes, only when needed** (user). The plan for each interview stays as it is today. It gets more time only while important points are still open.
- **Different questions for different students, the same concepts** (user). The first question, the order of the topics, the kind of follow-up and the everyday example differ. The points that are checked and the marking do not.
- **A separate model call makes a question simpler.** Today one prompt judges and rewords at once, and the small model mixes them up: it asked a student to say the question in easy words.
- **Less "You said".** 60 of 115 live questions began with it.
- **No paid test runs** (user). Real quality is proven by the user's own interview.
- **Courses that exist keep their prepared questions** (the user's earlier wish). They still get everything that happens live.

## Explicit non-scope

- Waiting longer before or after an answer → spec 142 decides to leave it.
- Going live → spec 156 records it as waiting for the user.

## Reuse first

- The measurements of 12 real interviews in `docs/research/conversation-style-current-state.md`.

## Steps

1. Record the decisions above.

## Done when

- [x] The decisions, the alternatives that lost and who decided them are in this file. [static]

## Log

- **2026-12-17** (Claude, planner) — Recorded from the user's messages and answers. Lost: an easier question at step 3 (the user: "not an easy question"), speed in the voice service (refused by AssemblyAI), a fixed 15 minutes for everyone (longer and more costly without a reason), raising the waiting times.

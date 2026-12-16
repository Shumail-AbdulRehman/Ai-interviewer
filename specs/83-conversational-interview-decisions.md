# Spec 83 — Conversational interview decisions

**Status:** Done
**Depends on:** 76
**Model:** Heavy — `claude-opus-5-5` · `gpt-6.2-sol` · `gemini-3.1-pro-preview`
**Issue:** —
**Owns:** —
**Reuses:** `docs/research/conversational-interview-diagnosis.md`, `docs/research/conversational-interview-research.md`, `docs/planning/intake.md`

## Goal

Record the decisions that turn the viva into a spoken conversation that ends answers by itself and digs into weak or
half answers, so specs 84–99 build one design.

## Scope

Decisions. Items marked (user) come from the 2026-12-14 intake.

1. **Automatic end of answer (user).** No "Done answering" button. Our server decides, using how long no **new words**
   have appeared and how finished the sentence sounds. Loudness alone never keeps an answer open.

   | What we heard | Wait after the last new word |
   | --- | --- |
   | Sounds finished (turn probability ≥ 0.8) | 0.6 s |
   | Unsure (0.4 to 0.8, or no probability) | 1.2 s |
   | Sounds unfinished (< 0.4, or ends in a filler or joining word) | 2.5 s |
   | Any case, maximum | 4 s |

   Spec 84 measures these and spec 98 tunes them.
2. **Late words are never lost.** The microphone stays on until the examiner's voice starts. New words in that gap
   cancel the reply and join the same answer.
3. **No interrupting the examiner (user).** The microphone is off while the examiner speaks, as in spec 45 §7.
4. **One transcription connection per interview**, kept open, instead of one per answer.
5. **Track every understanding point**: `none`, `partly`, `met` or `contradicted`. Target the next question at the
   weakest point: contradicted first, then partly, then not yet discussed.
6. **Dig until clear (user).** Up to 5 follow-ups per topic. Leave a topic when every point is met, two follow-ups in
   a row add nothing, or the student is stuck twice. Then return once to weak topics, with at most 2 questions each.
7. **Length (user).** Planned length 8 to 11 minutes for a normal guide, hard stop at 12. A student who shows
   everything finishes early. This replaces the 10-minute cap of spec 45 §8 and its rule to stop at the first clear
   outcome.
8. **A technical problem never skips a topic.** Order: the live reply, the prepared follow-up for the target point,
   the easier question, then repeating the question. Only two failures in a row on one topic move on, and that flags
   the interview for teacher review.
9. **One spoken reply.** The examiner may first mirror the student's words in a short neutral clause, then asks one
   question: at most 2 sentences and 40 words. It still never says right or wrong, teaches or hints. A bad part is
   dropped, not the whole turn.
10. **One model call per answer**, in this order: decision line, spoken line, then point updates. Speech starts before
    the updates arrive, so tracking adds no wait.
11. **Fair marking.** Points the interview never reached because of time or a fault are `not_asked` and cost nothing.
    Only ideas the student brought up earn credit.
12. **Speed target** from the student's last word to the examiner's voice: median ≤ 1.5 s, 95th percentile ≤ 3 s.
13. **Real measurements are a gate.** Spec 99 cannot be Done while the live results of specs 84 and 98 are missing.

Alternatives rejected: a speech-to-speech model (less control over questions and over exact Urdu quotes used as
evidence); a hosted voice-agent framework (a rewrite of a working socket layer); raising the judge time limit alone
(fixes skipped follow-ups, not turn-taking or depth); tuning the loudness threshold (every room and laptop differs).

## Explicit non-scope

- Interrupting the examiner mid-sentence → spec 83 (decided: not in this round).
- Changing the visual design beyond removing the button → spec 97.

## Steps

1. Read the diagnosis, the research notes and the intake answers.
2. Record each decision and the alternatives that lost.

## Done when

- [x] The 13 decisions are recorded and linked from `specs/README.md`. [static]

## Log

- **2026-12-14** — Recorded by the planning session after reproducing the room-noise and judge-failure behaviour against
  the real session code. No application code was changed.

### `viva-point-follow-ups`
`server/src/viva/guide/generateTopicGuide.ts` — Writes, checks and repairs one recorded follow-up per understanding point in both languages. The clips are keyed `point_follow_up:<id>` and `point_follow_up_en:<id>`.
**Use instead of:** a generic "why?" question when the live reply fails.
**Added by:** spec 86.

### `viva-return-phrases`
`server/src/viva/audio/phrases.ts` — Phrase families `holding` (slow reply) and `revisit` (going back to a topic).
**Use instead of:** new fixed phrases in the session.
**Added by:** spec 86.

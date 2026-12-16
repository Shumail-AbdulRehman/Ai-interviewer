### `viva-hindi-script`
`server/src/viva/live/hindiScript.ts` — `toReadableText` writes Devanagari transcripts as Roman Urdu and restores English terms.
**Use instead of:** another transliteration map.
**Added by:** spec 87.

### `viva-turn-intent`
`server/src/viva/live/turnIntent.ts` — Matches requests such as "I don't know" in every script; also `endsUnfinished` and `isHesitation`.
**Use instead of:** regular expressions for requests elsewhere.
**Added by:** spec 87.

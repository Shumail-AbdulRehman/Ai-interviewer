### `transcript`
`client/src/components/viva/Transcript.tsx` — the searchable transcript section; its logic is in `client/src/lib/transcriptModel.ts`.
**Use instead of:** a dialog or link to a transcript.
**Added by:** spec 111.

### `spoken-text`
`client/src/components/viva/SpokenText.tsx` — text that may mix English and Urdu.
**Use instead of:** `bdi` or an own `dir`, which break the word order.
**Added by:** spec 111.

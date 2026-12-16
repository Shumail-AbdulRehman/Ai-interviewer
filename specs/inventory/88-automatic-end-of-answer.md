### `viva-endpoint`
`server/src/viva/live/endpoint.ts` — Decides when an answer is over from new words and the provider's turn probability. `createSoundDetector` follows the room's noise level.
**Use instead of:** a silence timer or a loudness threshold in the session.
**Added by:** spec 88.

### `viva-coverage-contract`
`server/src/viva/contracts/coverage.ts` — Point statuses, tolerant reading of point updates, reply failure codes, answer endings, and the optional details stored in a message's `timing`.
**Use instead of:** reading `timing` JSON directly or adding a second status list.
**Added by:** spec 85.

### `viva-conversation-settings`
`server/src/config/env.ts` — `VIVA_WAIT_*`, `VIVA_REPLY_*` and `ELEVENLABS_STT_LANGUAGE`, checked at startup, shorter waits first.
**Use instead of:** constants for waits inside live modules.
**Added by:** spec 85.

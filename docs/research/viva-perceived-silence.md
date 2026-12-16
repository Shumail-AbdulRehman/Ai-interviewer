# Viva perceived silence at the browser

## Results

| Real interviews | Turns observed | Usable samples | Excluded turns | p50 target | p95 target |
| ---: | ---: | ---: | ---: | --- | --- |
| 0 | 0 | 0 | 0 | Unmeasured (< 1.0 s) | Unmeasured (< 2.0 s) |

Both targets await real interview measurements. The unit tests use fake audio, providers, and browser playback
to exercise the timing protocol. Deferred: needs ElevenLabs API key and voice ID, OpenAI API key, PostgreSQL
test database, recorded Urdu/English audio.

## Timing basis

The browser timestamps the last loud microphone chunk seen by the Viva hook once the speech gate opens.
The final caption freezes that timestamp for the answer. Each examiner audio item has an ID, and playback
reports its first onset once. Media Source uses the media element's first `playing` event. Buffered playback
confirms that the Web Audio render clock has advanced beyond the source start and estimates the start on the
browser clock. Both measurements use the same browser monotonic time origin as the microphone observation.
The 20 ms chunks, RMS threshold, main-thread delivery, and browser render and output buffering all limit how
closely the measurement approximates the acoustic gap at the microphone and speakers.

The prepared acknowledgement is enqueued ahead of the response. The server associates the first reported
onset with the answer in `firstPlayback` and records the first non-acknowledgement onset in `responsePlayback`.
The response can be a streamed follow-up, prepared probe, next topic opener, or closing. Existing server-side
`firstAudioSentAt` and `audioPlayedAt` track sending and completion. `receivedAt` is diagnostic server time.

Use one `firstPlayback.speechToOnsetMs` value per spoken answer. Exclude turns with no reported onset or
no browser speech timestamp and count both groups. A cancelled clip that had already started contributes
its onset. A cancelled clip with no onset contributes no value, and the first subsequent reported onset
associated with the same answer can supply the sample. Opening and replay audio, reminders, and scheduled
closing after an already-recorded turn are outside that turn's timing window.

## Collection and aggregation

Run real Viva interviews in the test environment with the recorded Urdu, English, and mixed-language answers
fed through the browser microphone path. Capture the server's `viva_turn` JSON logs from those interviews.
Record the interview count, browser and playback path, network conditions, active providers, and how many
answers used manual completion. Include slow valid samples and report coverage and percentiles by playback
path as well as overall, since browser buffering can affect the tail.

Run this from `server/` on the isolated set of real-interview log lines. It uses the latency spike's percentile
helper and retains the exclusion counts alongside the results.

```sh
node --import tsx --input-type=module - real-viva-turns.jsonl <<'JS'
import { readFileSync } from "node:fs";
import { percentile } from "./scripts/latencySpike.ts";

const turns = readFileSync(process.argv[2], "utf8").split(/\r?\n/)
  .filter(line => line.trim())
  .map(line => JSON.parse(line))
  .filter(turn => turn.event === "viva_turn");
const onsets = turns.flatMap(turn => turn.firstPlayback ? [turn.firstPlayback] : []);
const samples = onsets.map(onset => onset.speechToOnsetMs).filter(ms => Number.isFinite(ms) && ms >= 0);
const p50 = percentile(samples, 0.5);
const p95 = percentile(samples, 0.95);
console.log({
  turns: turns.length,
  samples: samples.length,
  missingOnset: turns.length - onsets.length,
  missingSpeechDuration: onsets.length - samples.length,
  p50Ms: p50 ?? null,
  p95Ms: p95 ?? null,
  p50TargetMet: p50 === undefined ? null : p50 < 1_000,
  p95TargetMet: p95 === undefined ? null : p95 < 2_000,
});
JS
```

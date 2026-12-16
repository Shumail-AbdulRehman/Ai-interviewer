# Live latency spike samples

Record 3 to 5 short answers to “Why does a hash table with linear probing need a tombstone when deleting an entry?”
Use spoken Urdu mixed with English technical terms. Include a reply with a natural mid-answer pause so the report
can show whether a strategy commits early. Record yourself or use a consenting speaker, and use neutral filenames.
The recordings go to ElevenLabs, and the judge receives transcript text through OpenAI.

Trim the recordings immediately after the last audible speech. Keep pauses within the answer. The script uses the
send time of the final WAV frame as the speech-end timestamp and supplies up to two seconds of silence itself.
Export each file as a WAV with 16 kHz mono signed 16-bit little-endian PCM. After trimming, you can convert the format
with FFmpeg.

```sh
ffmpeg -i trimmed-answer.m4a -ac 1 -ar 16000 -c:a pcm_s16le /path/to/samples/answer-01.wav
```

From `server/`, provide `OPENAI_API_KEY`, `ELEVENLABS_API_KEY`, and `ELEVENLABS_VOICE_ID` in your environment.
Pick two distinct OpenAI model IDs that support streaming Responses in your account, replacing the example arguments.

```sh
node --import tsx scripts/latencySpike.ts --samples /path/to/samples --models model-a,model-b
```

If the credentials and voice ID are already in `server/.env`, add `--env-file=.env` before `--import tsx`. Keep the
recordings outside version control.

Each sample runs once for each strategy and model pair. The report at `docs/research/latency-spike.md` is replaced
on each run. It includes timing, transcript partials, and turn probabilities. Use sample answers suitable for
sharing in the research report. A failed trial is recorded with the stages it reached, and the script exits
with status 1 after writing the report. The timing endpoint is
the first MP3 byte received by the script, so it excludes playback and any acknowledgement clip.

## Recordings for the conversation checks (specs 84 and 98)

Make these 10 short recordings in the room and with the microphone a student would use. Speak naturally; do not read in one tone.
Stop the recording right after the last word. Convert each one with the FFmpeg command above.

| File | Say | Language | Finished |
| --- | --- | --- | --- |
| `01-en-finished.wav` | "A tombstone marks a deleted slot, so the search keeps going past it." | english | yes |
| `02-en-half.wav` | "Because you cannot just leave the slot empty." | english | yes |
| `03-en-unfinished.wav` | "You need a tombstone because…" and stop there | english | no |
| `04-en-pause.wav` | "The search stops there…" pause 2 seconds "…but only at a truly empty slot." | english | yes |
| `05-en-dontknow.wav` | "I don't know." | english | yes |
| `06-ur-finished.wav` | "Tombstone batata hai ke yahan pehle key thi, is liye search aage chalti rehti hai." | urdu | yes |
| `07-ur-dontknow.wav` | "Mujhe nahi pata." | urdu | yes |
| `08-ur-unfinished.wav` | "Slot ko khali nahi kar sakte kyunke…" and stop there | urdu | no |
| `09-mix-finished.wav` | "Agar slot empty kar dein to linear probing wahin stop ho jati hai." | mixed | yes |
| `10-mix-pause.wav` | "Load factor zyada ho jaye…" pause 2 seconds "…to phir table resize karte hain." | mixed | yes |

Next to them, save `samples.json`. Use one entry per file, and give `pauseAtSec` where there is a pause:

```json
{
  "source": "real",
  "samples": [
    { "file": "01-en-finished.wav", "language": "english", "finished": true },
    { "file": "04-en-pause.wav", "language": "english", "finished": true, "pauseAtSec": 2 }
  ]
}
```

Then run this one command from `server/`. It uses the keys in `server/.env` and stays under its limits.

```sh
node --import tsx scripts/conversationEval.ts --samples /path/to/samples --max-judge-calls 120 --max-audio-minutes 6
```

The result is in `docs/research/conversation-eval-results.md`. To compare language settings and room noise as well, run
`scripts/liveProbe.ts --samples /path/to/samples`, which writes `docs/research/live-probe-results.md`.

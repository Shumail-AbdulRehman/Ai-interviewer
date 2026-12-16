# Examiner voice audition

In the ElevenLabs Voice Library, search for **Urdu** or **Pakistani**, add at least three candidates to **My Voices**, and copy their voice IDs. Use an `ELEVENLABS_API_KEY` with speech synthesis access in the shell environment or in `server/.env`. Voice listing permission is optional.

From the repository root, run:

```sh
cd server
npx tsx scripts/voiceAudition.ts VOICE_ID_1 VOICE_ID_2 VOICE_ID_3
```

You can also pass a JSON file containing an array of ID strings, such as `["VOICE_ID_1", "VOICE_ID_2", "VOICE_ID_3"]`. The path is relative to your working directory.

```sh
npx tsx scripts/voiceAudition.ts --voices-file voices.json --max-calls 60
```

Each voice takes 20 synthesis calls across five lines, two scripts, and two models. The default cap is 60 calls. For more than three voices, raise `--max-calls` to at least 20 times the number of voices. Synthesis starts only when the entire grid fits the cap.

Open [index.html](index.html) in a browser. Keep the generated `clips-*` folder beside the page so its MP3 links resolve. A rerun writes a new clip folder and updates the page. Unavailable clips are marked in the comparison, and the command exits with a failure status if any requests fail.

Compare the same line across voices, models, and scripts. Listen for natural pacing, pronunciation of the name, and the switch between Urdu and English in technical terms. The comparison pairs `eleven_v3_conversational` with the historical `eleven_flash_v2_5` baseline. Flash v2.5 has no native Urdu support, so listen for differences in both scripts. [ElevenLabs model documentation](https://elevenlabs.io/docs/overview/models)

After listening, record the chosen voice ID, examiner gender, and script in the spec 48 Log and in comments in `server/.env.example`.

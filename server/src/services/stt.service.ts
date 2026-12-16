import { toFile } from "openai";

import { openai } from "../lib/openai.js";

export async function transcribeAudio(
  wavBuffer: Buffer,
  signal?: AbortSignal,
  romanUrdu = false,
): Promise<string> {
  const file = await toFile(
    wavBuffer,
    "candidate-turn.wav",
    {
      type: "audio/wav",
    }
  );

  const response =
    await openai.audio.transcriptions.create({
      model:
        process.env.OPENAI_STT_MODEL ??
        "gpt-transcribe",

      file,

      prompt: `
The speaker may use Pakistani Urdu, English, or code-switch between both.
Transcribe the speaker's actual words; do not translate the answer.
Preserve English technical terminology exactly where possible, including:
binary search, queue, stack, pointer, API, database, React, Node.js,
time complexity, space complexity, recursion, hash table, hash map,
deadlock, transaction, enqueue, dequeue, O(n), O(log n), O(1).
${romanUrdu ? "When the speaker uses Urdu or Hindi, write those words in Roman Urdu using Latin letters. Keep English words and technical terms unchanged." : "When the speaker uses Urdu, use Urdu script rather than Devanagari."}
Do not force English answers into Urdu or Urdu answers into English.
Example code-switching: Pehle main array ko sort karunga, then binary search apply karunga.
Example: Rear ko increment karenge aur phir element insert hoga.
Example: I would use a hash map because lookup is approximately O(1).
      `.trim(),
    }, { signal });

  return response.text.trim();
}

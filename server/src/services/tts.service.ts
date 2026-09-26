import { openai } from "../lib/openai.js";

export async function textToSpeech(
  text: string,
  signal?: AbortSignal
): Promise<Buffer> {
  const response =
    await openai.audio.speech.create({
      model:
        process.env.OPENAI_TTS_MODEL ??
        "gpt-4o-mini-tts",

      voice: "marin",

      input: text,

      instructions: `
Speak like a young Pakistani software engineer
conducting a technical interview.

Use natural Pakistani Urdu pronunciation.

Pronounce English technical words naturally in English.

Keep the tone calm, conversational and professional.

Do not sound like a news presenter.

Do not add any words that are not in the input.
      `.trim(),

      response_format: "mp3",
    }, { signal });

  const arrayBuffer =
    await response.arrayBuffer();

  const audio = Buffer.from(arrayBuffer);
  if (!audio.length) throw new Error("TTS returned empty MP3 audio.");
  return audio;
}

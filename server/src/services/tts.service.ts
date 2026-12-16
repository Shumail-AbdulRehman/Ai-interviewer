import { openai } from "../lib/openai.js";

const VOICE_INSTRUCTIONS = `
Speak like a calm Pakistani university oral examiner.
Use natural conversational Pakistani Urdu pronunciation, not overly formal Urdu.
Keep English technical vocabulary in English; never translate or expand it.
Pronounce English technical words naturally in English.
Keep the tone calm, conversational and professional.
Do not sound like a news presenter.
Do not add any words that are not in the input.
`.trim();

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

      instructions: VOICE_INSTRUCTIONS,

      response_format: "mp3",
    }, { signal });

  const arrayBuffer =
    await response.arrayBuffer();

  const audio = Buffer.from(arrayBuffer);
  if (!audio.length) throw new Error("TTS returned empty MP3 audio.");
  return audio;
}

/** Pass provider MP3 chunks through without waiting for the complete question. */
export async function streamTextToSpeech(text: string, signal?: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  const response = await openai.audio.speech.create({
    model: process.env.OPENAI_TTS_MODEL ?? "gpt-4o-mini-tts",
    voice: "marin",
    input: text,
    instructions: VOICE_INSTRUCTIONS,
    response_format: "mp3",
  }, { signal });
  if (!response.body) throw new Error("TTS returned no MP3 stream.");
  return response.body;
}

import { toFile } from "openai";

import { openai } from "../lib/openai.js";

export async function transcribeAudio(
  wavBuffer: Buffer,
  signal?: AbortSignal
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
      language: "ur",

      prompt: `
Pakistani university student answering a software engineering
technical interview.

The speaker naturally mixes conversational Urdu with English.
Write Urdu words in Urdu script, not Devanagari. Keep English terms in English.

Preserve English software engineering terminology in English.

Possible technical words include:
React, Node.js, Express, TypeScript, JavaScript,
authentication, authorization, middleware, API,
Supabase, JWT, PostgreSQL, Prisma, Redis, Docker,
WebSocket, WebRTC, mediasoup, SFU, STUN, TURN,
frontend, backend, database, deployment.
      `.trim(),
    }, { signal });

  return response.text.trim();
}
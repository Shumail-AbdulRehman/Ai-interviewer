import OpenAI from "openai";
import { Agent, fetch } from "undici";

// Node closes an idle connection after 4 seconds, which is shorter than most spoken answers. Opening a new one
// before each live reply costs up to a second, so keep them for a whole interview.
const dispatcher = new Agent({ keepAliveTimeout: 120_000, keepAliveMaxTimeout: 600_000 });

export const openai = new OpenAI({
  timeout: 60_000,
  maxRetries: 1,
  apiKey: process.env.OPENAI_API_KEY!,
  fetch: ((url: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
    fetch(url, { ...init, dispatcher })) as unknown as typeof globalThis.fetch,
});

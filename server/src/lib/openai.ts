import OpenAI from "openai";
import { Agent, fetch } from "undici";

// Node closes an idle connection after 4 seconds, which is shorter than most spoken answers. Opening a new one
// before each live reply costs up to a second, so keep them for a whole interview.
const dispatcher = new Agent({ keepAliveTimeout: 120_000, keepAliveMaxTimeout: 600_000 });

export const openai = new OpenAI({
  timeout: 60_000,
  maxRetries: 1,
  apiKey: process.env.OPENAI_API_KEY!,
  fetch: async (url, init) => {
    // This package's fetch cannot send Node's own FormData, so audio uploads need the built-in one.
    // The OpenAI library checks for that first, with a "data:" address.
    if (init?.body instanceof FormData || String(url).startsWith("data:")) return globalThis.fetch(url, init);
    return await fetch(url as string, { ...init, dispatcher } as Parameters<typeof fetch>[1]) as unknown as Response;
  },
});

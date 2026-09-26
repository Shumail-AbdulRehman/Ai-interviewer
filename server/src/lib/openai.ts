import OpenAI from "openai";

export const openai = new OpenAI({
  timeout: 60_000,
  maxRetries: 1,
  apiKey: process.env.OPENAI_API_KEY!,
});
import { config } from "../../config/env.js";
import { createSimplifier } from "./simplify.js";

/** A short spoken line covers this wait. After it, a prepared question takes over. */
const TIMEOUT_MS = 3_000;

export const simplify = createSimplifier({
  ai: {
    responses: {
      async create(params, options) {
        const { openai } = await import("../../lib/openai.js");
        return openai.responses.create(params, options);
      },
    },
  },
  model: config.VIVA_LIVE_MODEL,
  timeoutMs: TIMEOUT_MS,
});

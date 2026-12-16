import { config } from "../../config/env.js";
import { createExaminerTurn } from "./examinerTurn.js";

/** Open the connection while the student is still joining, so the first reply does not wait for it. */
export async function warmUp() {
  const { openai } = await import("../../lib/openai.js");
  await openai.models.retrieve(config.VIVA_LIVE_MODEL).catch(() => undefined);
}

export const examinerTurn = createExaminerTurn({
  ai: {
    responses: {
      async create(params, options) {
        const { openai } = await import("../../lib/openai.js");
        return openai.responses.create(params, options);
      },
    },
  },
  model: config.VIVA_LIVE_MODEL,
  slowMs: config.VIVA_REPLY_SLOW_MS,
  timeoutMs: config.VIVA_REPLY_TIMEOUT_MS,
  now: () => new Date(),
});

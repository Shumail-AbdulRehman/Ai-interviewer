import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";

test("the shared OpenAI client can upload audio, which the backup transcription needs", async t => {
  process.env.OPENAI_API_KEY ||= "offline";
  const { openai } = await import("../src/lib/openai.js");
  const { toFile } = await import("openai");
  let received = "";
  const server = createServer((request, response) => {
    request.setEncoding("latin1").on("data", chunk => { received += chunk; }).on("end", () => {
      response.setHeader("content-type", "application/json").end(JSON.stringify({ text: "heard" }));
    });
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); server.close(); });
  const client = openai.withOptions({ baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, maxRetries: 0 });
  const result = await client.audio.transcriptions.create({ model: "x", file: await toFile(Buffer.from("AUDIO"), "a.wav", { type: "audio/wav" }) });
  assert.equal(result.text, "heard");
  assert.match(received, /filename="a\.wav"[\s\S]*AUDIO/u);
});

import test from "node:test";
import assert from "node:assert/strict";

// Fake the provider transport. This verifies request policy and transcript handling,
// not acoustic accuracy, code-switch recognition, or actual synthesized pronunciation.
test("STT auto-detects language and preserves returned Urdu/English/code-switched technical text", async () => {
  process.env.OPENAI_API_KEY ||= "test-key-not-used";
  const { openai } = await import("../src/lib/openai.js");
  const { transcribeAudio } = await import("../src/services/stt.service.js");
  const original = openai.audio.transcriptions.create;
  const phrases = ["تلاش کا حصہ آدھا ہو جاتا ہے۔", "Pehle main array ko sort karunga, then binary search apply karunga.", "Rear ko increment karenge aur phir element insert hoga.", "I would use a hash map because lookup is approximately O(1)."];
  let transcript = phrases[0];
  openai.audio.transcriptions.create = (async (request: Record<string, unknown>) => {
    assert.equal("language" in request, false);
    assert.match(String(request.prompt), /Urdu, English, or code-switch/);
    assert.match(String(request.prompt), /Preserve English technical terminology/);
    assert.match(String(request.prompt), /do not translate/i);
    return { text: transcript };
  }) as typeof original;
  try { for (const phrase of phrases) { transcript = phrase; assert.equal(await transcribeAudio(Buffer.from([0, 0])), phrase); } }
  finally { openai.audio.transcriptions.create = original; }
});
test("TTS preserves bilingual technical terms and rejects empty provider audio", async () => {
  process.env.OPENAI_API_KEY ||= "test-key-not-used";
  const { openai } = await import("../src/lib/openai.js");
  const { textToSpeech } = await import("../src/services/tts.service.js");
  const bilingualText = "Interview complete ho gaya hai. Shukriya. Aapka result process ho raha hai.";
  const original = openai.audio.speech.create;
  let empty = false;
  openai.audio.speech.create = (async (request: Record<string, unknown>) => {
    assert.match(String(request.instructions), /Pakistani Urdu/);
    assert.match(String(request.instructions), /never translate/);
    assert.equal(request.input, bilingualText);
    return { arrayBuffer: async () => new Uint8Array(empty ? [] : [1, 2, 3]).buffer };
  }) as typeof original;
  try { assert.equal((await textToSpeech(bilingualText)).length, 3); empty = true; await assert.rejects(textToSpeech(bilingualText), /empty MP3/); }
  finally { openai.audio.speech.create = original; }
});
test("assignment TTS exposes provider MP3 chunks without buffering the whole response", async () => {
  process.env.OPENAI_API_KEY ||= "test-key-not-used";
  const { openai } = await import("../src/lib/openai.js");
  const { streamTextToSpeech } = await import("../src/services/tts.service.js");
  const original = openai.audio.speech.create;
  openai.audio.speech.create = (async (request: Record<string, unknown>) => {
    assert.equal(request.response_format, "mp3");
    assert.match(String(request.instructions), /never translate/);
    return { body: new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array([1])); controller.enqueue(new Uint8Array([2, 3])); controller.close(); } }) };
  }) as typeof original;
  try {
    const reader = (await streamTextToSpeech("Binary search ka idea samjha dein?")).getReader();
    assert.deepEqual((await reader.read()).value, new Uint8Array([1]));
    assert.deepEqual((await reader.read()).value, new Uint8Array([2, 3]));
    assert.equal((await reader.read()).done, true);
  } finally { openai.audio.speech.create = original; }
});

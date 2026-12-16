import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { test, type TestContext } from "node:test";
import { parseVoiceAuditionArgs, runVoiceAudition } from "../scripts/voiceAudition.js";
import { DEFAULT_TTS_MODEL } from "../src/viva/audio/ttsProvider.js";

const voiceIds = ["UrduVoice1", "UrduVoice2", "UrduVoice3"];
const audio = Buffer.from("fake audio");
const fakeKey = "fake-key-that-must-stay-private";

async function temporaryDirectory(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "voice-audition-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test("auditions the same five lines in both scripts on both models for each voice", async t => {
  const outputDirectory = await temporaryDirectory(t);
  const calls: Array<{ voiceId: string; modelId: string; text: string }> = [];
  const result = await runVoiceAudition({ voiceIds, outputDirectory }, (voiceId, modelId) => ({
    async synthesize(text) {
      calls.push({ voiceId, modelId, text });
      return { audio, format: "mp3_44100_64", durationMs: null };
    },
  }));

  assert.deepEqual(result, { generated: 60, failed: 0 });
  const expectedLines = calls.slice(0, 10).map(call => call.text);
  const isUrdu = (line: string) => /\p{Script=Arabic}/u.test(line);
  assert.equal(new Set(expectedLines).size, 10);
  assert.ok(expectedLines.slice(0, 5).every(line => !isUrdu(line)));
  assert.ok(expectedLines.slice(5).every(isUrdu));
  assert.match(expectedLines[0], /Ali/);
  assert.match(expectedLines[5], /علی/);
  assert.ok(expectedLines.slice(5).some(line => line.includes("tombstone")));
  assert.deepEqual(calls, voiceIds.flatMap(voiceId =>
    [DEFAULT_TTS_MODEL, "eleven_flash_v2_5"].flatMap(modelId =>
      expectedLines.map(text => ({ voiceId, modelId, text })),
    ),
  ));
});

test("checks the default and explicit call caps before opening a provider or writing files", async t => {
  const outputDirectory = await temporaryDirectory(t);
  const neverCreate = () => assert.fail("Provider was opened before the cap was checked");
  await assert.rejects(
    runVoiceAudition({ voiceIds: [...voiceIds, "AnotherVoice"], outputDirectory }, neverCreate),
    /80.*60/,
  );
  await assert.rejects(
    runVoiceAudition({ voiceIds, maxCalls: 59, outputDirectory }, neverCreate),
    /60.*59/,
  );
  assert.deepEqual(await readdir(outputDirectory), []);
});

test("links uniquely named MP3 files from one row per voice with model, script and size labels", async t => {
  const outputDirectory = await temporaryDirectory(t);
  await runVoiceAudition({ voiceIds: voiceIds.slice(0, 2), maxCalls: 40, outputDirectory }, () => ({
    async synthesize() {
      return { audio, format: "mp3_44100_64", durationMs: null };
    },
  }));

  const html = await readFile(join(outputDirectory, "index.html"), "utf8");
  assert.equal([...html.matchAll(/<th scope="row">/g)].length, 2);
  assert.match(html, /eleven_v3_conversational/);
  assert.match(html, /eleven_flash_v2_5/);
  assert.match(html, /Roman Urdu/);
  assert.match(html, /Urdu script/);
  assert.match(html, /lang="ur" dir="rtl"/);
  assert.equal([...html.matchAll(/10 bytes/g)].length, 40);
  const links = [...html.matchAll(/<audio controls preload="none" src="([^"]+)"/g)].map(match => match[1]);
  assert.equal(links.length, 40);
  assert.equal(new Set(links).size, 40);
  for (const link of links) {
    assert.match(link, /^clips-[\w-]+\/UrduVoice[12]--eleven_(?:v3_conversational|flash_v2_5)--(?:roman|urdu)--(?:greeting|reassurance|easier-question|technical-question|closing)\.mp3$/);
    assert.deepEqual(await readFile(join(outputDirectory, link)), audio);
  }
});

test("keeps failed provider details out of the page and leaves the other clips playable", async t => {
  const outputDirectory = await temporaryDirectory(t);
  let attempts = 0;
  const result = await runVoiceAudition({ voiceIds: voiceIds.slice(0, 1), outputDirectory }, () => ({
    async synthesize() {
      if (++attempts === 1) throw new Error(`Provider echoed ${fakeKey}`);
      return { audio, format: "mp3_44100_64", durationMs: null };
    },
  }));
  assert.deepEqual(result, { generated: 19, failed: 1 });
  assert.equal(attempts, 20);
  const html = await readFile(join(outputDirectory, "index.html"), "utf8");
  assert.ok(!html.includes(fakeKey));
  assert.match(html, /Audio unavailable/);
  assert.equal([...html.matchAll(/<audio controls/g)].length, 19);
});

test("accepts positional or JSON voice IDs and rejects unsafe IDs and invalid budgets", async t => {
  const directory = await temporaryDirectory(t);
  const jsonPath = join(directory, "voices.json");
  await writeFile(jsonPath, JSON.stringify(voiceIds));
  assert.deepEqual(await parseVoiceAuditionArgs(voiceIds), { voiceIds, maxCalls: 60 });
  assert.deepEqual(await parseVoiceAuditionArgs(["--voices-file", jsonPath, "--max-calls", "80"]), {
    voiceIds,
    maxCalls: 80,
  });
  await assert.rejects(parseVoiceAuditionArgs(["--voices-file", jsonPath, voiceIds[0]]), /either/);
  await assert.rejects(parseVoiceAuditionArgs(["../outside"]), /voice ID/i);
  await assert.rejects(parseVoiceAuditionArgs([voiceIds[0], "--max-calls", "1.5"]), /positive integer/);
  await writeFile(jsonPath, JSON.stringify({ voiceIds }));
  await assert.rejects(parseVoiceAuditionArgs(["--voices-file", jsonPath]), /array of voice IDs/);
});

test("never echoes the API key in CLI validation output", () => {
  const script = fileURLToPath(new URL("../scripts/voiceAudition.ts", import.meta.url));
  for (const argument of [fakeKey, `--${fakeKey}`]) {
    const result = spawnSync(process.execPath, ["--import", "tsx", script, argument], {
      env: { ...process.env, ELEVENLABS_API_KEY: fakeKey },
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^Voice audition:/);
    assert.ok(!result.stdout.includes(fakeKey));
    assert.ok(!result.stderr.includes(fakeKey));
  }
});

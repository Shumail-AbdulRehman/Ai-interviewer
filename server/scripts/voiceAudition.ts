import { mkdir, mkdtemp, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { WebSocket } from "ws";
import { createTtsProvider, DEFAULT_TTS_MODEL, type TtsProvider } from "../src/viva/audio/ttsProvider.js";

const outputDirectory = fileURLToPath(new URL("../../docs/research/voice-audition/", import.meta.url));
const defaultMaxCalls = 60;
const clipTimeoutMs = 30_000;
const models = [DEFAULT_TTS_MODEL, "eleven_flash_v2_5"] as const;
const scripts = [
  { id: "roman", label: "Roman Urdu" },
  { id: "urdu", label: "Urdu script" },
] as const;
const lines = [
  {
    id: "greeting",
    label: "Greeting",
    roman: "Assalam o alaikum, Ali. Aaj hum aap ki assignment ke topics par baat karenge.",
    urdu: "السلام علیکم، علی۔ آج ہم آپ کی اسائنمنٹ کے ٹاپکس پر بات کریں گے۔",
  },
  {
    id: "reassurance",
    label: "Reassurance",
    roman: "Koi baat nahi. Ek aasaan sawaal se shuru karte hain.",
    urdu: "کوئی بات نہیں۔ ایک آسان سوال سے شروع کرتے ہیں۔",
  },
  {
    id: "easier-question",
    label: "Easier question",
    roman: "Agar do keys ka hash ek hi slot de, to doosri key kahan rakhenge?",
    urdu: "اگر دو keys کا hash ایک ہی slot دے، تو دوسری key کہاں رکھیں گے؟",
  },
  {
    id: "technical-question",
    label: "Mixed technical question",
    roman: "Linear probing mein agar tombstone ki jagah slot khaali kar dein, to search kahan rukegi?",
    urdu: "Linear probing میں اگر tombstone کی جگہ slot خالی کر دیں، تو search کہاں رکے گی؟",
  },
  {
    id: "closing",
    label: "Closing",
    roman: "Shukriya, Ali. Interview mukammal ho gaya hai. Nataij aap ke teacher ko mil jayenge.",
    urdu: "شکریہ، علی۔ انٹرویو مکمل ہو گیا ہے۔ نتائج آپ کے ٹیچر کو مل جائیں گے۔",
  },
] as const;

const columns = models.flatMap(model => scripts.map(script => ({ model, script })));
const usage = [
  "Usage: npx tsx scripts/voiceAudition.ts [--max-calls N] <voice-id>...",
  "       npx tsx scripts/voiceAudition.ts [--max-calls N] --voices-file <voices.json>",
].join("\n");

class AuditionInputError extends Error {}

type AuditionOptions = { voiceIds: readonly string[]; maxCalls?: number; outputDirectory: string };
type CreateProvider = (voiceId: string, modelId: string) => Pick<TtsProvider, "synthesize">;
type Clip = { src: string; bytes: number };
type AuditionRow = { voiceId: string; groups: Array<Array<Clip | null>> };

function validateVoiceIds(value: unknown): string[] {
  if (!Array.isArray(value) || !value.length ||
      !value.every(id => typeof id === "string" && /^[a-zA-Z0-9_-]+$/.test(id))) {
    throw new AuditionInputError("Provide a nonempty array of voice IDs using letters, numbers, underscores or hyphens.");
  }
  if (new Set(value).size !== value.length) throw new AuditionInputError("Provide each voice ID only once.");
  return value;
}

export async function parseVoiceAuditionArgs(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "voices-file": { type: "string" },
      "max-calls": { type: "string", default: String(defaultMaxCalls) },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) return null;

  let ids: unknown = positionals;
  if (values["voices-file"] !== undefined) {
    if (positionals.length) throw new AuditionInputError("Supply voice IDs either as arguments or in a JSON file.");
    try {
      ids = JSON.parse(await readFile(values["voices-file"], "utf8"));
    } catch {
      throw new AuditionInputError("Could not read the voice ID JSON file.");
    }
  }
  const maxCalls = /^\d+$/.test(values["max-calls"]) ? Number(values["max-calls"]) : NaN;
  if (!Number.isSafeInteger(maxCalls) || maxCalls < 1) {
    throw new AuditionInputError("The call cap must be a positive integer.");
  }
  return { voiceIds: validateVoiceIds(ids), maxCalls };
}

function renderComparisonCell(clips: readonly (Clip | null)[], { model, script }: typeof columns[number], voiceId: string) {
  const attributes = script.id === "urdu" ? ' lang="ur" dir="rtl"' : ' lang="ur-Latn"';
  return `<td><ol>${clips.map((clip, lineIndex) => {
    const line = lines[lineIndex];
    return `<li><strong>${line.label}</strong><p${attributes}>${line[script.id]}</p>
      ${clip ? `<audio controls preload="none" src="${clip.src}" aria-label="${line.label}, ${voiceId}, ${model}, ${script.label}"></audio>
      <small>${clip.bytes} bytes</small>` : "<small>Audio unavailable</small>"}</li>`;
  }).join("")}</ol></td>`;
}

export function renderVoiceAuditionPage(rows: readonly AuditionRow[] = []) {
  const results = rows.length ? `
  <div class="comparison" role="region" aria-label="Voice comparison" tabindex="0">
    <table>
      <caption>Compare the same five lines across models and scripts</caption>
      <thead><tr><th scope="col">Voice ID</th>${columns.map(({ model, script }) =>
        `<th scope="col"><code>${model}</code><br>${script.label}</th>`).join("")}</tr></thead>
      <tbody>
        ${rows.map(({ voiceId, groups }) => `<tr><th scope="row"><code>${voiceId}</code></th>
          ${groups.map((clips, i) => renderComparisonCell(clips, columns[i], voiceId)).join("")}</tr>`).join("\n        ")}
      </tbody>
    </table>
  </div>` : "  <p>No clips yet. Follow the <a href=\"README.md\">audition instructions</a> to generate the comparison.</p>";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Examiner voice audition</title>
<style>
  body { margin: 1rem; }
  .comparison { overflow: auto; }
  table { border-collapse: collapse; }
  caption, th { text-align: start; }
  th, td { border: 1px solid; padding: .75rem; vertical-align: top; }
  ol { margin: 0; padding-inline-start: 1.5rem; }
  li { margin-block-end: 1rem; }
  audio, small { display: block; }
</style>
</head>
<body>
<main>
  <h1>Examiner voice audition</h1>
${results}
</main>
</body>
</html>
`;
}

export async function runVoiceAudition(options: AuditionOptions, createProvider: CreateProvider) {
  const voiceIds = validateVoiceIds(options.voiceIds);
  const maxCalls = options.maxCalls ?? defaultMaxCalls;
  const plannedCalls = voiceIds.length * columns.length * lines.length;
  if (!Number.isSafeInteger(maxCalls) || maxCalls < 1) {
    throw new AuditionInputError("The call cap must be a positive integer.");
  }
  if (plannedCalls > maxCalls) {
    throw new AuditionInputError(`The grid needs ${plannedCalls} calls and the cap is ${maxCalls}.`);
  }

  await mkdir(options.outputDirectory, { recursive: true });
  const clipsDirectory = await mkdtemp(join(options.outputDirectory, "clips-"));
  const rows: AuditionRow[] = [];
  let generated = 0;
  for (const voiceId of voiceIds) {
    const groups: AuditionRow["groups"] = [];
    for (const model of models) {
      const provider = createProvider(voiceId, model);
      for (const script of scripts) {
        const clips: Array<Clip | null> = [];
        for (const line of lines) {
          const sample = await provider.synthesize(line[script.id], {
            signal: AbortSignal.timeout(clipTimeoutMs),
          }).catch(() => null);
          if (!sample?.audio.length) {
            clips.push(null);
            continue;
          }
          const filename = `${voiceId}--${model}--${script.id}--${line.id}.mp3`;
          await writeFile(join(clipsDirectory, filename), sample.audio);
          clips.push({ src: `${basename(clipsDirectory)}/${filename}`, bytes: sample.audio.length });
          generated++;
        }
        groups.push(clips);
      }
    }
    rows.push({ voiceId, groups });
  }

  const page = join(clipsDirectory, "index.html");
  await writeFile(page, renderVoiceAuditionPage(rows));
  await rename(page, join(options.outputDirectory, "index.html"));
  return { generated, failed: plannedCalls - generated };
}

async function main() {
  const options = await parseVoiceAuditionArgs(process.argv.slice(2));
  if (!options) {
    console.log(usage);
    return;
  }
  const { ttsProvider } = await import("../src/viva/audio/ttsProvider.default.js");
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) throw new AuditionInputError("Set ELEVENLABS_API_KEY in the environment or server .env file.");
  if (options.voiceIds.some(id => id.includes(apiKey))) {
    throw new AuditionInputError("A voice ID contains the API key. Supply Voice Library IDs.");
  }
  const { languageCode, voiceSettings } = ttsProvider.voiceProfile;
  const result = await runVoiceAudition({ ...options, outputDirectory }, (voiceId, modelId) =>
    createTtsProvider({
      apiKey, voiceId, modelId, languageCode, voiceSettings,
      fetch: globalThis.fetch,
      WebSocket,
      now: () => new Date(),
      logger: { info() {}, error() {} },
    }),
  );
  console.log(`Voice audition: ${result.generated} clips generated, ${result.failed} unavailable. Open docs/research/voice-audition/index.html.`);
  if (result.failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    const message = error instanceof AuditionInputError ? error.message : "Could not run the audition. Check the arguments, configuration and output directory.";
    console.error(`Voice audition: ${message}`);
    process.exitCode = 1;
  });
}

// Optional paid smoke test: uses a synthetic CV, never a real candidate's data.
import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { generateQuestion } from "../src/services/interviewer.service.js";
import { textToSpeech } from "../src/services/tts.service.js";
const question = await generateQuestion({ history: [], cvText: "Software engineering student. Built a React shopping cart with TypeScript and a Node.js Express API. Implemented JWT authentication and PostgreSQL order storage." });
console.log("Live AI question:", question);
const audio = await textToSpeech(question);
await mkdir("/tmp/interview-voice-check", { recursive: true });
await writeFile("/tmp/interview-voice-check/question.mp3", audio);
console.log("Live MP3 saved for browser decoder check:", audio.length, "bytes");

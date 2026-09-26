// Local browser smoke test. First run live-audio-check.ts and launch Chrome on port 9223.
import "dotenv/config";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";
import { registerInterviewSocket } from "../src/websocket/interview.socket.js";
import { cvRouter } from "../src/routes/cv.route.js";
import { transcribeAudio } from "../src/services/stt.service.js";
import { generateQuestion } from "../src/services/interviewer.service.js";

const audio = await readFile("/tmp/interview-voice-check/question.mp3");
const app = express();
app.use("/api/interview", cvRouter);
const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws/interview" });
let wav: Buffer | undefined;
registerInterviewSocket(wss, {
  generateQuestion: async ({ cvText }) => { assert.match(cvText, /React/); return "React project mein JWT authentication kaise implement ki?"; },
  textToSpeech: async () => audio,
  transcribeAudio: async input => { wav = input; return "React project mein JWT use kiya."; },
});
server.listen(3000, "127.0.0.1");
await once(server, "listening");
const page = await (await fetch("http://127.0.0.1:9223/json/new?about:blank", { method: "PUT" })).json() as any;
const cdp = new WebSocket(page.webSocketDebuggerUrl);
await once(cdp, "open");
let id = 0;
const pending = new Map<number, { resolve: (result: any) => void; reject: (error: unknown) => void }>();
const logs: string[] = [];
cdp.on("message", data => {
  const message = JSON.parse(data.toString());
  if (message.id) {
    const entry = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) entry?.reject(message.error); else entry?.resolve(message.result);
  }
  if (message.method === "Runtime.consoleAPICalled") {
    const line = message.params.args.map((arg: any) => arg.value ?? arg.description).join(" ");
    logs.push(line);
    if (/AI audio|AudioContext|assistant\.|WebSocket|sample rate/.test(line)) console.log("Browser:", line);
  }
});
const call = (method: string, params = {}) => new Promise<any>((resolve, reject) => {
  pending.set(++id, { resolve, reject }); cdp.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression: string) => {
  const result = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
};
const until = async (expression: string) => {
  const end = Date.now() + 30000;
  while (!await evaluate(expression)) {
    if (Date.now() > end) throw new Error(`Timed out: ${expression}. ${await evaluate("JSON.stringify({ text: document.body.innerText, contexts: window.testContexts?.map(c => ({state:c.state,time:c.currentTime})) })")}`);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
};
try {
  await call("Runtime.enable");
  await call("Page.enable");
  // Record real AudioContexts/tracks for assertions; normal browser implementations still run.
  await call("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.testContexts = []; window.testStreams = []; window.testProcessors = [];
    const Context = window.AudioContext;
    window.AudioContext = class extends Context { constructor(...args) { super(...args); window.testContexts.push(this); } };
    const Processor = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Processor { constructor(...args) { super(...args); window.testProcessors.push(this); } };
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (...args) => { const stream = await gum(...args); window.testStreams.push(stream); return stream; };
  ` });
  await call("Page.navigate", { url: "http://localhost:5173/" });
  await until(`!!document.querySelector('input[type=file]')`);
  // Minimal text PDF exercises the actual upload endpoint and existing PDF extractor.
  const content = 'BT /F1 12 Tf 50 700 Td (React shopping cart. TypeScript, Node.js, JWT, PostgreSQL.) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  await writeFile('/tmp/interview-voice-check/cv.pdf', pdf);
  const root = await call('DOM.getDocument');
  const input = await call('DOM.querySelector', { nodeId: root.root.nodeId, selector: 'input[type=file]' });
  await call('DOM.setFileInputFiles', { nodeId: input.nodeId, files: ['/tmp/interview-voice-check/cv.pdf'] });
  await evaluate(`document.querySelector('button[type=submit]').click()`);
  await until(`location.pathname.startsWith('/interview/')`);
  console.log('CV upload and navigation: passed');
  await evaluate(`Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Start Interview').click()`);
  await until(`document.body.textContent.includes('Interviewer is speaking...')`);
  assert.equal(await evaluate(`window.testStreams[0].getAudioTracks()[0].enabled`), false);
  await until(`document.body.textContent.includes('Your turn')`);
  assert.equal(await evaluate(`window.testContexts[0].state`), 'running');
  assert.equal(await evaluate(`window.testStreams[0].getAudioTracks()[0].enabled`), true);
  assert.ok(logs.some(line => line.includes(`AI audio received: ${audio.length} bytes ArrayBuffer`)));
  assert.ok(logs.some(line => line.includes('AI audio playback finished')));
  console.log('Real MP3 decode, playback completion and mic activation: passed');
  // Feed deterministic loud/silent worklet messages through the real hook VAD.
  await evaluate(`(() => {
    const port = window.testProcessors[0].port;
    port.onmessage = ((handler) => event => { if (event.data.test) handler(event); })(port.onmessage);
    const emit = rms => port.onmessage({ data: { test: true, pcm: new ArrayBuffer(Math.round(window.testContexts[0].sampleRate * .02) * 2), rms } });
    for(let i=0;i<15;i++) emit(.001);
    for(let i=0;i<4;i++) emit(.05);
    for(let i=0;i<35;i++) emit(.001);
  })()`);
  await until(`document.body.textContent.includes('React project mein JWT use kiya.')`);
  await until(`document.body.textContent.includes('Your turn')`);
  assert.ok(wav && wav.length > 44);
  assert.equal(wav!.readUInt32LE(24), await evaluate(`window.testContexts[0].sampleRate`));
  console.log('Browser VAD → PCM → WAV → follow-up MP3 → listening: passed');
  const screenshot = await call('Page.captureScreenshot', { format: 'png' });
  await writeFile('/tmp/interview-voice-check/interview.png', Buffer.from(screenshot.data, 'base64'));
  // Decode the real MP3 to PCM in Chrome, then verify the actual STT service and follow-up.
  const base64 = audio.toString('base64');
  const pcmBase64 = await evaluate(`(async () => {
    const bytes = Uint8Array.from(atob('${base64}'), c => c.charCodeAt(0));
    const decoded = await window.testContexts[0].decodeAudioData(bytes.buffer);
    const samples = decoded.getChannelData(0); const pcm = new DataView(new ArrayBuffer(samples.length * 2));
    for(let i=0;i<samples.length;i++) { const v=Math.max(-1,Math.min(1,samples[i])); pcm.setInt16(i*2,v<0?v*32768:v*32767,true); }
    let binary=''; for(const byte of new Uint8Array(pcm.buffer)) binary+=String.fromCharCode(byte); return btoa(binary);
  })()`);
  const { pcm16ToWav } = await import('../src/utils/wav.js');
  const transcript = await transcribeAudio(pcm16ToWav(Buffer.from(pcmBase64, 'base64'), wav!.readUInt32LE(24)));
  assert.ok(transcript);
  console.log('Live STT from browser-decoded PCM:', transcript);
  const followup = await generateQuestion({ cvText: 'React shopping cart. TypeScript, Node.js, JWT, PostgreSQL.', history: [{ role: 'assistant', content: 'JWT authentication kaise implement ki?' }, { role: 'user', content: transcript }] });
  console.log('Live follow-up:', followup);
  await evaluate(`Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'End Interview').click()`);
  await until(`window.testContexts[0].state === 'closed'`);
  assert.equal(await evaluate(`window.testStreams[0].getAudioTracks()[0].readyState`), 'ended');
  console.log('End interview resource cleanup: passed');
} finally {
  await call("Target.closeTarget", { targetId: page.id });
  cdp.close();
  wss.clients.forEach(socket => socket.terminate());
  await new Promise<void>(resolve => wss.close(() => resolve()));
  await new Promise<void>(resolve => server.close(() => resolve()));
}

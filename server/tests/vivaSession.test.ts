import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { WebSocket, WebSocketServer } from "ws";
import { readConfig } from "../src/config/env.js";
import type { Prisma } from "../src/generated/prisma/client.js";
import { createVivaSessionServices } from "../src/viva/live/session.default.js";
import { createSessionVoiceOutput, type StoredSessionMessage } from "../src/viva/live/session.js";
import { createVivaSocketHandler } from "../src/websocket/viva.socket.js";
import { buildTopicGuide } from "./vivaFixtures.js";
import {
  answerText, base, easier, fakeClock, fakeEvent, fakeSpeech, followUp, frame, guide, opener, point, pointId, setup, stored, type Frame,
} from "./vivaSessionHarness.js";

const core = guide.topics.filter(topic => topic.kind === "core");
const settle = async () => { await setImmediate(); await setImmediate(); };

test("the reply's measurements, row order and frames", async t => {
  const h = setup({ automaticPlayback: false });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  assert.deepEqual(h.audio, ["greeting", opener(0)]);
  const run = await h.answer(answerText);
  assert.equal(run.input.currentQuestion, guide.topics[0].openerEnglish);
  assert.equal(run.input.outputLanguage, "en");
  assert.equal(run.input.latestAnswer, answerText);
  await h.clock.tick(40);
  run.decide({ verdict: "wrong", move: "test_claim", targetPointId: pointId(0, 1), gap: "probe chain" });
  run.speak("You said the slot is empty.");
  await setImmediate();
  const response = h.frames.findLast(sent => sent.type === "audio.start");
  assert(response?.type === "audio.start" && response.kind === "stream");
  h.session.audioStarted(response.audioId, 101);
  h.session.audioStarted(response.audioId, 3);
  run.speak("What would the search do next?");
  run.finish({ line: followUp });
  run.updates([{ id: pointId(0, 0), status: "contradicted", note: "slot empty" }]);
  await setImmediate();
  await h.clock.tick(50);
  await h.played();
  await settle();

  assert.deepEqual(h.writes.map(row => [row.sequence, row.kind, row.move, row.topicId]), [
    [1, "OPENING", "opening", null],
    [2, "QUESTION", "opening", guide.topics[0].id],
    [3, "ANSWER", "test_claim", guide.topics[0].id],
    [4, "QUESTION", "test_claim", guide.topics[0].id],
  ]);
  const timing = {
    speechEndAt: base, committedAt: base + 600, judgeStartedAt: base + 400, firstTokenAt: base + 640,
    firstAudioSentAt: base + 640, audioPlayedAt: base + 690,
    firstPlayback: { kind: "stream", receivedAt: base + 640, speechToOnsetMs: 101 },
    responsePlayback: { kind: "stream", receivedAt: base + 640, speechToOnsetMs: 101 },
    speculative: true, fallbackUsed: false, batchSttFallback: false, endedBy: "finished", waitMs: 600,
  };
  const [row] = h.answers();
  assert.deepEqual(row.timing, { ...timing, gap: "probe chain", pointUpdates: [{ id: pointId(0, 0), status: "contradicted", note: "slot empty" }] });
  assert.equal(row.liveVerdict, "wrong");
  assert.equal(h.questions().at(-1)!.content, followUp);
  assert.deepEqual(h.questions().map(question => question.timing), [{ source: "opener" }, { source: "live", targetPointId: pointId(0, 1) }]);
  assert.deepEqual(h.frames.filter(sent => sent.type === "caption"), [
    { type: "caption", text: answerText, final: false }, { type: "caption", text: answerText, final: true },
  ]);
  assert.deepEqual(h.frames.filter(sent => sent.type === "question" && sent.id === "question-4"), [
    { type: "question", id: "question-4", text: "You said the slot is empty.", final: false },
    { type: "question", id: "question-4", text: followUp, final: false },
    { type: "question", id: "question-4", text: followUp, final: true },
  ]);
  for (const sent of h.frames) assert(!/verdict|test_claim|probe chain/i.test(JSON.stringify(sent)));
  assert.deepEqual(JSON.parse(h.logs[0]), { event: "viva_turn", attemptId: "attempt", topicId: guide.topics[0].id, ...timing });
});

test("disconnect keeps the first onset and rejects a late one for the cancelled stream", async () => {
  const h = setup({ automaticPlayback: false });
  await h.startAndListen();
  const run = await h.answer(answerText);
  run.slow();
  await setImmediate();
  const holding = h.frames.findLast(sent => sent.type === "audio.start");
  assert(holding?.type === "audio.start");
  h.session.audioStarted(holding.audioId, 80);
  await h.played();
  run.say(followUp);
  await setImmediate();
  const response = h.frames.findLast(sent => sent.type === "audio.start");
  assert(response?.type === "audio.start" && response.kind === "stream");
  const disconnected = h.session.disconnect();
  h.session.audioStarted(response.audioId, 105);
  await disconnected;
  const { timing } = h.answers()[0];
  assert.deepEqual(timing.firstPlayback, { kind: "prepared", receivedAt: base + 600, speechToOnsetMs: 80 });
  assert.equal(timing.responsePlayback, undefined);
  assert.equal(timing.audioPlayedAt, undefined);
});

test("an unsafe opener uses a prepared same-topic question and keeps it on resume", async t => {
  const oldGuide = structuredClone(guide);
  oldGuide.topics[0].openerEnglish = "The correct answer is to use a tombstone. What happens next?";
  const h = setup({ context: { guide: oldGuide } });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  assert.deepEqual(h.audio, ["greeting", easier(0)]);
  assert.deepEqual([h.writes[1].content, h.writes[1].topicId, h.writes[1].move], [guide.topics[0].easierQuestionEnglish, guide.topics[0].id, "opening"]);

  const resumed = setup({ context: { guide: oldGuide }, messages: stored([h.writes[1]]) });
  t.after(() => resumed.session.disconnect());
  await resumed.startAndListen();
  assert.deepEqual(resumed.audio, [easier(0)]);
  assert.deepEqual(resumed.frames.find(sent => sent.type === "question"), {
    type: "question", id: "question-2", text: guide.topics[0].easierQuestionEnglish, final: true,
  });
});

test("a covered topic sends progress before the next prepared opener without opening TTS", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const ready = h.frames[0];
  assert(ready.type === "ready" && ready.closingNotice);
  assert.deepEqual([ready.resumed, ready.elapsedSec, ready.topicIndex, ready.topicCount], [false, 0, 1, 5]);
  assert.equal(ready.closingNotice.softCloseSec - ready.closingNotice.startSec, 60);
  const run = await h.answer(answerText);
  run.moveOn(guide.topics[0].understandingPoints.map(({ id }) => ({ id, status: "met" as const })));
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["transition_1", opener(1)]);
  // A voice connection may open in the pause, but nothing is synthesised and it is closed again.
  assert(h.speech.every(stream => !stream.chunks.length && stream.cancelled()));
  assert.equal(h.writes[3].topicId, guide.topics[1].id);
  const progress = h.frames.findIndex(sent => sent.type === "topic.progress");
  assert.deepEqual(h.frames[progress], { type: "topic.progress", topicIndex: 2 });
  assert.deepEqual(h.frames[progress + 1], { type: "question", id: "question-4", text: guide.topics[1].openerEnglish, final: true });
});

test("a pending transcript write leaves the next turn live and completion waits for ordered writes", async t => {
  let releaseWrite!: () => void;
  const slowWrite = new Promise<void>(resolve => { releaseWrite = resolve; });
  const sequences: number[] = [];
  const h = setup({ overrides: {
    async append(message) {
      if (message.sequence === 1) await slowWrite;
      sequences.push(message.sequence);
    },
  } });
  t.after(() => { releaseWrite(); return h.session.disconnect(); });
  await h.startAndListen();
  (await h.answer(answerText)).fail("timeout");
  await settle();
  assert(h.isListening());
  assert.deepEqual(sequences, []);
  h.session.leave();
  await settle();
  assert.deepEqual(h.completions, []);
  releaseWrite();
  await settle();
  assert.deepEqual(sequences, [1, 2, 3, 4]);
  assert.deepEqual(h.completions, ["left"]);
});

function storedQuestion(sequence: number, text: string, move: StoredSessionMessage["move"]): StoredSessionMessage {
  return {
    sequence, kind: "QUESTION", role: "ASSISTANT", content: text, topicId: guide.topics[0].id,
    move, liveVerdict: null, createdAt: new Date(base),
  };
}
const firstQuestion = storedQuestion(2, guide.topics[0].openerEnglish!, "opening");

test("the twelve-minute hard close cancels the current reply, keeps the answer and ends with time", async () => {
  const seven = { topics: [...guide.topics, { ...guide.topics[0], id: "another-core" }, { ...guide.topics[4], id: "another-extra" }] };
  const h = setup({ offset: 700_000, messages: [firstQuestion], automaticPlayback: false, context: { guide: seven } });
  await h.startAndListen();
  const run = await h.answer(answerText);
  await h.clock.tick(19_399);
  assert.deepEqual(h.completions, []);
  await h.clock.tick(1);
  assert.equal(run.cancelled(), true);
  assert.equal(h.audio.at(-1), "closing");
  await h.played();
  await settle();
  assert.deepEqual(h.completions, ["time"]);
  assert.deepEqual(h.frames.at(-1), { type: "ended", reason: "time" });
  assert.deepEqual(h.writes.map(row => row.kind), ["ANSWER", "CLOSING"]);
  assert.deepEqual([h.writes[0].content, h.writes[0].move, h.answers()[0].timing.topicEnd], [answerText, "close", "time"]);
});

test("words spoken as the interview closes are saved, even in the middle of an answer", async () => {
  const smaller = { topics: core.slice(0, 3) };
  const probe = setup({ context: { guide: smaller } });
  await probe.startAndListen();
  const ready = probe.frames[0];
  assert(ready.type === "ready");
  const softCloseMs = ready.closingNotice!.softCloseSec * 1_000;
  await probe.session.disconnect();

  const h = setup({ offset: softCloseMs - 1_000, messages: [firstQuestion], context: { guide: smaller } });
  await h.startAndListen();
  h.speak("The search would stop", 0.1);
  await h.clock.tick(999);
  assert.deepEqual(h.completions, []);
  await h.clock.tick(1);
  await settle();
  assert.deepEqual(h.completions, ["completed"]);
  assert.equal(h.writes[0].content, "The search would stop");
  assert.equal(h.audio.at(-1), "closing");

  const late = setup({ offset: softCloseMs, messages: [firstQuestion], context: { guide: smaller } });
  late.session.start();
  await settle();
  assert.deepEqual(late.audio, ["closing"]);
  assert.deepEqual(late.completions, ["completed"]);
  assert.equal(late.stt.length, 0);
});

test("leave ends with left and completes once, including the answer", async () => {
  const h = setup();
  await h.startAndListen();
  const run = await h.answer(answerText);
  h.session.leave();
  h.session.leave();
  await settle();
  await h.session.disconnect();
  assert.equal(run.cancelled(), true);
  assert.deepEqual(h.completions, ["left"]);
  assert.deepEqual(h.releases, []);
  assert.deepEqual(h.frames.at(-1), { type: "ended", reason: "left" });
  assert.equal(h.writes[2].content, answerText);
});

test("disconnect cancels the reply and allows exactly two minutes to resume", async () => {
  const h = setup({ offset: 40_000, automaticPlayback: false });
  await h.startAndListen();
  const run = await h.answer(answerText);
  run.decide({ targetPointId: pointId(0) });
  run.speak("You said the slot is empty.");
  await h.session.disconnect();
  assert.equal(run.cancelled(), true);
  assert(h.stt[0].signal.aborted);
  assert.deepEqual(h.releases, [new Date(base + 160_600)]);
  assert.deepEqual(h.completions, []);
  assert.equal(h.writes[2].content, answerText);
});

test("an unfinished answer is dropped on disconnect, because its question is asked again", async () => {
  const h = setup();
  await h.startAndListen();
  h.speak("The search would", 0.1);
  await h.session.disconnect();
  assert.equal(h.answers().length, 0);
});

test("interviews stored before this version resume, with their answers and the unanswered question", async t => {
  const first = storedQuestion(1, guide.topics[0].openerEnglish!, "opening");
  const answered: StoredSessionMessage = {
    ...first, sequence: 2, kind: "ANSWER", role: "USER", content: answerText,
    move: "test_claim", liveVerdict: "wrong", timing: { committedAt: base + 5_000 },
  };
  const plain = "How would the search find the next key?";
  const h = setup({ offset: 21_000, messages: [first, answered, storedQuestion(3, plain, "test_claim")] });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const ready = h.frames[0];
  assert(ready.type === "ready");
  assert.deepEqual([ready.resumed, ready.elapsedSec, ready.topicIndex], [true, 21, 1]);
  assert.deepEqual(h.speech[0].chunks, [plain]);
  assert.deepEqual(h.writes, []);
  const run = await h.answer("Phir search jaldi ruk jayegi");
  assert.deepEqual(run.input.exchanges, [{ question: first.content, answer: answerText }]);
});

test("resume replaces a follow-up from before the wording checks before displaying or speaking it", async t => {
  const h = setup({ messages: [storedQuestion(3, "آپ کا جواب غلط ہے۔ اب search کہاں رکے گی؟", "test_claim")] });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  assert.deepEqual(h.audio, [opener(0)]);
  assert.deepEqual(h.frames.find(sent => sent.type === "question"), {
    type: "question", id: "question-3", text: guide.topics[0].openerEnglish, final: true,
  });
  assert.deepEqual(h.writes, []);
});

test("a matched request stores its intent without a verdict or a model call and repeats the question", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  await h.answer("Please repeat");
  await settle();
  assert.equal(h.runs.length, 0);
  assert.deepEqual(h.audio.slice(-2), ["repeat_question", opener(0)]);
  const [row] = h.answers();
  assert.deepEqual([row.timing.intent, row.liveVerdict, h.writes.length], ["repeat_request", null, 3]);
  assert(h.frames.some(sent => sent.type === "state" && sent.action === "repeat"));
});

test("uncertainty uses the prepared easier question once, then moves on with a spoken transition", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  await h.answer("I don't know");
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["reassurance_1", easier(0)]);
  assert.equal(h.writes[3].content, guide.topics[0].easierQuestionEnglish);
  await h.answer("pata nahi");
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["transition_1", opener(1)]);
  const row = h.answers().at(-1)!;
  assert.deepEqual([row.timing.intent, row.timing.topicEnd, row.liveVerdict], ["dont_know", "stuck", null]);
  assert.equal(h.runs.length, 0);
  assert(h.frames.some(sent => sent.type === "state" && sent.action === "easier"));
  assert(h.frames.some(sent => sent.type === "state" && sent.action === "reassure_next"));
});

test("a skip request takes the next topic without a model call", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  await h.answer("Skip please");
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["transition_1", opener(1)]);
  assert.equal(h.answers()[0].timing.intent, "skip_request");
  assert.equal(h.runs.length, 0);
});

test("a clarification is reworded by the model, and a second one steps down", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const run = await h.answer("Can you rephrase that?");
  run.say("What does a tombstone do?", { intent: "clarify_request", verdict: "no_answer" });
  await settle();
  assert.deepEqual(h.speech[0].chunks, ["What does a tombstone do?"]);
  const [row] = h.answers();
  assert.deepEqual([row.timing.intent, row.liveVerdict, row.timing.replyFailure], ["clarify_request", null, undefined]);
  assert.equal(h.writes[3].content, "What does a tombstone do?");
  assert.equal(h.writes[3].move, "opening");
  const again = await h.answer("What do you mean?");
  again.say("What is a tombstone for?", { intent: "clarify_request", verdict: "no_answer" });
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["reassurance_1", easier(0)]);
});

test("a clarification repeats the question when the model cannot reword it", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  (await h.answer("Can you rephrase that?")).fail("timeout");
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["repeat_question", opener(0)]);
  assert.deepEqual([h.answers()[0].timing.intent, h.answers()[0].timing.replyFailure], ["clarify_request", "timeout"]);
});

test("answers and feedback are withheld, while language and time questions get prepared factual replies", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  for (const [text, phrase] of [
    ["What is the answer?", "decline_1"],
    ["Can I answer in English?", "process_language_1"],
    ["How much time do I have left?", "process_time_1"],
  ]) {
    await h.answer(text);
    await settle();
    assert.deepEqual(h.audio.slice(-2), [phrase, opener(0)]);
  }
  const run = await h.answer("Could you tell me whether the tombstone is the right approach?");
  run.decide({ intent: "asks_examiner", verdict: "no_answer" });
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["decline_2", opener(0)]);
  assert.equal(h.runs.length, 1);
  // A voice connection may open in the pause, but nothing is synthesised and it is closed again.
  assert(h.speech.every(stream => !stream.chunks.length && stream.cancelled()));
  assert.deepEqual(h.answers().map(row => row.timing.intent), Array(4).fill("asks_examiner"));
  assert(h.frames.some(sent => sent.type === "state" && sent.action === "process_reply"));
  assert(h.frames.some(sent => sent.type === "state" && sent.action === "decline_and_reask"));
});

test("a repeat plays the exact spoken question without opening another TTS stream", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  (await h.answer(answerText)).say(followUp);
  await settle();
  await h.answer("Repeat please");
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["repeat_question", "streamstream"]);
  assert.equal(h.speech.filter(stream => stream.chunks.length).length, 1);
  assert.deepEqual(h.frames.findLast(sent => sent.type === "question"), { type: "question", id: "question-4", text: followUp, final: true });
});

test("think time gives thirty extra seconds once, also after a reconnect", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  await h.answer("Let me think");
  await settle();
  assert.equal(h.audio.at(-1), "take_your_time");
  assert.equal(h.answers()[0].timing.intent, "think_time");
  await h.clock.tick(39_999);
  assert.equal(h.audio.at(-1), "take_your_time");
  await h.clock.tick(1);
  assert.equal(h.audio.at(-1), "gentle_prompt_1");
  const resumed = setup({ offset: 30_000, messages: stored(h.writes) });
  t.after(() => resumed.session.disconnect());
  await resumed.startAndListen();
  resumed.session.control("think_time");
  await settle();
  await resumed.clock.tick(10_000);
  assert.deepEqual(resumed.audio.slice(-2), ["take_your_time", "gentle_prompt_1"]);
  assert.equal(resumed.runs.length, 0);
});

test("a button pressed while a reply is being prepared cancels it, and nothing queued is heard", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const provisional = await h.answer("The search stops");
  h.session.control("repeat_request");
  await settle();
  provisional.say(followUp);
  await settle();
  assert.equal(provisional.cancelled(), true);
  assert.deepEqual(h.audio.slice(2), ["repeat_question", opener(0)]);
  assert.deepEqual(h.writes.slice(2).map(row => row.content), [""]);
});

test("English default uses an older English opener when the guide has no language variants", async t => {
  const legacy = buildTopicGuide();
  legacy.topics[0].openingQuestion = guide.topics[0].openerEnglish!;
  const h = setup({ context: { guide: legacy } });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  assert.deepEqual(h.audio, ["greeting", "topic_opener:tombstones"]);
  await h.answer("I don't know");
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["repeat_question", "topic_opener:tombstones"]);
  assert.equal(h.answers()[0].timing.intent, "dont_know");
});

test("the last-minute notice is spoken once and matches the ready frame", async t => {
  const smaller = { topics: core.slice(0, 3) };
  const first = setup({ context: { guide: smaller } });
  await first.startAndListen();
  const ready = first.frames[0];
  assert(ready.type === "ready");
  await first.session.disconnect();
  const h = setup({ offset: ready.closingNotice!.startSec * 1_000, messages: [firstQuestion], context: { guide: smaller } });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  h.session.control("think_time");
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["one_minute_1", "take_your_time"]);
  assert.equal(h.answers()[0].timing.oneMinuteNotice, true);
  h.session.control("repeat_request");
  await settle();
  assert.equal(h.audio.filter(key => key.startsWith("one_minute")).length, 1);
});

test("English default and Urdu mirroring select the correct phrase, prepared question and model context", async t => {
  assert.equal(readConfig({}).VIVA_EXAMINER_LANGUAGE, "english");
  assert.throws(() => readConfig({ VIVA_EXAMINER_LANGUAGE: "auto" }));

  const bilingual = structuredClone(guide);
  bilingual.topics[0].openingQuestion = "ٹومب اسٹون کا مقصد کیا ہے؟";
  const h = setup({ context: { guide: bilingual, studentFirstName: "Sara" },
    overrides: { examinerLanguage: "urdu_mix", speechScript: "urdu", examinerGender: "female" } });
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  assert.match(h.audio[0], /السلام علیکم, Sara/u);
  assert.equal(h.audio[1], "topic_opener:tombstones");
  await h.answer("دوبارہ");
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["repeat_urdu_1_female", "topic_opener:tombstones"]);

  const english = await h.answer("The slot keeps the search from stopping early.");
  assert.deepEqual([english.input.outputLanguage, english.input.speechScript, english.input.examinerGender, english.input.currentQuestion],
    ["en", "urdu", "female", bilingual.topics[0].openingQuestion]);
  english.moveOn(bilingual.topics[0].understandingPoints.map(({ id }) => ({ id, status: "met" as const })));
  await settle();
  assert.deepEqual(h.audio.slice(-2), ["transition_1", opener(1)]);
  const mixed = await h.answer("Load factor table mein entries ka ratio hai.");
  assert.equal(mixed.input.outputLanguage, "ur");
  mixed.say("لوڈ فیکٹر کیوں بدلتا ہے؟", { targetPointId: pointId(1, 1) });
  await settle();
  assert.deepEqual(h.speech.map(stream => stream.chunks).filter(chunks => chunks.length), [["لوڈ فیکٹر کیوں بدلتا ہے؟"]]);
  await h.clock.tick(720_000);
  assert.match(h.writes.at(-1)?.content ?? "", /شکریہ, Sara/u);
});

test("a speech failure before any audio plays and stores the prepared follow-up", async t => {
  const h = setup();
  t.after(() => h.session.disconnect());
  await h.startAndListen();
  const run = await h.answer(answerText);
  run.decide({ verdict: "wrong", move: "test_claim", targetPointId: pointId(0, 1) });
  h.speech[0].fail();
  run.speak("What would the search do next?");
  run.finish({ line: "What would the search do next?" });
  run.updates([]);
  await settle();
  assert.equal(h.audio.at(-1), point(0, 1));
  const [row] = h.answers();
  assert.equal(row.timing.fallbackUsed, true);
  const question = h.questions().at(-1)!;
  assert.deepEqual([question.content, question.move, question.timing], [
    guide.topics[0].understandingPoints[1].followUpEnglish, "target_gap", { targetPointId: pointId(0, 1), source: "prepared" },
  ]);
  assert.deepEqual(h.frames.findLast(sent => sent.type === "question"), {
    type: "question", id: "question-4", text: question.content, final: true,
  });
});

test("a fake browser completes an interview without any button over the WebSocket protocol", { timeout: 5_000 }, async t => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  t.after(() => {
    for (const client of server.clients) client.terminate();
    server.close();
  });
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  let h: ReturnType<typeof setup> | undefined;
  server.on("connection", createVivaSocketHandler({
    now: () => h?.clock.now() ?? new Date(base),
    logger: { error() {} },
    async activate(input) {
      assert.equal(input.attemptId, "attempt");
      assert.equal(input.ticket, "test-ticket");
      assert.equal(input.sampleRate, 48_000);
      return {
        async renew() { return true; },
        async release() {},
        async complete() { assert.fail("Unexpected setup failure"); },
        async createSession(send, close) {
          h = setup({ automaticPlayback: false, overrides: { send, close }, context: { guide: { topics: guide.topics.filter(topic => topic.kind === "core") } } });
          return h.session;
        },
      };
    },
  }));

  const client = new WebSocket(`ws://127.0.0.1:${address.port}`);
  t.after(() => client.terminate());
  const received: Frame[] = [];
  const browserFrames = fakeEvent<Frame>();
  const send = (frame: object | Buffer) => client.send(Buffer.isBuffer(frame) ? frame : JSON.stringify(frame));
  client.on("message", (data, binary) => {
    if (binary) return;
    const frame: Frame = JSON.parse(data.toString());
    received.push(frame);
    if (frame.type === "audio.end") {
      send({ type: "audio.started", audioId: frame.audioId, speechToOnsetMs: 42.5 });
      send({ type: "audio.played", audioId: frame.audioId });
    }
    browserFrames.emit(frame);
  });
  const nextFrame = (predicate: (frame: Frame) => boolean) => new Promise<Frame>(resolve => {
    const remove = browserFrames.subscribe(frame => {
      if (!predicate(frame)) return;
      remove();
      resolve(frame);
    });
  });
  const listening = (frame: Frame) => frame.type === "state" && frame.value === "listening";

  await once(client, "open");
  const firstTurn = nextFrame(listening);
  send({ type: "hello", attemptId: "attempt", ticket: "test-ticket", sampleRate: 48_000 });
  await firstTurn;
  assert(h);
  const harness = h as ReturnType<typeof setup>;
  for (const [type, action] of [["control.repeat", "repeat"], ["control.need_time", "grant_time"]]) {
    const acted = nextFrame(frame => frame.type === "state" && frame.value === "examiner" && frame.action === action);
    const readyAgain = nextFrame(listening);
    send({ type });
    await acted;
    await readyAgain;
  }
  assert.deepEqual(harness.audio.slice(-3), ["repeat_question", opener(0), "take_your_time"]);
  assert.equal(harness.runs.length, 0);
  for (let index = 0; harness.completions.length === 0; index++) {
    assert.ok(index < 8);
    const transcribed = harness.stt[0];
    const before = transcribed.frames.length;
    send(frame(0.2));
    while (transcribed.frames.length === before) await setImmediate();
    const text = `This is spoken answer ${index}.`;
    transcribed.heard = text;
    transcribed.callbacks.onPartial(text, 0.95);
    const caption = nextFrame(sent => sent.type === "caption" && sent.final);
    await harness.clock.tick(600);
    await caption;
    const run = harness.runs.at(-1)!;
    const nextTurn = nextFrame(sent => listening(sent) || sent.type === "ended");
    if (index % 2 === 0) run.say(`You gave spoken answer ${index}. Why would that work?`);
    else run.moveOn(run.input.topic.understandingPoints.map(({ id }) => ({ id, status: "met" as const })));
    const next = await nextTurn;
    if (next.type === "ended") break;
  }
  assert.deepEqual(harness.completions, ["completed"]);
  const answers = harness.writes.filter(message => message.kind === "ANSWER");
  assert.equal(answers.length, 2 + 2 * core.length);
  assert.deepEqual(harness.answers().slice(0, 2).map(row => row.timing.intent), ["repeat_request", "think_time"]);
  assert(harness.logs.slice(2).every(line => JSON.parse(line).firstPlayback.speechToOnsetMs === 42.5));
  assert.equal(harness.stt.length, 1);
  assert.equal(received.filter(frame => frame.type === "ready").length, 1);
  assert.deepEqual(received.filter(frame => frame.type === "topic.progress").map(frame => frame.topicIndex), core.slice(1).map((_, index) => index + 2));
  assert(received.every(frame => !("verdict" in frame)));
});

test("the Viva activation adapter consumes a ticket once, freezes the guide, and loads history only on resume", async () => {
  const clock = fakeClock(0);
  const grant = {
    id: "grant", type: "ORIGINAL", opensAt: new Date(base - 1), closesAt: new Date(base + 900_000),
    revokedAt: null, maxAttempts: 1, slotStartsAt: new Date(base),
  };
  const assignment = { id: "assignment", title: "Hash tables", status: "PUBLISHED", dueAt: grant.closesAt, topicGuide: guide };
  const attempt = {
    id: "attempt", participantId: "participant", grantId: "grant", socketEpoch: 0,
    startedAt: null, finishBy: null, status: "CREATED", reservationExpiresAt: new Date(base + 60_000),
    participant: { assignment, student: { fullName: "  Sara Ahmed " } },
  };
  const issued = new Map([["start", { id: "start", userId: "student", expectedEpoch: 0, purpose: "START" }]]);
  const hash = (token: string) => createHash("sha256").update(token).digest("hex");
  const matchedClaims: Prisma.AssignmentInterviewAttemptWhereInput[] = [];
  const historyReads: unknown[] = [];
  const audioLoads: string[] = [];
  const tx = {
    $queryRaw: async () => [],
    interviewSocketTicket: {
      async findFirst({ where }: { where: Prisma.InterviewSocketTicketWhereInput }) {
        assert.equal(where.attemptId, attempt.id);
        return [...issued.entries()].find(([token]) => hash(token) === where.tokenHash)?.[1];
      },
      async updateMany({ where }: { where: { id: string } }) { return { count: Number(issued.delete(where.id)) }; },
    },
    assignmentInterviewAttempt: {
      async findFirst({ where }: { where: Prisma.AssignmentInterviewAttemptWhereInput }) {
        assert.equal(where.id, attempt.id);
        assert.deepEqual(where.participant, {
          studentId: "student",
          assignment: {
            prepareStatus: "READY",
            classroom: { memberships: { some: { userId: "student", role: "STUDENT", status: "ACTIVE" } } },
          },
        });
        return { ...attempt, participant: { ...attempt.participant, grants: [{ ...grant, attempts: [attempt] }] } };
      },
      async updateMany({ where, data }: {
        where: Prisma.AssignmentInterviewAttemptWhereInput;
        data: Prisma.AssignmentInterviewAttemptUpdateManyMutationInput;
      }) {
        matchedClaims.push(where);
        if (attempt.socketEpoch !== where.socketEpoch) return { count: 0 };
        const { socketEpoch, ...fields } = data;
        Object.assign(attempt, fields);
        if (socketEpoch && typeof socketEpoch === "object" && socketEpoch.increment) attempt.socketEpoch += socketEpoch.increment;
        return { count: 1 };
      },
    },
    assignmentInterviewMessage: {
      async findMany(query: unknown) { historyReads.push(query); return []; },
    },
    assignmentParticipant: {
      async update({ data }: { data: { status: string } }) { assert.equal(data.status, "IN_PROGRESS"); },
    },
  };
  const db = { ...tx, $transaction: async (run: (db: typeof tx) => Promise<unknown>) => run(tx) };
  const services = createVivaSessionServices({
    db: db as unknown as Parameters<typeof createVivaSessionServices>[0]["db"],
    enabled: true,
    now: clock.now,
    logger: { error() {}, info() {} },
    async loadAudio({ assignmentId }) { audioLoads.push(assignmentId); return new Map(); },
    makeVoice: send => createSessionVoiceOutput({
      send, now: clock.now, clips: new Map(),
      tts: { openStream: () => fakeSpeech().stream },
      logger: { error() {}, warn() {} },
    }),
    async openTranscript() { assert.fail("The session should not open STT during activation"); },
    async transcribeFallback() { assert.fail("The session should not transcribe during activation"); },
    examine() { assert.fail("The session should not judge during activation"); },
  });

  const hello = { attemptId: attempt.id, sampleRate: 48_000, socketId: "first" };
  const claim = await services.activate({ ...hello, ticket: "start" });
  await claim.createSession(() => {}, () => {});
  await assert.rejects(services.activate({ ...hello, ticket: "start" }), { code: "TICKET_INVALID" });
  assert.deepEqual(historyReads, []);
  assert.deepEqual(audioLoads, [assignment.id]);
  assert.deepEqual(attempt.startedAt, new Date(base));
  assert.deepEqual(attempt.finishBy, new Date(base + 720_000));
  assert.deepEqual(Reflect.get(attempt, "assignmentSnapshot").topicGuide, guide);
  assert.equal(await claim.renew(), true);
  await claim.release(new Date(base + 120_000));

  await clock.tick(10_000);
  issued.set("resume", { id: "resume", userId: "student", expectedEpoch: 1, purpose: "RESUME" });
  const resumed = await services.activate({ ...hello, socketId: "second", ticket: "resume" });
  await resumed.createSession(() => {}, () => {});
  assert.equal(await claim.renew(), false);
  assert.equal(historyReads.length, 1);
  assert.deepEqual(audioLoads, [assignment.id, assignment.id]);
  assert.equal(attempt.socketEpoch, 2);
  assert.deepEqual(attempt.startedAt, new Date(base));
  assert.deepEqual(matchedClaims[0], { id: attempt.id, socketEpoch: 0, status: "CREATED" });
  assert.equal(matchedClaims.at(-1)?.activeSocketId, hello.socketId);
  assert.equal(matchedClaims.at(-1)?.socketEpoch, 1);
});

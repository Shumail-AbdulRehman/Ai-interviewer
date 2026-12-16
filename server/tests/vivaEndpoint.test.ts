import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createEndpoint, createSoundDetector } from "../src/viva/live/endpoint.js";

function setup(options: { extraMs?: number; prompted?: boolean; spoken?: string } = {}) {
  let time = 0;
  const timers = new Set<{ at: number; callback(): void }>();
  const events: [string, number, ...unknown[]][] = [];
  const endpoint = createEndpoint({
    onEnded: (ending, waitMs) => events.push(["ended", time, ending, waitMs]),
    onResumed: () => events.push(["resumed", time]),
    onPause: text => events.push(["pause", time, text]),
    onPrompt: () => events.push(["prompt", time]),
    onNoAnswer: () => events.push(["no answer", time]),
    onStuck: () => events.push(["stuck", time]),
  }, {
    ...options, now: () => new Date(time),
    schedule(callback, delayMs) {
      const timer = { at: time + delayMs, callback };
      timers.add(timer);
      return () => { timers.delete(timer); };
    },
  });
  function advance(to: number) {
    for (;;) {
      const next = [...timers].filter(timer => timer.at <= to).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers.delete(next);
      time = next.at;
      next.callback();
    }
    time = to;
  }
  return { endpoint, advance, events, of: (name: string) => events.filter(event => event[0] === name) };
}

const table: [string, string, number | null, string, number][] = [
  ["sounds finished", "The search stops there.", 0.8, "finished", 600],
  ["unsure", "The search stops there", 0.6, "unsure", 1_200],
  ["no probability", "The search stops there", null, "unsure", 1_200],
  ["sounds unfinished", "The search stops", 0.1, "unfinished", 2_500],
  ["ends in because, whatever the probability", "It stops there because", 0.95, "unfinished", 2_500],
  ["ends in a joining word in Hindi script", "हम ये इसलिए करते हैं क्योंकि।", 0.95, "unfinished", 2_500],
  ["ends in umm", "It stops there umm", 0.9, "unfinished", 2_500],
];
for (const [name, text, probability, ending, wait] of table) {
  test(`${name}: waits ${wait} ms`, () => {
    const { endpoint, advance, of } = setup();
    advance(1_000);
    endpoint.partial(text, probability);
    advance(1_000 + wait - 1);
    assert.deepEqual(of("ended"), []);
    advance(1_000 + wait);
    assert.deepEqual(of("ended"), [["ended", 1_000 + wait, ending, wait]]);
  });
}

test("thirty seconds of constant noise after the last word cannot hold the answer open past the maximum", () => {
  for (const probability of [0.1, 0.6, 0.95, null]) {
    const { endpoint, advance, of } = setup();
    endpoint.partial("The search stops there", probability);
    for (let at = 20; at <= 30_000; at += 20) { advance(at); endpoint.sound(); }
    assert.equal(of("ended").length, 1);
    assert.ok(of("ended")[0][1] <= 4_000, `${probability} ended at ${of("ended")[0][1]}`);
    assert.equal(of("resumed").length, 0);
  }
});

test("a rising probability shortens the wait without new words", () => {
  const { endpoint, advance, of } = setup();
  endpoint.partial("The search stops there", 0.1);
  advance(900);
  endpoint.partial("The search stops there.", 0.9);
  advance(901);
  assert.deepEqual(of("ended"), [["ended", 900, "finished", 600]]);
});

test("a two-second thinking pause inside an unfinished answer does not end it", () => {
  const { endpoint, advance, of } = setup();
  endpoint.partial("The load factor is the number of", 0.1);
  advance(2_000);
  endpoint.partial("The load factor is the number of keys", 0.1);
  advance(4_400);
  assert.deepEqual(of("ended"), []);
  advance(4_500);
  assert.equal(of("ended").length, 1);
});

test("late words reopen an ended answer, while sound or a respelling does not", () => {
  const { endpoint, advance, of } = setup();
  endpoint.partial("It marks the slot", 0.9);
  advance(700);
  endpoint.sound();
  endpoint.partial("it marks the slot.", 0.9);
  assert.deepEqual(of("resumed"), []);
  endpoint.partial("It marks the slot so the search", 0.1);
  assert.deepEqual(of("resumed"), [["resumed", 700]]);
  advance(3_200);
  assert.equal(of("ended").length, 2);
  endpoint.close();
  endpoint.partial("It marks the slot so the search goes on and on", 0.1);
  advance(20_000);
  assert.equal(of("resumed").length, 1);
});

test("a short reread of the same answer is ignored", () => {
  const { endpoint, advance, of } = setup();
  endpoint.partial("मुझे नहीं पता।", 0.9);
  advance(400);
  endpoint.partial("मुझे नही", 0);
  advance(600);
  assert.deepEqual(of("ended"), [["ended", 600, "finished", 600]]);
  endpoint.partial("मुझे नहीं पता।", 0.95);
  assert.deepEqual(of("resumed"), []);
});

test("silence brings one gentle prompt at 10 seconds and no answer at 25", () => {
  const { endpoint, advance, events } = setup();
  advance(5_000);
  endpoint.partial("Mm-hmm.", 0.4); // an invented hesitation is not an answer
  advance(60_000);
  assert.deepEqual(events, [["prompt", 10_000], ["no answer", 25_000]]);
});

test("extra time moves both limits by 30 seconds", () => {
  const { advance, events } = setup({ extraMs: 30_000 });
  advance(60_000);
  assert.deepEqual(events, [["prompt", 40_000], ["no answer", 55_000]]);
});

test("six seconds of sound without any transcript is reported once, and then quiet ends the answer", () => {
  const { endpoint, advance, of } = setup();
  for (let at = 20; at <= 9_000; at += 20) { advance(at); endpoint.sound(); }
  assert.deepEqual(of("stuck").map(event => event[1]), [6_020]);
  advance(10_499);
  assert.deepEqual(of("ended"), []);
  advance(10_500);
  assert.deepEqual(of("ended"), [["ended", 10_500, "silence", 1_500]]);
  assert.equal(endpoint.bySound(), true);
});

test("words that arrive after a stuck transcript put the normal rules back", () => {
  const { endpoint, advance, of } = setup();
  for (let at = 20; at <= 7_000; at += 20) { advance(at); endpoint.sound(); }
  endpoint.partial("It marks the slot", 0.9);
  assert.equal(endpoint.bySound(), false);
  advance(8_000);
  assert.deepEqual(of("ended"), [["ended", 7_600, "finished", 600]]);
});

test("without transcription, constant sound cannot hold the answer open for ever and silence still prompts", () => {
  const noisy = setup();
  noisy.endpoint.listenBySound();
  for (let at = 20; at <= 60_000; at += 20) { noisy.advance(at); noisy.endpoint.sound(); }
  assert.deepEqual(noisy.of("ended").map(event => event.slice(1, 3)), [[45_000, "maximum"]]);
  const silent = setup();
  silent.endpoint.listenBySound();
  silent.advance(60_000);
  assert.deepEqual(silent.events, [["prompt", 10_000], ["no answer", 25_000]]);
});

test("words from before a control are kept, and the student can go on from them", () => {
  const { endpoint, advance, of } = setup({ spoken: "It marks the slot", extraMs: 30_000 });
  endpoint.partial("It marks the slot.", 0.9);
  advance(30_000);
  assert.deepEqual(of("ended"), []);
  endpoint.partial("It marks the slot. Then the search goes on.", 0.9);
  advance(30_600);
  assert.equal(of("ended").length, 1);
  assert.equal(endpoint.text(), "It marks the slot. Then the search goes on.");
});

test("a pause offers an early start, but not in the middle of a thought", () => {
  const { endpoint, advance, of } = setup();
  endpoint.partial("It marks the slot", 0.5);
  advance(250);
  assert.deepEqual(of("pause"), [["pause", 100, "It marks the slot"]]);
  endpoint.partial("It marks the slot because", 0);
  advance(1_000);
  assert.equal(of("pause").length, 1);
});

type Trace = { finished: boolean; final: string; partials: [number, string, number][] };
const traces = JSON.parse(readFileSync(new URL("./fixtures/sttTraces.json", import.meta.url), "utf8")).answers as Record<string, Trace>;
for (const noisy of [false, true]) {
  for (const [name, { finished, partials }] of Object.entries(traces)) {
    test(`recorded provider events, ${name}${noisy ? " with room noise" : ""}`, () => {
      const { endpoint, advance, of } = setup();
      const offset = 9_000;
      const pauseAt = partials.length && name.includes("pause");
      let next = 0;
      for (let at = 0; at <= offset + 8_000; at += 20) {
        advance(at);
        // The recordings stop at the offset. Room noise, if it counts as sound at all, never stops.
        if (noisy || (at >= offset + partials[0][0] - 400 && at <= offset)) endpoint.sound();
        for (; partials[next] && partials[next][0] + offset <= at; next++) endpoint.partial(partials[next][1], partials[next][2]);
      }
      const ended = of("ended").at(-1);
      assert.ok(ended, "the answer never ended");
      const after = ended[1] - offset;
      // With noise counted as sound, only the maximum after the last new word applies. The service found the last words of
      // sample 09 2.4 seconds late.
      assert.ok(after <= (noisy ? 6_500 : 3_300), `ended ${after} ms after speech`);
      if (!pauseAt) assert.ok(after > 0, `cut off ${-after} ms early`);
      if (!finished) assert.ok(after >= 2_400, `an unfinished thought only got ${after} ms`);
    });
  }
}

test("the sound detector adapts to the room", () => {
  const frame = (level: number) => {
    const pcm = Buffer.alloc(640);
    for (let offset = 0; offset < pcm.length; offset += 2) pcm.writeInt16LE(Math.round((offset % 4 ? 1 : -1) * level * 32_768), offset);
    return pcm;
  };
  for (const room of [0.001, 0.007, 0.012, 0.02]) {
    const heard = createSoundDetector();
    const quiet = Array.from({ length: 100 }, () => heard(frame(room)));
    assert.equal(quiet.slice(5).some(Boolean), false, `room noise at ${room} counted as speech`);
    assert.equal(heard(frame(0.08)), true, `speech was missed in a room at ${room}`);
    assert.equal(heard(frame(room)), false);
  }
});

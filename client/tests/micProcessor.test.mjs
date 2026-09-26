import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const script = readFileSync(new URL('../public/mic-processor.js', import.meta.url), 'utf8');
for (const sampleRate of [44100, 48000]) {
  test(`worklet produces 20ms little-endian PCM16 and RMS at ${sampleRate}Hz`, () => {
    let Processor;
    const packets = [];
    const context = vm.createContext({
      sampleRate,
      AudioWorkletProcessor: class { port = { postMessage: value => packets.push(value) }; },
      registerProcessor: (_, implementation) => { Processor = implementation; },
    });
    vm.runInContext(script, context);
    const processor = new Processor();
    const samples = new Float32Array(Math.round(sampleRate * .02));
    samples.fill(.5);
    samples[0] = -1;
    samples[1] = 1;
    processor.process([[samples]]);
    assert.equal(packets.length, 1);
    const { pcm, rms } = packets[0];
    assert.equal(pcm.byteLength, samples.length * 2);
    const view = new DataView(pcm);
    assert.equal(view.getInt16(0, true), -32768);
    assert.equal(view.getInt16(2, true), 32767);
    assert.equal(view.getInt16(4, true), 16383);
    assert.ok(Math.abs(rms - Math.sqrt((samples.length * .25 + 1.5) / samples.length)) < 1e-6);
  });
}

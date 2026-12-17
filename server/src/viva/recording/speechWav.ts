import { pcm16ToWav } from "../../utils/wav.js";

const SPEECH_RATE = 16_000;

/** Bring 16-bit mono sound down to 16 kHz, which is enough for speech, by averaging the samples that fall together. */
function toSpeechRate(pcm: Buffer, sampleRate: number): Buffer {
  if (sampleRate <= SPEECH_RATE) return pcm;
  const samples = Math.floor(pcm.length / 2);
  const step = sampleRate / SPEECH_RATE;
  const count = Math.floor(samples / step);
  const result = Buffer.alloc(count * 2);
  for (let index = 0; index < count; index++) {
    const from = Math.floor(index * step);
    const to = Math.max(from + 1, Math.floor((index + 1) * step));
    let sum = 0;
    for (let sample = from; sample < to; sample++) sum += pcm.readInt16LE(sample * 2);
    result.writeInt16LE(Math.round(sum / (to - from)), index * 2);
  }
  return result;
}

export function speechWav(frames: readonly Buffer[], sampleRate: number): Buffer {
  return pcm16ToWav(toSpeechRate(Buffer.concat(frames), sampleRate), Math.min(sampleRate, SPEECH_RATE));
}

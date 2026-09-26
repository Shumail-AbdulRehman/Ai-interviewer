class MicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();

    // We want approximately 20ms of audio per chunk.
    //
    // Example if microphone = 48000 Hz:
    //
    // 48000 × 0.020
    // = 960 samples
    this.chunkSize = Math.round(sampleRate * 0.02);

    this.buffer = new Float32Array(this.chunkSize);

    this.offset = 0;
  }

  process(inputs) {
    const input = inputs[0];

    if (!input || !input[0]) {
      return true;
    }

    // Only first channel.
    // We only need mono speech.
    const channel = input[0];

    for (let i = 0; i < channel.length; i++) {
      this.buffer[this.offset] = channel[i];

      this.offset++;

      if (this.offset === this.chunkSize) {
        this.sendChunk();

        this.offset = 0;
      }
    }

    return true;
  }

  sendChunk() {
    // PCM16 = 2 bytes per audio sample.
    const pcmBuffer = new ArrayBuffer(
      this.chunkSize * 2
    );

    const view = new DataView(pcmBuffer);

    let sumSquares = 0;

    for (let i = 0; i < this.chunkSize; i++) {
      let sample = this.buffer[i];

      // Browser Float32 audio normally ranges:
      //
      // -1.0 → +1.0
      sample = Math.max(-1, Math.min(1, sample));

      sumSquares += sample * sample;

      // Convert Float32 → PCM16.
      const pcmValue =
        sample < 0
          ? sample * 32768
          : sample * 32767;

      // true = little endian
      view.setInt16(
        i * 2,
        pcmValue,
        true
      );
    }

    // Simple estimate of audio loudness.
    const rms = Math.sqrt(
      sumSquares / this.chunkSize
    );

    // Send PCM back to React.
    this.port.postMessage(
      {
        pcm: pcmBuffer,
        rms,
      },
      [pcmBuffer]
    );
  }
}

registerProcessor(
  "mic-processor",
  MicProcessor
);
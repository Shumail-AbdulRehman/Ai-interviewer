export function pcm16ToWav(
  pcm: Buffer,
  sampleRate: number,
  channels = 1
): Buffer {
  const bitsPerSample = 16;

  const blockAlign =
    channels * (bitsPerSample / 8);

  const byteRate =
    sampleRate * blockAlign;

  const header = Buffer.alloc(44);

  // ----------------------
  // RIFF header
  // ----------------------

  header.write("RIFF", 0);

  header.writeUInt32LE(
    36 + pcm.length,
    4
  );

  header.write("WAVE", 8);

  // ----------------------
  // fmt chunk
  // ----------------------

  header.write("fmt ", 12);

  // PCM fmt chunk length
  header.writeUInt32LE(
    16,
    16
  );

  // Audio format:
  // 1 = PCM
  header.writeUInt16LE(
    1,
    20
  );

  header.writeUInt16LE(
    channels,
    22
  );

  header.writeUInt32LE(
    sampleRate,
    24
  );

  header.writeUInt32LE(
    byteRate,
    28
  );

  header.writeUInt16LE(
    blockAlign,
    32
  );

  header.writeUInt16LE(
    bitsPerSample,
    34
  );

  // ----------------------
  // data chunk
  // ----------------------

  header.write("data", 36);

  header.writeUInt32LE(
    pcm.length,
    40
  );

  return Buffer.concat([
    header,
    pcm,
  ]);
}
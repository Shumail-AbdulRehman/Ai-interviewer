import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, type Page, type WebSocketRoute } from '@playwright/test';
import type { VivaServerFrame } from '../../src/lib/vivaSessionReducer';
import { assignment } from './vivaData';

type ClientFrame = {
  type: string;
  attemptId?: string;
  ticket?: string;
  sampleRate?: number;
  audioId?: string;
  id?: number;
};
type Ready = Extract<VivaServerFrame, { type: 'ready' }>;
type Connection = {
  send: (frame: VivaServerFrame) => void;
  playAudio: (audioId: string, kind: 'ack' | 'prepared' | 'stream') => void;
};
type SocketStep = {
  ready?: Partial<Omit<Ready, 'type'>>;
  onFrame?: (frame: ClientFrame, connection: Connection) => void;
};

const silentMp3 = readFileSync(fileURLToPath(new URL('./silence.mp3', import.meta.url)));

export async function mockVivaSocket(page: Page, script: readonly SocketStep[]) {
  const frames: ClientFrame[] = [];
  let audioFrames = 0;
  let silent = false;
  const connections: (Connection & { socket: WebSocketRoute })[] = [];

  await page.routeWebSocket('**/ws/interview', socket => {
    const step = script[connections.length];
    const connection = {
      socket,
      send(frame: VivaServerFrame) { socket.send(JSON.stringify(frame)); },
      playAudio(audioId: string, kind: 'ack' | 'prepared' | 'stream') {
        connection.send({ type: 'audio.start', audioId, kind });
        // Stream frames may arrive across MP3 frame boundaries.
        socket.send(silentMp3.subarray(0, 512));
        socket.send(silentMp3.subarray(512));
        connection.send({ type: 'audio.end', audioId });
      },
    };
    connections.push(connection);

    socket.onMessage(message => {
      if (typeof message !== 'string') {
        audioFrames++;
        return;
      }
      const frame: ClientFrame = JSON.parse(message);
      frames.push(frame);
      if (frame.type === 'ping') {
        if (!silent && frame.id !== undefined) connection.send({ type: 'pong' });
        return;
      }
      if (!step) throw new Error('Interview socket connected more times than scripted.');
      if (frame.type === 'hello') {
        connection.send({ type: 'ready', resumed: false, elapsedSec: 0, topicIndex: 1, topicCount: assignment.topicCount, ...step.ready });
      }
      step.onFrame?.(frame, connection);
    });
  });

  function current() {
    const connection = connections.at(-1);
    if (!connection) throw new Error('The interview socket has not connected.');
    return connection;
  }
  return {
    frames,
    /** Microphone chunks received so far. */
    audioFrames: () => audioFrames,
    send: (frame: VivaServerFrame) => current().send(frame),
    playAudio: (audioId: string, kind: 'ack' | 'prepared' | 'stream') => current().playAudio(audioId, kind),
    /** The connection stays open, but nothing comes through any more. */
    goSilent() { silent = true; },
    answerAgain() { silent = false; },
    drop: () => current().socket.close({ code: 1011, reason: 'Fixture disconnect' }),
  };
}

/** The live address leads to the sound check first. Passing it starts the interview. */
export async function checkSound(page: Page) {
  await expect(page.getByRole('heading', { name: 'Check your sound first' })).toBeVisible();
  const start = page.getByRole('button', { name: 'Start interview' });
  await expect(start).toBeDisabled();
  await page.getByRole('button', { name: 'Check microphone' }).click();
  await expect(page.getByRole('meter', { name: 'Microphone level' })).toBeVisible();
  await expect(page.getByText('We can hear you.')).toBeVisible();
  await expect(start).toBeDisabled();
  await page.getByRole('button', { name: 'Play sound' }).click();
  await page.getByRole('button', { name: 'I heard it' }).click();
  await start.click();
}

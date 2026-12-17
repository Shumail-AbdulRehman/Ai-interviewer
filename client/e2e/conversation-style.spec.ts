import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import { assignment, nextQuestion, opener } from './fixtures/vivaData';
import { checkSound, mockVivaSocket } from './fixtures/vivaSocket';
import { setupWorkspace } from './fixtures/workspace';

const easier = ['When a key is gone, what stays in its slot?', 'Think of a shop shelf with a gap. What do you leave in the table?', 'Let’s take small parts. Which slot changes first?'];
const examiner = (page: Page) => page.getByRole('region', { name: 'Examiner' });
const lastMinute = (page: Page) => page.getByText('About one minute left');

type Ready = NonNullable<Parameters<typeof mockVivaSocket>[1][number]['ready']>;

async function openInterview(page: Page, ready: Ready = {}) {
  await setupWorkspace(page, 'STUDENT');
  const socket = await mockVivaSocket(page, [{ ready, onFrame(frame, connection) {
    if (frame.type !== 'hello') return;
    connection.send({ type: 'question', id: 'opener', text: opener, final: true });
    connection.send({ type: 'state', value: 'listening' });
  } }]);
  await page.goto(vivaRoutes.liveInterview(assignment.id));
  await checkSound(page);
  await expect(page.getByRole('region', { name: 'You' })).toContainText('Your turn');
  return socket;
}

test('a question that is not clear is reworded three times, and then another topic starts', async ({ page }) => {
  const socket = await openInterview(page);
  for (const [index, text] of easier.entries()) {
    socket.send({ type: 'state', value: 'thinking' });
    socket.send({ type: 'state', value: 'examiner', action: 'rephrase' });
    await expect(examiner(page)).toContainText('is asking it in easier words');
    socket.send({ type: 'question', id: `easier-${index}`, text, final: true });
    await expect(examiner(page)).toContainText(text);
    await expect(examiner(page)).not.toContainText(index ? easier[index - 1] : opener);
    socket.send({ type: 'state', value: 'listening' });
    await expect(page.getByRole('region', { name: 'You' })).toContainText('Your turn');
  }
  socket.send({ type: 'state', value: 'examiner', action: 'reassure_next' });
  socket.send({ type: 'topic.progress', topicIndex: 2 });
  socket.send({ type: 'question', id: 'next', text: nextQuestion, final: true });
  await expect(examiner(page)).toContainText(nextQuestion);
});

test('with more time the last-minute cue waits for the new end', async ({ page }) => {
  await page.clock.install({ time: Date.parse('2030-12-16T09:00:00Z') });
  const socket = await openInterview(page, { elapsedSec: 530, closingNotice: { startSec: 540, softCloseSec: 600 } });
  await expect(lastMinute(page)).toHaveCount(0);
  socket.send({ type: 'topic.progress', topicIndex: 1, closingNotice: { startSec: 840, softCloseSec: 900 } });
  await page.clock.runFor(60_000);
  await expect(lastMinute(page)).toHaveCount(0);
  await page.clock.runFor(255_000);
  await expect(lastMinute(page).first()).toBeVisible();
});

/** Notes the speed of every sound the page plays. */
async function watchSpeed(page: Page) {
  await page.addInitScript(() => {
    const played: { rate: number; pitch: boolean }[] = [];
    Object.assign(window, { played });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.startsWith('blob:')) played.push({ rate: this.playbackRate, pitch: this.preservesPitch });
      return play.call(this);
    };
  });
  return () => page.evaluate(() => (window as unknown as { played: unknown[] }).played);
}

for (const [name, speechRate, rate] of [['a little slower', 0.9, 0.9], ['at normal speed for a server that says nothing about it', undefined, 1]] as const) {
  test(`the voice plays ${name}, and playback is still confirmed`, async ({ page }) => {
    const speeds = await watchSpeed(page);
    const socket = await openInterview(page, speechRate === undefined ? {} : { speechRate });
    socket.playAudio('line', 'prepared');
    await expect.poll(() => socket.frames.some(frame => frame.type === 'audio.played' && frame.audioId === 'line')).toBe(true);
    const supported = await page.evaluate(() => MediaSource.isTypeSupported('audio/mpeg'));
    expect(supported, 'this browser can stream MP3, so the speed was really tested').toBe(true);
    expect(await speeds()).toContainEqual({ rate, pitch: true });
  });
}

test('before starting, the student reads how long it takes and what to do when a question is not clear', async ({ page }) => {
  await setupWorkspace(page, 'STUDENT');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(vivaRoutes.getReady(assignment.id));
    await expect(page.getByRole('heading', { name: 'It takes up to 15 minutes' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Question not clear?' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);
  }
});

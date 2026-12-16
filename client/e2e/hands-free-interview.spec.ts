import { expect, test, type Page } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import { assignment, opener, probe, report } from './fixtures/vivaData';
import { checkSound, mockVivaSocket } from './fixtures/vivaSocket';
import { setupWorkspace } from './fixtures/workspace';

/** Join, hear the opening question and get the turn. */
async function openTurn(page: Page) {
  await setupWorkspace(page, 'STUDENT');
  const socket = await mockVivaSocket(page, [{
    onFrame(frame, connection) {
      if (frame.type === 'hello') {
        connection.send({ type: 'state', value: 'examiner' });
        connection.send({ type: 'question', id: 'opener', text: opener, final: true });
        connection.playAudio('opener', 'prepared');
      }
      if (frame.type === 'audio.played') connection.send({ type: 'state', value: 'listening' });
      if (frame.type === 'control.need_time') {
        connection.send({ type: 'state', value: 'examiner', action: 'grant_time' });
        connection.send({ type: 'state', value: 'listening', action: 'grant_time' });
      }
    },
  }]);
  await page.goto(vivaRoutes.liveInterview(assignment.id));
  await checkSound(page);
  const you = page.getByRole('region', { name: 'You', exact: true });
  const examiner = page.getByRole('region', { name: 'Examiner' });
  await expect(you).toContainText('Your turn');
  return { socket, you, examiner };
}

const pressed = (frames: { type: string }[]) =>
  frames.map(frame => frame.type).filter(type => !['hello', 'ping', 'audio.started', 'audio.played'].includes(type));

test('the student speaks, presses nothing, and a follow-up on the same topic arrives', async ({ page }) => {
  const { socket, you, examiner } = await openTurn(page);
  await expect(you).toContainText('Just talk. I can tell when you’ve finished.');
  socket.send({ type: 'caption', text: 'I would put a marker there', final: false });
  await expect(you).toContainText('Your turn listening');

  socket.send({ type: 'caption', text: 'I would put a marker there.', final: true });
  socket.send({ type: 'state', value: 'thinking' });
  await expect(examiner).toContainText('is thinking about your answer');
  const followUp = 'You said you’d put a marker there. What goes wrong without it?';
  socket.send({ type: 'state', value: 'examiner' });
  socket.send({ type: 'question', id: 'question-4', text: 'You said you’d put a marker there.', final: false });
  socket.send({ type: 'question', id: 'question-4', text: followUp, final: true });
  socket.playAudio('follow-up', 'stream');
  await expect(examiner).toContainText(followUp);
  await expect(page.getByText('Topic 1 of 5')).toBeVisible();
  await expect(you).toContainText('Your turn');
  expect(pressed(socket.frames)).toEqual([]);
});

test('a pause and then more words appear as one answer, because the microphone stays on', async ({ page }) => {
  const { socket, you, examiner } = await openTurn(page);
  socket.send({ type: 'caption', text: 'The search stops.', final: true });
  socket.send({ type: 'state', value: 'thinking' });
  await expect(examiner).toContainText('is thinking about your answer');
  const heard = socket.audioFrames();
  await expect.poll(socket.audioFrames).toBeGreaterThan(heard + 5);

  const whole = 'The search stops. But only at a truly empty slot.';
  socket.send({ type: 'state', value: 'listening' });
  socket.send({ type: 'caption', text: whole, final: false });
  await expect(you.getByText(whole, { exact: true })).toBeVisible();
  await expect(you).toContainText('Your turn');
});

test('a slow reply shows that the examiner is thinking, then asks the question', async ({ page }) => {
  const { socket, examiner } = await openTurn(page);
  socket.send({ type: 'caption', text: 'I would put a marker there.', final: true });
  socket.send({ type: 'state', value: 'thinking' });
  await expect(examiner).toContainText('is thinking about your answer');
  socket.send({ type: 'state', value: 'examiner' });
  socket.playAudio('holding', 'prepared');
  await expect(examiner).toContainText(opener);
  socket.send({ type: 'question', id: 'question-4', text: probe, final: true });
  socket.playAudio('follow-up', 'stream');
  await expect(examiner).toContainText(probe);
});

test('"I need a moment" says that extra time was given and keeps the words already spoken', async ({ page }) => {
  const { socket, you } = await openTurn(page);
  await page.getByRole('button', { name: 'I need a moment' }).click();
  await expect(you).toContainText('Extra time added. Take your time.');
  await expect(you).toContainText('Your turn');
  socket.send({ type: 'caption', text: 'The slot is marked', final: false });
  await expect(you).toContainText('The slot is marked');
  expect(pressed(socket.frames)).toEqual(['control.need_time']);
});

test('the teacher sees that the examiner had a technical problem', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER', { reviewReasons: ['interviewer_fault'] });
  await page.goto(vivaRoutes.report(report.attempt.id));
  await expect(page.getByText('The examiner had a technical problem, so some follow-up questions were not asked.')).toBeVisible();
});

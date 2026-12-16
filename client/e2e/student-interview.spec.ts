import { expect, test } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import type { StudentInterviewCard } from '../src/lib/vivaTypes';
import { answer, assignment, nextQuestion, opener, openTime, probe, slot, studentInterviews } from './fixtures/vivaData';
import { checkSound, mockVivaSocket } from './fixtures/vivaSocket';
import { joinTicket, requestKey, setupWorkspace } from './fixtures/workspace';

const joinKey = `POST /api/student/viva/${assignment.id}/join`;
const openerId = 'topic-1-opener';
const followUpId = 'topic-1-follow-up';
const closingId = 'closing';

test('an interview unlocks by itself when its window opens', async ({ page }) => {
  await page.clock.install({ time: Date.parse(slot.opensAt) - 60_000 });
  let open = false;
  const { requests } = await setupWorkspace(page, 'STUDENT', {
    interviews: () => [{ ...studentInterviews[0], ...slot, state: open ? 'open' : 'preparing' }, studentInterviews[1]],
  });
  await page.goto(vivaRoutes.student());
  const list = page.getByRole('region', { name: 'Your interviews' });
  await expect(list.getByText('Opens in 1 min')).toBeVisible();
  await expect(list.getByText('Not open yet')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Get ready' })).toHaveCount(0);

  open = true;
  await page.clock.fastForward(60_000);
  await expect(page.getByRole('link', { name: 'Get ready' })).toHaveCount(2);
  expect(requests.map(requestKey).filter(key => key === 'GET /api/student/viva').length).toBeGreaterThanOrEqual(2);
  await page.getByRole('link', { name: 'Get ready' }).first().click();
  await expect(page).toHaveURL(vivaRoutes.getReady(assignment.id));
  await expect(page.getByRole('button', { name: 'Start interview' })).toBeDisabled();
  expect(requests.map(requestKey)).not.toContain(joinKey);
});

test('student starts in an open window and finishes with streamed questions, playback acknowledgements and neutral copy', async ({ page }) => {
  await page.clock.setFixedTime('2030-12-16T09:00:00Z');
  const [interview, pastInterview] = studentInterviews;
  let currentInterview = interview;
  const { requests } = await setupWorkspace(page, 'STUDENT', {
    interviews: () => [currentInterview, pastInterview],
  });
  const socket = await mockVivaSocket(page, [{
    onFrame(frame, connection) {
      if (frame.type === 'hello') {
        connection.send({ type: 'state', value: 'examiner' });
        connection.send({ type: 'question', id: openerId, text: opener, final: true });
        connection.playAudio(openerId, 'prepared');
      }
      if (frame.type === 'audio.played' && [openerId, followUpId].includes(frame.audioId ?? '')) {
        connection.send({ type: 'state', value: 'listening' });
      }
      if (frame.type === 'audio.played' && frame.audioId === closingId) {
        currentInterview = { ...interview, state: 'done', durationSec: 360 };
        connection.send({ type: 'ended', reason: 'completed' });
      }
    },
  }]);
  await page.goto(vivaRoutes.student());
  await expect(page.getByText(/You have 1 interview open\. It closes in 1 day\./)).toBeVisible();
  await expect(page.getByRole('heading', { name: assignment.title, level: 2 })).toBeVisible();
  await page.getByRole('link', { name: 'Get ready' }).first().click();
  expect(requests.map(requestKey)).not.toContain(joinKey);
  await checkSound(page);
  await expect(page).toHaveURL(vivaRoutes.liveInterview(assignment.id));
  await expect(page.getByText('Topic 1 of 5')).toBeVisible();
  const examiner = page.getByRole('region', { name: 'Examiner' });
  const you = page.getByRole('region', { name: 'You', exact: true });
  await expect(examiner).toContainText(opener);
  await expect(you).toContainText('Your turn');
  socket.send({ type: 'caption', text: 'Slot ko empty kar do', final: false });
  await expect(you.getByText('Slot ko empty kar do')).toBeVisible();
  // The server decides that the answer is over.
  socket.send({ type: 'caption', text: answer, final: true });
  socket.send({ type: 'state', value: 'thinking' });
  await expect(you.getByText(answer)).toBeVisible();
  await expect(examiner).toContainText('is thinking about your answer');
  socket.send({ type: 'state', value: 'examiner' });
  socket.send({ type: 'question', id: followUpId, text: 'Ab C search karein.', final: false });
  await expect(examiner.getByText('Ab C search karein.', { exact: true })).toBeVisible();

  socket.send({ type: 'question', id: followUpId, text: probe, final: true });
  socket.playAudio(followUpId, 'stream');
  await expect(examiner).toContainText(probe);
  await expect(you).toContainText('Your turn');

  const correctness = /\b(you were (?:right|wrong|correct|incorrect)|(?:correct|incorrect) answer|well done|not understood|your score)\b/i;
  await expect(page.locator('body')).not.toContainText(correctness);
  socket.send({ type: 'state', value: 'closing' });
  socket.playAudio(closingId, 'prepared');
  await expect(page.getByRole('heading', { name: 'You’re done' })).toBeVisible();
  await expect(page.getByText('Your teacher will receive the results.')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(correctness);

  expect(requests.map(requestKey).filter(key => key === joinKey)).toHaveLength(1);
  expect(socket.frames.filter(frame => frame.type === 'hello')).toEqual([
    { type: 'hello', ...joinTicket(1), sampleRate: expect.any(Number) },
  ]);
  expect(socket.frames.map(frame => frame.type).filter(type => !['hello', 'audio.started', 'audio.played', 'ping'].includes(type))).toEqual([]);
  expect(socket.frames.filter(frame => frame.type === 'audio.played').map(frame => frame.audioId))
    .toEqual([openerId, followUpId, closingId]);

  await page.getByRole('link', { name: 'Back to your interviews' }).click();
  await expect(page).toHaveURL(vivaRoutes.student());
  await expect(page.getByRole('region', { name: 'Your interviews' }).getByRole('listitem').filter({ hasText: assignment.title })).toContainText(/Took 6 min.*Sent to teacher/);
  await expect(page.locator('body')).not.toContainText(correctness);
});

test('student advances to Topic 2 of 5 within the same connection', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'STUDENT');
  const socket = await mockVivaSocket(page, [{
    onFrame(frame, connection) {
      if (frame.type === 'hello') {
        connection.send({ type: 'state', value: 'examiner' });
        connection.send({ type: 'question', id: openerId, text: opener, final: true });
        connection.playAudio(openerId, 'prepared');
      }
      if (frame.type === 'audio.played' && frame.audioId === openerId) {
        connection.send({ type: 'state', value: 'listening' });
        connection.send({ type: 'caption', text: answer, final: false });
      }
      if (frame.type === 'audio.played' && frame.audioId === openerId) {
        connection.send({ type: 'caption', text: answer, final: true });
        connection.send({ type: 'state', value: 'thinking' });
        connection.send({ type: 'state', value: 'examiner' });
        connection.send({ type: 'topic.progress', topicIndex: 2 });
        connection.send({ type: 'question', id: 'topic-2-opener', text: nextQuestion, final: true });
        connection.playAudio('topic-2-opener', 'prepared');
      }
    },
  }]);
  await page.goto(vivaRoutes.liveInterview(assignment.id));
  await checkSound(page);
  await expect(page.getByRole('region', { name: 'Examiner' })).toContainText(nextQuestion);
  await expect(page.getByText('Topic 2 of 5')).toBeVisible();
  expect(requests.map(requestKey).filter(key => key === joinKey)).toHaveLength(1);
  expect(socket.frames.filter(frame => frame.type === 'hello')).toHaveLength(1);
});

test('student sees the window closed after the deadline, then can start a retake after the list refreshes', async ({ page }) => {
  const afterDeadline = '2030-12-18T05:00:00.000Z';
  await page.clock.install({ time: afterDeadline });
  const [interview, pastInterview] = studentInterviews;
  let currentInterview: StudentInterviewCard = { ...interview, state: 'closed' };
  const { requests } = await setupWorkspace(page, 'STUDENT', {
    interviews: () => [currentInterview, pastInterview],
  });
  const socket = await mockVivaSocket(page, [{
    onFrame(frame, connection) {
      if (frame.type === 'hello') {
        connection.send({ type: 'question', id: openerId, text: opener, final: true });
        connection.send({ type: 'state', value: 'listening' });
      }
    },
  }]);
  await page.goto(vivaRoutes.student());
  const row = page.getByRole('region', { name: 'Your interviews' }).getByRole('listitem').filter({ hasText: assignment.title });
  await expect(row).toContainText('Closed 17 Dec. Your teacher can give you a retake');
  await expect(row).toContainText('Missed');
  await expect(page.getByRole('link', { name: /Get ready|Start retake/ })).toHaveCount(0);

  currentInterview = {
    ...interview, state: 'retake_open', isRetake: true,
    opensAt: afterDeadline, closesAt: '2030-12-20T16:15:00.000Z',
  };
  await page.clock.fastForward(30_000);
  await expect(row).toContainText('Your teacher gave you a retake. Open until Fri 20 Dec, 9:15 pm');
  await row.getByRole('link', { name: 'Start retake' }).click();
  await expect(page).toHaveURL(vivaRoutes.getReady(assignment.id));
  expect(requests.map(requestKey)).not.toContain(joinKey);

  await checkSound(page);
  await expect(page.getByRole('region', { name: 'Examiner' })).toContainText(opener);
  expect(requests.map(requestKey).filter(key => key === joinKey)).toHaveLength(1);
  expect(socket.frames.filter(frame => frame.type === 'hello')).toEqual([
    { type: 'hello', ...joinTicket(1), sampleRate: expect.any(Number) },
  ]);
});

test('student reconnects with a fresh join ticket, then confirms Leave', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'STUDENT');
  const socket = await mockVivaSocket(page, [
    {
      onFrame(frame, connection) {
        if (frame.type === 'hello') connection.send({ type: 'state', value: 'listening' });
      },
    },
    {
      ready: { resumed: true, elapsedSec: 90, topicIndex: 2 },
      onFrame(frame, connection) {
        if (frame.type === 'hello') {
          connection.send({ type: 'question', id: 'resumed', text: nextQuestion, final: true });
          connection.send({ type: 'state', value: 'listening' });
        }
        if (frame.type === 'leave') connection.send({ type: 'ended', reason: 'left' });
      },
    },
  ]);
  await page.goto(vivaRoutes.liveInterview(assignment.id));
  await checkSound(page);
  await expect(page.getByText('Topic 1 of 5')).toBeVisible();
  await socket.drop();
  const reconnecting = page.getByRole('region', { name: 'Examiner' }).getByText('Reconnecting. Your interview is saved.');
  await expect(reconnecting).toBeVisible();
  await expect(reconnecting).toBeHidden();
  await expect(page.getByText('Topic 2 of 5')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Examiner' })).toContainText(nextQuestion);

  expect(requests.map(requestKey).filter(key => key === joinKey)).toHaveLength(2);
  expect(socket.frames.filter(frame => frame.type === 'hello')).toEqual([
    { type: 'hello', ...joinTicket(1), sampleRate: expect.any(Number) },
    { type: 'hello', ...joinTicket(2), sampleRate: expect.any(Number) },
  ]);

  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Leave the interview?' });
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Keep going' }).click();
  await expect(confirmation).toBeHidden();
  expect(socket.frames.filter(frame => frame.type === 'leave')).toHaveLength(0);
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await confirmation.getByRole('button', { name: 'Leave and submit' }).click();
  await expect(page.getByRole('heading', { name: 'You’re done' })).toBeVisible();
  expect(socket.frames.filter(frame => frame.type === 'leave')).toEqual([{ type: 'leave' }]);
});

test('reloading in the middle of an interview asks for one click and goes back in without a sound check', async ({ page }) => {
  await page.clock.setFixedTime('2030-12-16T09:00:00Z');
  // Playwright's own scripts count as a user gesture, so the page is told when a real click happened.
  await page.addInitScript(() => {
    let clicked = false;
    addEventListener('click', () => { clicked = true; }, true);
    Object.defineProperty(navigator, 'userActivation', { value: { get hasBeenActive() { return clicked; } } });
  });
  const rejoin: StudentInterviewCard = { ...studentInterviews[0], state: 'in_progress', rejoinUntil: '2030-12-16T09:20:00.000Z' };
  const { requests } = await setupWorkspace(page, 'STUDENT', { interviews: () => [rejoin] });
  await mockVivaSocket(page, [{
    ready: { resumed: true, elapsedSec: 90, topicIndex: 2 },
    onFrame(frame, connection) {
      if (frame.type !== 'hello') return;
      connection.send({ type: 'question', id: 'resumed', text: nextQuestion, final: true });
      connection.send({ type: 'state', value: 'listening' });
    },
  }]);
  await page.goto(vivaRoutes.liveInterview(assignment.id));
  await expect(page.getByRole('heading', { name: 'Your interview is still open' })).toBeVisible();
  expect(requests.map(requestKey)).not.toContain(joinKey);
  await page.getByRole('button', { name: 'Rejoin' }).click();
  await expect(page.getByRole('region', { name: 'Examiner' })).toContainText(nextQuestion);
  await expect(page.getByText('Topic 2 of 5')).toBeVisible();
});

test('a blocked microphone is explained and Start stays off until it works', async ({ page }) => {
  await page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let asked = 0;
    navigator.mediaDevices.getUserMedia = constraints => asked++ ? real(constraints) : Promise.reject(new DOMException('Blocked', 'NotAllowedError'));
  });
  await setupWorkspace(page, 'STUDENT');
  await page.clock.setFixedTime(openTime);
  await page.goto(vivaRoutes.getReady(assignment.id));
  await page.getByRole('button', { name: 'Check microphone' }).click();
  const problem = page.getByRole('alert').filter({ hasText: 'Your browser is blocking the microphone' });
  await expect(problem).toContainText('set Microphone to Allow');
  await expect(page.getByRole('button', { name: 'Start interview' })).toBeDisabled();
  await problem.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('We can hear you.')).toBeVisible();
  await expect(problem).toBeHidden();
});

test('old student addresses lead home', async ({ page }) => {
  await page.clock.setFixedTime(openTime);
  await setupWorkspace(page, 'STUDENT');
  for (const path of [
    '/student/assignments', '/student/assignments/a1', '/student/attempts/at1/result',
    '/student/interviews', '/student/interviews/at1',
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(vivaRoutes.student());
    await expect(page.getByRole('heading', { name: assignment.title, level: 2 })).toBeVisible();
  }
});

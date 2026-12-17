import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import type { GiveRetakesBody, StudentInterviewCard } from '../src/lib/vivaTypes';
import { assignment, nextQuestion, opener, report, studentInterviews } from './fixtures/vivaData';
import { checkSound, mockVivaSocket } from './fixtures/vivaSocket';
import { requestKey, setupWorkspace } from './fixtures/workspace';

const start = Date.parse('2030-12-16T09:00:00Z');
const full = { returnWithinSec: 300, returnsLeft: 3 };

/** An interview one minute old, with the first question open. */
async function openInterview(page: Page, returns: { offline?: typeof full; elapsedSec?: number }[] = [], offline = full) {
  let unreachable = false;
  await page.clock.install({ time: start });
  await setupWorkspace(page, 'STUDENT', { joinFails: () => unreachable });
  const listen = (text: string) => (frame: { type: string }, connection: { send: (sent: never) => void }) => {
    if (frame.type !== 'hello') return;
    connection.send({ type: 'question', id: text, text, final: true } as never);
    connection.send({ type: 'state', value: 'listening' } as never);
  };
  const socket = await mockVivaSocket(page, [
    { ready: { elapsedSec: 60, offline }, onFrame: listen(opener) },
    ...returns.map(ready => ({ ready: { resumed: true, elapsedSec: 60, ...ready }, onFrame: listen(opener) })),
  ]);
  await page.goto(vivaRoutes.liveInterview(assignment.id));
  await checkSound(page);
  await expect(page.getByRole('region', { name: 'You' })).toContainText('Your turn');
  return { socket, setUnreachable(value: boolean) { unreachable = value; } };
}
const timer = (page: Page) => page.getByRole('timer', { name: 'Time left to come back' });
const saved = (page: Page) => page.getByRole('region', { name: 'Examiner' }).getByText('Reconnecting. Your interview is saved.');
const secondsLeft = async (page: Page) => {
  const [minutes, seconds] = (await timer(page).innerText()).split(':').map(Number);
  return minutes * 60 + seconds;
};

test('the internet drops and returns, and the same question goes on', async ({ page, context }) => {
  const { socket, setUnreachable } = await openInterview(page, [{ offline: { returnWithinSec: 240, returnsLeft: 2 } }]);
  setUnreachable(true);
  await context.setOffline(true);
  await expect(saved(page)).toBeVisible();
  await expect(timer(page)).toHaveText(/^(5:00|4:5\d)$/);
  await expect(page.getByText('You can still come back 3 times.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Examiner' })).toContainText(opener);
  await page.clock.runFor(60_000);
  const left = await secondsLeft(page);
  expect(left).toBeGreaterThan(220);
  expect(left).toBeLessThanOrEqual(240);

  setUnreachable(false);
  await context.setOffline(false);
  await expect(timer(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'You' })).toContainText('Your turn');
  await expect(page.getByRole('region', { name: 'Examiner' })).toContainText(opener);
  expect(socket.frames.filter(frame => frame.type === 'hello')).toHaveLength(2);
});

test('a connection that goes silent without closing is noticed, and a working one is left alone', async ({ page }) => {
  const { socket, setUnreachable } = await openInterview(page, [{}]);
  await page.clock.runFor(120_000);
  await expect(page.getByRole('region', { name: 'You' })).toContainText('Your turn');
  expect(socket.frames.filter(frame => frame.type === 'hello')).toHaveLength(1);

  setUnreachable(true);
  socket.goSilent();
  await page.clock.runFor(25_000);
  await expect(saved(page)).toBeVisible();
  // The time without an answer counts as offline too.
  expect(await secondsLeft(page)).toBeLessThanOrEqual(286);
  socket.answerAgain();
  setUnreachable(false);
  await page.clock.runFor(6_000);
  await expect(timer(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'You' })).toContainText('Your turn');
});

test('when the time is used up the student reads what happens next', async ({ page }) => {
  const { socket, setUnreachable } = await openInterview(page, [], { returnWithinSec: 30, returnsLeft: 0 });
  setUnreachable(true);
  await socket.drop();
  await expect(page.getByText('You have no returns left. Only a very short break is possible now.')).toBeVisible();
  await page.clock.runFor(31_000);
  await expect(page.getByRole('heading', { name: 'Your connection was lost for too long' })).toBeVisible();
  await expect(page.getByText('What you said was sent to your teacher, who can give you a retake.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to your interviews' })).toBeVisible();
});

test('after closing the page the student rejoins from the list', async ({ page }) => {
  await page.clock.setFixedTime(start);
  const open: StudentInterviewCard = { ...studentInterviews[0], state: 'in_progress', rejoinUntil: '2030-12-16T09:05:00.000Z' };
  await setupWorkspace(page, 'STUDENT', { interviews: () => [open] });
  await mockVivaSocket(page, [{
    ready: { resumed: true, elapsedSec: 90, topicIndex: 2, offline: { returnWithinSec: 200, returnsLeft: 2 } },
    onFrame(frame, connection) {
      if (frame.type !== 'hello') return;
      connection.send({ type: 'question', id: 'resumed', text: nextQuestion, final: true });
      connection.send({ type: 'state', value: 'examiner' });
    },
  }]);
  await page.goto(vivaRoutes.student());
  await page.getByRole('link', { name: 'Rejoin' }).first().click();
  const rejoin = page.getByRole('link', { name: 'Rejoin' }).or(page.getByRole('button', { name: 'Rejoin' }));
  const examiner = page.getByRole('region', { name: 'Examiner' });
  await expect(rejoin.or(examiner).first()).toBeVisible();
  if (await rejoin.count()) await rejoin.first().click();
  await expect(examiner).toContainText(nextQuestion);
  await expect(page.getByText('You’re back. The interview goes on where you left off.')).toBeVisible();
});

test('the student reads the rules before starting', async ({ page }) => {
  await setupWorkspace(page, 'STUDENT');
  await page.goto(vivaRoutes.getReady(assignment.id));
  await expect(page.getByRole('heading', { name: 'If your internet drops' })).toBeVisible();
  await expect(page.getByText('You can come back 3 times, within 5 minutes in total.')).toBeVisible();
});

test('the teacher sees the lost connection and gives a retake from the report', async ({ page }) => {
  await page.clock.setFixedTime('2030-12-18T05:00:00Z');
  const { requests } = await setupWorkspace(page, 'TEACHER', { connectionLost: true });
  await page.goto(vivaRoutes.report(report.attempt.id));
  await expect(page.getByText('Lost connection 2 times, 4 min 20 s offline')).toBeVisible();
  const notice = page.getByRole('status').filter({ hasText: 'Check this mark.' });
  await expect(notice).toContainText('The mark covers only what was asked.');
  await notice.getByRole('button', { name: 'Give retake' }).click();
  const form = page.getByRole('form', { name: 'Give retake' });
  await form.getByLabel('Retake open until').fill('2030-12-20');
  await form.getByRole('button', { name: 'Give retake to 1' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: 'Retake given to 1 student' })).toContainText(report.student.name);
  await expect(notice.getByRole('button', { name: 'Give retake' })).toHaveCount(0);
  const write = requests.filter(request => requestKey(request) === `POST /api/viva-assignments/${assignment.id}/retakes`);
  expect(write.map(request => (request.postDataJSON() as GiveRetakesBody).participantIds)).toEqual([[report.attempt.participantId]]);
});

for (const width of [1440, 390, 320]) {
  for (const name of ['offline', 'report', 'rules'] as const) {
    test(`the ${name} screen is accessible and fits at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      if (name === 'offline') {
        const { socket, setUnreachable } = await openInterview(page);
        setUnreachable(true);
        await socket.drop();
        await expect(timer(page)).toBeInViewport();
        await expect(page.getByText('You can still come back 3 times.')).toBeInViewport();
      } else if (name === 'report') {
        await setupWorkspace(page, 'TEACHER', { connectionLost: true });
        await page.goto(vivaRoutes.report(report.attempt.id));
        await page.getByRole('button', { name: 'Give retake' }).click();
        await expect(page.getByRole('form', { name: 'Give retake' })).toBeVisible();
        // The sticky header would cover a button half way.
        await page.evaluate(() => scrollTo(0, 0));
      } else {
        await setupWorkspace(page, 'STUDENT');
        await page.goto(vivaRoutes.getReady(assignment.id));
        await expect(page.getByRole('heading', { name: 'If your internet drops' })).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical').map(({ id, nodes }) => [id, nodes.map(node => node.html)])).toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}.png` });
    });
  }
}

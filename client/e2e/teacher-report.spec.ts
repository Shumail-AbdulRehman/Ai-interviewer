import { expect, test } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import type { SetScoreBody } from '../src/lib/vivaTypes';
import { answer, correctIdea, probe, report, urduAnswer, wrongWords } from './fixtures/vivaData';
import { requestKey, setupWorkspace } from './fixtures/workspace';

const reportUrl = vivaRoutes.report(report.attempt.id);
const apiPath = `/api/viva-attempts/${report.attempt.id}`;

test('report marks the wrong words and identifies the probe where understanding broke', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER');
  await page.goto(reportUrl);
  const steps = page.getByRole('region', { name: 'Deletion with tombstones' }).getByRole('listitem');
  await expect(steps).toHaveCount(2);
  await expect(steps.nth(0)).not.toContainText('Understanding broke here');
  const broken = steps.filter({ hasText: probe });
  await expect(broken).toContainText('Understanding broke here');
  await expect(broken.locator('mark')).toHaveText(wrongWords);
  await expect(page.getByText(correctIdea, { exact: true })).toBeVisible();
});

test('opens a report from Class Results and changes the mark while preserving the examiner mark', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'TEACHER');
  await page.goto(vivaRoutes.assignment(report.attempt.assignmentId));
  await page.getByRole('table', { name: 'Students' }).getByRole('link', { name: new RegExp(report.student.name) }).click();
  await expect(page.getByRole('region', { name: 'Deletion with tombstones' }).getByRole('listitem').filter({ hasText: probe }))
    .toContainText('Understanding broke here');
  const summary = page.getByRole('complementary', { name: 'Mark' });
  await expect(summary.getByText('6.5 / 10', { exact: true })).toBeVisible();
  await summary.getByRole('button', { name: 'Change mark' }).click();

  const body: SetScoreBody = { score: 7.5, reason: 'Credit the collision example in the transcript.' };
  await summary.getByLabel('New mark').fill(String(body.score));
  await summary.getByLabel('Reason').fill(body.reason);
  await summary.getByRole('button', { name: 'Save mark' }).click();
  await expect(summary.getByText('7.5 / 10', { exact: true })).toBeVisible();
  await expect(summary.getByRole('button', { name: 'Change mark' })).toHaveAttribute('aria-expanded', 'false');
  await expect(summary.getByLabel('New mark')).toBeHidden();
  const writes = requests.filter(request => requestKey(request) === `POST ${apiPath}/score`);
  expect(writes).toHaveLength(1);
  expect(writes[0].postDataJSON()).toEqual(body);

  await page.reload();
  await expect(summary.getByText('7.5 / 10', { exact: true })).toBeVisible();
  await expect(summary).toContainText(`You changed this mark from 6.5. “${body.reason}”`);
});

test('marks a flagged report as checked and clears its notice', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'TEACHER');
  await page.goto(reportUrl);
  const notice = page.getByText('Check this mark.', { exact: true });
  await expect(notice).toBeVisible();
  await page.getByRole('button', { name: 'Mark is fine' }).click();
  await expect(notice).toBeHidden();
  expect(requests.filter(request => request.method() === 'POST').map(requestKey)).toEqual([`POST ${apiPath}/review/resolve`]);
});

test('retries failed marking and displays the marking notice', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'TEACHER', { markingFailed: true });
  await page.goto(reportUrl);
  const failure = page.getByRole('alert').filter({ hasText: 'This interview could not be marked' });
  await expect(failure).toBeVisible();
  await failure.getByRole('button', { name: 'Mark again' }).click();
  await expect(page.getByText('Marking this interview.', { exact: true })).toBeVisible();
  await expect(failure).toBeHidden();
  expect(requests.filter(request => request.method() === 'POST').map(requestKey)).toEqual([`POST ${apiPath}/mark/retry`]);
});

test('the full transcript is always on the page, and search keeps only matching messages', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER');
  await page.goto(reportUrl);
  await page.getByRole('complementary', { name: 'Mark' }).getByRole('link', { name: 'Full transcript' }).click();
  const transcript = page.getByRole('region', { name: 'Full transcript' });
  await expect(transcript.getByRole('heading', { name: 'Full transcript' })).toBeInViewport();
  await expect(transcript.getByRole('listitem')).toHaveCount(6);
  await expect(transcript.getByRole('heading', { level: 3 })).toHaveText(['Deletion with tombstones', 'Load factor and resizing']);
  await expect(transcript.getByText(answer)).toBeVisible();

  // An Urdu sentence with English words reads from the right, first word first.
  const line = transcript.locator('p[dir=auto]').filter({ hasText: urduAnswer });
  await expect(line).toHaveCSS('direction', 'rtl');
  const [first, last] = [line.locator('[lang=ur]').first(), line.locator('[lang=ur]').last()];
  expect((await first.boundingBox())!.x).toBeGreaterThan((await last.boundingBox())!.x);

  await transcript.getByRole('searchbox').fill('CHALTI');
  await expect(transcript.getByRole('listitem')).toHaveCount(1);
  await expect(transcript.locator('.hit')).toHaveText('chalti');
  await expect(transcript.getByRole('heading', { level: 3 })).toHaveText(['Deletion with tombstones']);
  await transcript.getByRole('searchbox').fill('graph');
  await expect(transcript.getByText('No message matches')).toBeVisible();
});

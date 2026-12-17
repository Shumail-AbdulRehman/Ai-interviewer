import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import type { InterviewRecording } from '../src/lib/vivaTypes';
import { assignment, recording, report } from './fixtures/vivaData';
import { requestKey, setupWorkspace } from './fixtures/workspace';

const reportUrl = vivaRoutes.report(report.attempt.id);
const piecePath = `GET /api/viva-attempts/${report.attempt.id}/recording/`;

/** A quiet tone as a real sound file, so the browser really plays it. */
function tone(ms: number) {
  const samples = 16 * ms;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF'); wav.writeUInt32LE(36 + samples * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16_000, 24); wav.writeUInt32LE(32_000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
  for (let index = 0; index < samples; index++) wav.writeInt16LE(Math.round(Math.sin(index / 6) * 300), 44 + index * 2);
  return wav;
}

const withLength = (durationMs: number): InterviewRecording => ({ ...recording, pieces: recording.pieces.map(piece => ({ ...piece, durationMs })) });

async function openReport(page: Page, durationMs: number, pieceSound: (id: string) => Buffer | null = () => tone(durationMs)) {
  const { requests } = await setupWorkspace(page, 'TEACHER', { recording: withLength(durationMs), pieceSound });
  await page.goto(reportUrl);
  const bar = page.getByRole('group', { name: 'Interview recording' });
  const position = bar.getByRole('slider', { name: 'Position' });
  return {
    bar, position,
    fetched: () => requests.map(requestKey).filter(key => key.startsWith(piecePath)).map(key => key.slice(piecePath.length)),
    current: page.locator('.script li.now'),
    seconds: async () => Number(await position.inputValue()) / 1_000,
  };
}

test('the teacher plays the whole interview, and the line being heard is marked', async ({ page }) => {
  const { bar, current, fetched, seconds } = await openReport(page, 700);
  expect(fetched()).toEqual([]);
  await bar.getByRole('combobox', { name: 'Speed' }).selectOption('2');
  // Each line is marked only for a moment, so the page itself writes them down.
  const marked = await page.evaluateHandle(() => {
    const lines: (string | undefined)[] = [];
    new MutationObserver(() => {
      const line = document.querySelector('.script li.now p')?.textContent;
      if (line && line !== lines.at(-1)) lines.push(line);
    }).observe(document.querySelector('.script')!, { subtree: true, attributes: true });
    return lines;
  });
  await bar.getByRole('button', { name: 'Play' }).click();
  await expect.poll(() => marked.jsonValue(), { timeout: 15_000 }).toEqual([0, 1, 2, 3].map(index => report.transcript[index].text));
  await expect(bar.getByRole('button', { name: 'Play' })).toBeVisible({ timeout: 15_000 });
  expect(await seconds()).toBeGreaterThanOrEqual(4);
  await expect(current).toHaveCount(0);
  expect(fetched()).toEqual(recording.pieces.map(({ id }) => id));
});

test('pause keeps the place, and the buttons and the slider move it', async ({ page }) => {
  const { bar, position, current, seconds } = await openReport(page, 8_000);
  await bar.getByRole('button', { name: 'Play' }).click();
  await expect.poll(seconds).toBeGreaterThan(0);
  await bar.getByRole('button', { name: 'Pause' }).click();
  const paused = await seconds();
  await page.waitForTimeout(600);
  expect(await seconds()).toBe(paused);
  await bar.getByRole('button', { name: 'Forward 10 seconds' }).click();
  await expect.poll(seconds).toBeGreaterThanOrEqual(10);
  await bar.getByRole('button', { name: 'Back 10 seconds' }).click();
  await expect.poll(seconds).toBeLessThan(8);
  await position.fill('17000');
  await bar.getByRole('button', { name: 'Play' }).click();
  await expect(current).toContainText(report.transcript[2].text);
  await position.focus();
  await page.keyboard.press('Home');
  await expect(current).toContainText(report.transcript[0].text);
});

test('one line is played with all its parts and nothing else', async ({ page }) => {
  const { bar, current, fetched } = await openReport(page, 500);
  await page.getByRole('button', { name: 'Play Hamza, line 4' }).click();
  await expect(current).toContainText(report.transcript[3].text);
  await expect(current).toHaveCount(0, { timeout: 10_000 });
  await expect(bar.getByRole('button', { name: 'Play' })).toBeVisible();
  expect(fetched()).toEqual(['piece-4', 'piece-6']);
  await expect(page.getByRole('button', { name: /line 5/ })).toHaveCount(0);
});

test('a part that fails says so and can be tried again', async ({ page }) => {
  let broken = true;
  const { bar, current } = await openReport(page, 5_000, () => broken ? null : tone(5_000));
  await bar.getByRole('button', { name: 'Play' }).click();
  const problem = page.getByRole('alert').filter({ hasText: 'This part could not be played' });
  await expect(problem).toBeVisible();
  broken = false;
  await problem.getByRole('button', { name: 'Try again' }).click();
  await expect(current).toContainText(report.transcript[0].text);
  await expect(problem).toHaveCount(0);
});

test('a report without audio has no player', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER');
  await page.goto(reportUrl);
  await expect(page.getByRole('region', { name: 'Full transcript' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Interview recording' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Play/ })).toHaveCount(0);
});

for (const recordingDays of [90, undefined]) {
  test(`a student ${recordingDays ? 'is told about the recording' : 'reads nothing about recording when it is off'}`, async ({ page }) => {
    await setupWorkspace(page, 'STUDENT', { recordingDays });
    await page.goto(vivaRoutes.getReady(assignment.id));
    await expect(page.getByRole('button', { name: 'Start interview' })).toBeVisible();
    await expect(page.getByText('Your teacher can listen to it. The audio is deleted after 90 days.')).toHaveCount(recordingDays ? 1 : 0);
  });
}

for (const width of [1440, 390, 320]) {
  for (const name of ['player', 'notice'] as const) {
    test(`the ${name} is accessible and fits at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      if (name === 'player') {
        const { current } = await openReport(page, 20_000);
        await page.getByRole('button', { name: 'Play Hamza, line 2' }).click();
        await expect(current).toHaveCount(1);
      } else {
        await setupWorkspace(page, 'STUDENT', { recordingDays: 90 });
        await page.goto(vivaRoutes.getReady(assignment.id));
        await expect(page.getByText('This interview is recorded')).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical').map(({ id, nodes }) => [id, nodes.map(node => node.html)])).toEqual([]);
      if (process.env.SHOTS) await page.locator(name === 'player' ? '#transcript' : 'main').screenshot({ path: `${process.env.SHOTS}/${name}-${width}.png` });
    });
  }
}

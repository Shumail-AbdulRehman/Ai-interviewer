import { expect, test } from '@playwright/test';
import { setupWorkspace } from './fixtures/workspace';

async function capture(page: import('@playwright/test').Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, animations: 'disabled' });
  await page.screenshot({ path: `e2e/artifacts/${name}.png`, fullPage: true, animations: 'disabled' });
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`teacher directory ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport); await setupWorkspace(page, 'TEACHER'); await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Classrooms' })).toBeVisible();
    await expect(page.getByText('Software engineering lab')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    await capture(page, `teacher-directory-${viewport.width}`);
  });
  test(`student assignment ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport); await setupWorkspace(page, 'STUDENT'); await page.goto('/student/assignments/a2');
    await expect(page.getByRole('heading', { name: 'Implement and test a graph traversal service' })).toBeVisible();
    await expect(page.getByText(/Interviews are temporarily unavailable/)).toBeVisible();
    await capture(page, `student-assignment-${viewport.width}`);
  });
}

test('assignment editor document 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await setupWorkspace(page, 'TEACHER'); await page.goto('/assignments/a1/edit');
  await expect(page.getByRole('heading', { name: 'Design a reliable library service API' })).toBeVisible();
  await capture(page, 'assignment-editor-1440');
});

test('assignment editor document 390', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await setupWorkspace(page, 'TEACHER'); await page.goto('/assignments/a1/edit');
  await expect(page.getByRole('heading', { name: 'Design a reliable library service API' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await capture(page, 'assignment-editor-390');
});

test('sign in document 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await capture(page, 'sign-in-1440');
});

test('teacher results show primary attempt', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await setupWorkspace(page, 'TEACHER'); await page.goto('/assignments/a2/results');
  await expect(page.getByRole('heading', { name: 'Implement and test a graph traversal service' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Review attempt 1' })).toBeVisible();
  await capture(page, 'teacher-results-1440');
});

test('evidence review 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await setupWorkspace(page, 'TEACHER'); await page.goto('/attempts/at1');
  await expect(page.getByRole('heading', { name: 'Ayesha Khan' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Input validation' })).toBeVisible();
  await capture(page, 'evidence-review-1440');
});

test('evidence review 390', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await setupWorkspace(page, 'TEACHER'); await page.goto('/attempts/at1');
  await expect(page.getByRole('heading', { name: 'Ayesha Khan' })).toBeVisible();
  await capture(page, 'evidence-review-390');
});

test('audio check 390', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await setupWorkspace(page, 'STUDENT'); await page.goto('/student/interviews/preflight?assignmentId=a4');
  await expect(page.getByRole('heading', { name: 'Check your audio' })).toBeVisible();
  await capture(page, 'audio-check-390');
});

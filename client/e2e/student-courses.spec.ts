import { expect, test } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import { secondCourse, studentTerm } from './fixtures/courseData';
import { openScreen } from './fixtures/screens';
import { openTime } from './fixtures/vivaData';
import { setupWorkspace } from './fixtures/workspace';

test('home shows the whole term, and a course shows only its own part', async ({ page }) => {
  await openScreen(page, 'student-home');
  const list = page.getByRole('region', { name: 'Your interviews' });
  await expect(list.getByRole('listitem')).toHaveCount(9);
  await list.getByRole('button', { name: /^Open\b/ }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await list.getByRole('button', { name: /^Past\b/ }).click();
  await expect(list.getByRole('listitem')).toHaveCount(6);

  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await sidebar.getByRole('link', { name: new RegExp(secondCourse.name) }).click();
  await expect(page).toHaveURL(vivaRoutes.studentCourse(secondCourse.id));
  await expect(page.getByRole('region', { name: 'Interviews' }).getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('main')).not.toContainText('Binary trees');
  await page.getByRole('link', { name: 'Get ready' }).first().click();
  await expect(page).toHaveURL(vivaRoutes.getReady('o1'));
});

test('no student page shows a mark', async ({ page }) => {
  await page.clock.setFixedTime(openTime);
  await setupWorkspace(page, 'STUDENT', { interviews: () => studentTerm });
  for (const path of [vivaRoutes.student(), vivaRoutes.studentCourse('c1'), vivaRoutes.studentCourse('c2'), vivaRoutes.getReady('a1'), vivaRoutes.getReady('h4')]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main[aria-busy]')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/score|\bmarks?\b|median|grade|\/ ?10\b/i);
  }
});

test('a pasted invite link opens the course, and other text is refused kindly', async ({ page }) => {
  await setupWorkspace(page, 'STUDENT');
  await page.route('**/api/classrooms/join-preview/fixture-code', route => route.fulfill({
    json: { data: { classroom: { name: 'Databases', courseCode: 'CS-340', description: null }, state: 'CAN_REQUEST' } },
  }));
  await page.route('**/api/classrooms/join-requests', route => route.fulfill({ json: { data: { status: 'PENDING' } } }));
  await page.goto(vivaRoutes.joinCourse());
  const link = page.getByLabel('Invite link');
  await link.fill('my course');
  await page.getByRole('button', { name: 'Find course' }).click();
  await expect(page.getByRole('alert')).toContainText('does not look like an invite link');
  await expect(link).toHaveAttribute('aria-invalid', 'true');
  await link.fill('http://127.0.0.1:4173/join/fixture-code');
  await page.getByRole('button', { name: 'Find course' }).click();
  await expect(page.getByRole('heading', { name: 'Databases' })).toBeVisible();
  await page.getByRole('button', { name: 'Ask to join' }).click();
  await expect(page.getByText('Request sent.')).toBeVisible();
});

import { expect, test } from '@playwright/test';
import { setupWorkspace } from './fixtures/workspace';

test('mobile navigation keeps focus inside and restores it on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setupWorkspace(page, 'STUDENT');
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Open navigation' });
  await expect(toggle).toBeVisible();
  await toggle.click();
  const menu = page.getByRole('dialog', { name: 'Navigation' });
  await expect(menu).toBeVisible();
  await expect(page.locator('#app-content')).toHaveAttribute('inert', '');
  await expect(menu.getByRole('link', { name: 'AI Interviewer' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused();
  await expect(page.locator('#app-content')).not.toHaveAttribute('inert', '');
});

test('unsaved assignment edits require an explicit leave decision', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER');
  await page.goto('/assignments/a1/edit');
  const title = page.getByRole('textbox', { name: /Assignment title/ });
  await expect(title).toHaveValue('Design a reliable library service API');
  await title.fill('Changed without saving');
  await page.getByRole('link', { name: 'Classrooms' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Leave this assignment?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(title).toHaveValue('Changed without saving');
  await page.getByRole('link', { name: 'Classrooms' }).first().click();
  await dialog.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).toHaveURL('/');
});

test('results select the primary attempt and allow an explicit alternate', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER');
  await page.goto('/assignments/a2/results');
  const attempt = page.getByRole('combobox', { name: 'Attempt for Ayesha Khan' });
  await expect(attempt).toHaveValue('at1');
  await expect(page.getByRole('link', { name: 'Review attempt 1' })).toHaveAttribute('href', '/attempts/at1');
  await attempt.selectOption('at2');
  await expect(page.getByRole('link', { name: 'Review attempt 2' })).toHaveAttribute('href', '/attempts/at2');
});

test('a cited answer opens the mobile transcript and returns to its finding', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setupWorkspace(page, 'TEACHER');
  await page.goto('/attempts/at1');
  await page.getByRole('button', { name: 'Answer 02' }).click();
  await expect(page.getByRole('tab', { name: 'Transcript' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#message-2')).toBeFocused();
  await expect(page.locator('#message-2')).toContainText('validation');
  await page.getByRole('button', { name: 'Back to finding' }).click();
  await expect(page.getByRole('tab', { name: 'Review' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#finding-0')).toBeFocused();
  await page.getByRole('tab', { name: 'Review' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Transcript' })).toBeFocused();
});

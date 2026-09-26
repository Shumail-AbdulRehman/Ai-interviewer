import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { setupWorkspace } from './fixtures/workspace';

const cases = [
  { name: 'sign in', role: null, path: '/login', heading: 'Sign in' },
  { name: 'teacher directory', role: 'TEACHER' as const, path: '/', heading: 'Classrooms' },
  { name: 'assignment editor', role: 'TEACHER' as const, path: '/assignments/a1/edit', heading: 'Design a reliable library service API' },
  { name: 'student assignment', role: 'STUDENT' as const, path: '/student/assignments/a2', heading: 'Implement and test a graph traversal service' },
];
for (const item of cases) test(`${item.name} has no serious accessibility violations`, async ({ page }) => {
  if (item.role) await setupWorkspace(page, item.role);
  await page.goto(item.path);
  await expect(page.getByRole('heading', { name: item.heading })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
});

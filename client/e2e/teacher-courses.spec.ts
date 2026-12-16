import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import { secondCourse } from './fixtures/courseData';
import { openScreen } from './fixtures/screens';
import { assignment, course, openTime, report } from './fixtures/vivaData';
import { requestKey, setupWorkspace } from './fixtures/workspace';

test('a teacher goes from all courses into one, and the sidebar follows', async ({ page }) => {
  await openScreen(page, 'courses');
  const sidebar = page.getByRole('complementary', { name: 'Sidebar' });
  await expect(sidebar.locator('[aria-current=page]')).toHaveText('All courses');
  await expect(page.getByRole('region', { name: 'Needs you' }).getByRole('listitem')).toHaveCount(2);
  await page.getByRole('main').getByRole('link', { name: new RegExp(course.name) }).click();
  await expect(page).toHaveURL(vivaRoutes.course(course.id));
  await expect(page.getByRole('heading', { name: course.name, level: 1 })).toBeFocused();

  for (const [label, url] of [['Assignments', vivaRoutes.courseAssignments(course.id)], ['Students', vivaRoutes.courseStudents(course.id)]]) {
    await sidebar.getByRole('link', { name: new RegExp(`^${label}`) }).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole('heading', { name: label, level: 1 })).toBeVisible();
    await expect(sidebar.locator('[aria-current=page]')).toContainText(label);
  }
  await sidebar.getByRole('link', { name: new RegExp(secondCourse.name) }).hover();
  await expect(sidebar.getByRole('link', { name: 'New course' })).toHaveAttribute('href', '/classrooms/new');
});

test('on a phone the same places are behind the course name and three tabs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openScreen(page, 'course');
  await expect(page.getByRole('complementary', { name: 'Sidebar' })).toBeHidden();
  const tabs = page.getByRole('navigation', { name: 'Course pages' });
  await tabs.getByRole('link', { name: 'Students' }).click();
  await expect(page).toHaveURL(vivaRoutes.courseStudents(course.id));
  await expect(tabs.locator('[aria-current=page]')).toHaveText('Students');
  await page.getByRole('banner').locator('summary').first().click();
  await page.getByRole('banner').getByRole('link', { name: 'All courses' }).click();
  await expect(page).toHaveURL(vivaRoutes.teacher());
  await expect(page.getByRole('banner').getByRole('link', { name: 'New course' })).toBeHidden();
});

test('assignments can be filtered and searched, and open their results', async ({ page }) => {
  await openScreen(page, 'assignments');
  await expect(page.getByRole('row')).toHaveCount(6);
  await page.getByRole('button', { name: /^Open\b/ }).click();
  await expect(page.getByRole('table')).toHaveCount(0);
  await page.getByRole('button', { name: /^All\b/ }).click();
  await page.getByRole('link', { name: new RegExp(assignment.title) }).click();
  await expect(page).toHaveURL(vivaRoutes.assignment(assignment.id, `?classroomId=${course.id}`));
});

test('students can be searched, exported and removed, and a mark opens its report', async ({ page }) => {
  await page.clock.setFixedTime(openTime);
  const { requests } = await setupWorkspace(page, 'TEACHER');
  await page.goto(vivaRoutes.courseStudents(course.id));
  const rows = page.getByRole('rowheader');
  await expect(rows).toHaveCount(4);
  await page.getByRole('searchbox', { name: 'Search students' }).fill('ayesha');
  await expect(rows).toHaveCount(1);
  await page.getByRole('searchbox', { name: 'Search students' }).fill('');
  await page.getByRole('button', { name: /^Latest below 5/ }).click();
  await expect(rows).toHaveText([/Ayesha Khan/]);
  await page.getByRole('button', { name: /^All\b/ }).click();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export marks' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Data-Structures-marks.csv');
  expect(readFileSync(await file.path(), 'utf8')).toContain('"Hamza Raza","bscs-22-041@example.test",6.5,6.0,6.5,5.0,6.5,6.1');

  const sara = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /Sara Ali/ }) });
  await sara.locator('summary').click();
  await sara.getByRole('button', { name: 'Remove from course' }).click();
  const dialog = page.getByRole('dialog', { name: 'Remove Sara Ali?' });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(rows).toHaveCount(4);
  await sara.locator('summary').click();
  await sara.getByRole('button', { name: 'Remove from course' }).click();
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(rows).toHaveCount(3);
  expect(requests.map(requestKey).filter(key => key.startsWith('DELETE'))).toEqual([`DELETE /api/classrooms/${course.id}/members/member-p4`]);

  await page.getByRole('link', { name: `Hamza Raza, ${assignment.title}: 6.5` }).click();
  await expect(page).toHaveURL(vivaRoutes.report(report.attempt.id, `?classroomId=${course.id}`));
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 1440, height: 500 }]) {
  test(`the menu of a student adds no scroll bar at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openScreen(page, 'students');
    const table = page.getByRole('region', { name: 'Marks by student' });
    // The last row is where the menu used to stick out of the box.
    const summary = table.locator('.rowmenu summary').last();
    await summary.scrollIntoViewIfNeeded();
    const size = () => table.evaluate(box => [box.scrollHeight, box.clientHeight, box.scrollWidth]);
    const closed = await size();
    expect(closed[0]).toBe(closed[1]);
    await summary.click();
    const remove = table.getByRole('button', { name: 'Remove from course' });
    await expect(remove).toBeInViewport({ ratio: 1 });
    expect(await size()).toEqual(closed);
    if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}/menu-${viewport.width}-${viewport.height}.png` });
    await page.keyboard.press('Escape');
    await expect(remove).toBeHidden();
    await expect(summary).toBeFocused();
  });
}

test('a new teacher is led to their first course', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER', { noCourses: true });
  await page.goto(vivaRoutes.teacher());
  await page.getByRole('main').getByRole('link', { name: /course/i }).first().click();
  await expect(page).toHaveURL('/classrooms/new');
  await expect(page.getByRole('heading', { name: 'New course' })).toBeVisible();
});

test('logging out ends the session', async ({ page }) => {
  await openScreen(page, 'courses');
  await page.route('**/auth/v1/logout**', route => route.fulfill({ status: 204 }));
  await page.getByRole('complementary', { name: 'Sidebar' }).locator('.acct summary').click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login/);
});

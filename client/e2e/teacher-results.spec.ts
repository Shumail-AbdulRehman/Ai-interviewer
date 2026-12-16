import { expect, test } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import { openScreen } from './fixtures/screens';
import { assignment, classView, course, opener, report, topicGuide } from './fixtures/vivaData';
import { setupWorkspace } from './fixtures/workspace';

const courseSearch = `?classroomId=${course.id}`;

test('what needs the teacher leads straight to the place to act', async ({ page }) => {
  await openScreen(page, 'course');
  const attention = page.getByRole('region', { name: 'Needs you' });
  await expect(attention).toContainText(/2\s*students missed the deadline/);
  await expect(attention).toContainText(/Bilal Siddiqi and Sara Ali/);
  await attention.getByRole('button', { name: 'Check mark' }).click();
  await expect(page).toHaveURL(vivaRoutes.report(report.attempt.id, courseSearch));
  await expect(page.getByRole('heading', { name: report.student.name, level: 1 })).toBeVisible();
});

test('Give retake opens Class Results with the Not taken filter selected', async ({ page }) => {
  await openScreen(page, 'course');
  await page.getByRole('region', { name: 'Needs you' }).getByRole('link', { name: 'Give retake', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Not taken\b/ })).toHaveAttribute('aria-pressed', 'true');
  const students = page.getByRole('table', { name: 'Students' });
  await expect(students.getByRole('rowheader')).toHaveCount(2);
  await expect(students.getByRole('rowheader', { name: /Bilal Siddiqi/ })).toBeVisible();
  await expect(students.getByRole('rowheader', { name: /Sara Ali/ })).toBeVisible();
});

test('class shows a summary, topic charts, score distribution and statuses, then filters and opens a report', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER');
  await page.goto(vivaRoutes.assignment(assignment.id));
  await expect(page.getByRole('main')).toContainText(
    'Most interviewed students understood Chaining vs open addressing. Deletion with tombstones is the gap. 1 student shared this mistake: Deleting just sets the slot to empty.',
  );

  const topics = page.getByRole('region', { name: 'What to teach again' });
  await expect(topics.getByRole('heading', { level: 3 })).toHaveText(classView.topics.map(topic => topic.name));
  for (const { name, understood, partly, notUnderstood } of classView.topics) {
    await expect(topics.getByRole('img', { name: `${name}: ${understood} understood, ${partly} partly, ${notUnderstood} not understood` })).toBeVisible();
  }
  await expect(page.getByRole('region', { name: 'Marks out of 10' }).getByLabel('Mark 4 to 4.9, 1 student')).toBeVisible();

  const students = page.getByRole('table', { name: 'Students' });
  await expect(students.getByRole('rowheader')).toHaveCount(4);
  for (const [name, status] of [
    ['Hamza Raza', 'Check this mark'],
    ['Ayesha Khan', 'Marked'],
    ['Bilal Siddiqi', 'Missed deadline'],
    ['Sara Ali', 'Missed deadline'],
  ]) {
    const row = students.getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(name) }) });
    await expect(row.getByRole('cell', { name: status, exact: true })).toBeVisible();
  }
  const belowFive = page.getByRole('button', { name: /Below 5/ });
  await belowFive.click();
  await expect(belowFive).toHaveAttribute('aria-pressed', 'true');
  await expect(students.getByRole('rowheader')).toHaveCount(1);
  await expect(students.getByRole('link', { name: /Ayesha Khan/ })).toBeVisible();
  await page.getByRole('button', { name: /^All\b/ }).click();
  await students.getByRole('link', { name: /Hamza Raza/ }).click();
  await expect(page).toHaveURL(vivaRoutes.report(report.attempt.id, courseSearch));
  await expect(page.getByRole('heading', { name: 'Hamza Raza' })).toBeVisible();
});

test('topics list core first with PDF sources and opening questions', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER');
  await page.goto(vivaRoutes.assignment(assignment.id));
  await page.getByRole('link', { name: 'See the 5 topics' }).click();
  await expect(page).toHaveURL(vivaRoutes.topics(assignment.id, courseSearch));
  await expect(page.getByText(topicGuide.pdfName, { exact: false })).toBeVisible();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 2 })).toHaveText([
    '1. Deletion with tombstones', '2. Load factor and resizing', '3. Chaining vs open addressing', '4. Hash functions', '5. Primary clustering',
  ]);
  const first = page.getByRole('region', { name: 'Deletion with tombstones' });
  await expect(first.getByText('Section 3, page 4')).toBeVisible();
  await expect(first.getByText(opener)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Primary clustering' }).getByText('Asked if there is time', { exact: true })).toBeVisible();
});

test('old teacher addresses lead to the same pages', async ({ page }) => {
  await setupWorkspace(page, 'TEACHER');
  for (const [oldPath, destination, heading] of [
    ['/classrooms/c1', vivaRoutes.course(course.id), course.name],
    ['/classrooms/c1/roster?classroomId=c1', vivaRoutes.courseStudents(course.id), 'Students'],
    ['/?classroomId=c1', vivaRoutes.course(course.id), course.name],
    ['/classrooms/c1/assignments/new', vivaRoutes.newAssignment(courseSearch), 'New assignment'],
    ['/assignments/a1/edit?classroomId=c1', vivaRoutes.assignment(assignment.id, courseSearch), assignment.title],
    ['/assignments/a1/results', vivaRoutes.assignment(assignment.id), assignment.title],
    ['/attempts/at1', vivaRoutes.report(report.attempt.id), report.student.name],
  ]) {
    await page.goto(oldPath);
    await expect(page).toHaveURL(destination);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
  }
});

import { expect, test, type Page } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import type { CreateAssignmentBody } from '../src/lib/vivaTypes';
import { assignment, course, openTime, preparation, topicGuide } from './fixtures/vivaData';
import { assignmentPdf, requestKey, setupWorkspace } from './fixtures/workspace';

const createPath = `POST /api/classrooms/${course.id}/viva-assignments`;
const uploadPath = `POST /api/viva-assignments/${assignment.id}/pdf`;
const preparePath = `/api/viva-assignments/${assignment.id}/prepare`;
const form: CreateAssignmentBody = {
  title: assignment.title, deadline: assignment.deadline,
};

async function fillAssignment(page: Page) {
  await page.clock.setFixedTime(openTime);
  await page.goto(vivaRoutes.course(course.id));
  await page.getByRole('link', { name: 'New assignment' }).click();
  await expect(page.getByRole('heading', { name: 'New assignment' })).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill(form.title);
  await page.getByLabel('Students can take it until').fill('2030-12-17');
  const time = page.getByLabel('Deadline time');
  await expect(time).toHaveValue('23:59');
  await time.fill('23:00');

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a PDF or drop it here' }).click();
  await (await chooser).setFiles(assignmentPdf);
}

test('creates an assignment with only a title and deadline, uploads its PDF and follows preparation through publication', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'TEACHER', {
    preparationPolls: [preparation('BUILD_GUIDE'), preparation('MAKE_AUDIO'), preparation('SCHEDULE'),
      preparation('PUBLISH'), preparation('DONE')],
  });
  await fillAssignment(page);
  const preview = page.getByRole('complementary', { name: 'Student preview' });
  await expect(preview).toContainText('What your 4 students will see');
  await expect(preview).toContainText(form.title);
  await expect(preview).toContainText('Take it any time before Tuesday 17 December, 11:00 pm');
  await page.getByRole('button', { name: 'Create assignment' }).click();
  await expect(page.getByRole('heading', { name: 'Getting it ready' })).toBeVisible();
  const checklist = page.getByRole('list', { name: 'Preparation steps' });
  await expect(checklist.locator('[aria-current="step"]')).toContainText('Find the topics');
  await expect(checklist.locator('[aria-current="step"]')).toContainText('Write the questions and record the examiner’s voice');
  await expect(checklist.locator('[aria-current="step"]')).toContainText('Open it to 4 students');
  await expect(page.getByRole('heading', { name: 'It’s open' })).toBeVisible();
  await expect(checklist.getByRole('listitem')).toHaveText([
    /^Read the PDF, 5 pages\s*Done$/, /^Found 5 topics\s*Done$/,
    /^Write the questions and record the examiner’s voice\s*Done$/, /^Open it to 4 students\s*Done$/,
  ]);

  const writes = requests.filter(request => request.method() === 'POST');
  expect(writes.map(requestKey)).toEqual([createPath, uploadPath, `POST ${preparePath}`]);
  expect(writes[0].postDataJSON()).toEqual(form);
  expect(writes[1].headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/);
  expect(writes[1].postData()).toContain(`name="assignmentPdf"; filename="${topicGuide.pdfName}"`);
  expect(writes[1].postData()).toContain('%PDF-1.4');
  expect(requests.map(requestKey).filter(key => key === `GET ${preparePath}`)).toHaveLength(5);

  await page.getByRole('link', { name: 'Open assignment' }).click();
  await expect(page).toHaveURL(vivaRoutes.assignment(assignment.id, `?classroomId=${course.id}`));
  await expect(page.getByRole('heading', { name: assignment.title })).toBeVisible();
});

test('shows the scanned PDF error beside the upload', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'TEACHER', {
    pdfError: { code: 'PDF_NO_TEXT', message: 'The PDF has no readable text.' },
  });
  await fillAssignment(page);
  await page.getByRole('button', { name: 'Create assignment' }).click();
  await expect(page.getByRole('alert').filter({ hasText: `We could not read ${topicGuide.pdfName}` })).toContainText(/looks like a scan with no readable text/i);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Replace' }).click();
  expect((await chooser).isMultiple()).toBe(false);
  expect(requests.filter(request => request.method() === 'POST').map(requestKey)).toEqual([createPath, uploadPath]);
});

test('shows the server deadline error beside the deadline', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'TEACHER', {
    createError: {
      code: 'ASSIGNMENT_CHANGED', message: 'Choose a deadline in the future.', details: undefined,
    },
  });
  await fillAssignment(page);
  await page.getByRole('button', { name: 'Create assignment' }).click();
  const end = page.getByLabel('Students can take it until');
  await expect(end).toHaveAttribute('aria-invalid', 'true');
  await expect(end).toHaveAccessibleDescription('Choose a deadline in the future.');
  expect(requests.filter(request => request.method() === 'POST').map(requestKey)).toEqual([createPath]);
});

test('shows automatic retry, then offers manual retry after terminal failure', async ({ page }) => {
  const safeError = { code: 'AUDIO_FAILED', message: 'Could not prepare the opening questions. Try again.' };
  const retrying = { ...preparation('BUILD_GUIDE'), error: {
    code: 'GUIDE_INVALID', message: 'Could not prepare the guide.', reason: 'The guide needs at least 3 topics.',
  } };
  const { requests } = await setupWorkspace(page, 'TEACHER', {
    initialPreparation: retrying,
    preparationPolls: [retrying, preparation('MAKE_AUDIO', safeError), preparation('DONE')],
  });
  await page.goto(vivaRoutes.preparing(assignment.id, `?classroomId=${course.id}`));
  const automatic = page.getByRole('status').filter({ hasText: 'Having trouble with the AI service. Retrying automatically.' });
  await expect(automatic).toContainText(retrying.error.reason);
  await expect(automatic.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  const failure = page.getByRole('alert').filter({ hasText: safeError.message });
  await expect(page.getByRole('heading', { name: 'It is not ready yet' })).toBeVisible();
  await failure.getByRole('button', { name: 'Try again' }).click();
  await expect(failure).toBeHidden();
  await expect(page.getByRole('heading', { name: 'It’s open' })).toBeVisible();
  expect(requests.filter(request => request.method() === 'POST').map(requestKey)).toEqual([`POST ${preparePath}`]);
});

test('a course without students leads to an invite link, and an approved student appears in the list', async ({ page }) => {
  const { requests } = await setupWorkspace(page, 'TEACHER', { emptyClass: true });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(vivaRoutes.assignment(assignment.id, `?classroomId=${course.id}`));
  await page.getByRole('link', { name: 'Invite students' }).click();
  await expect(page).toHaveURL(vivaRoutes.courseStudents(course.id));
  await expect(page.getByRole('heading', { name: 'Students', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Invite students' }).click();
  await page.getByRole('dialog', { name: 'Create a new invite link?' }).getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByRole('textbox', { name: 'Invite link', exact: true })).toHaveValue(/\/join\/fixture-code$/);
  await expect(page.getByText('Copied. Send it to your students.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/join\/fixture-code$/);

  await expect(page.getByText('1 student asked to join')).toBeVisible();
  await page.getByRole('button', { name: 'Approve Amina Tariq' }).click();
  await expect(page.getByText('1 student asked to join')).toBeHidden();
  await expect(page.getByRole('rowheader', { name: /Amina Tariq/ })).toBeVisible();
  expect(requests.filter(request => request.method() === 'POST').map(requestKey)).toEqual([
    `POST /api/classrooms/${course.id}/join-code/rotate`, 'POST /api/classrooms/join-requests/request-1/approve',
  ]);
});

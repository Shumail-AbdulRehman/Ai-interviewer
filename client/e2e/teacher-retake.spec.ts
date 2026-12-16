import { expect, test } from '@playwright/test';
import { vivaRoutes } from '../src/lib/vivaRoutes';
import type { GiveRetakesBody } from '../src/lib/vivaTypes';
import { assignment, classView, course } from './fixtures/vivaData';
import { requestKey, setupWorkspace } from './fixtures/workspace';

const resultsPath = vivaRoutes.assignment(assignment.id, `?classroomId=${course.id}`);
const retakeKey = `POST /api/viva-assignments/${assignment.id}/retakes`;
const [bilal, sara] = classView.students.filter(student => student.status === 'missed_deadline');
const date = '2030-12-20';
const time = '21:15';
const body = {
  participantIds: [bilal.participantId, sara.participantId],
  closesAt: '2030-12-20T16:15:00.000Z',
  note: 'Missed the original deadline.',
} satisfies GiveRetakesBody;

for (const startsInterview of [false, true]) {
  test(startsInterview ? 'lists the name and reason when a selected student is skipped' : 'gives a retake to two selected Not taken students', async ({ page }) => {
    await page.clock.setFixedTime('2030-12-18T05:00:00Z');
    const { requests } = await setupWorkspace(page, 'TEACHER', {
      startsInterviewBeforeRetake: startsInterview ? sara.participantId : undefined,
    });
    await page.goto(resultsPath);

    const roster = page.getByRole('region', { name: 'Students' });
    const notTaken = roster.getByRole('button', { name: /^Not taken\b/ });
    await notTaken.click();
    await expect(notTaken).toHaveAttribute('aria-pressed', 'true');
    const picked = roster.getByRole('checkbox');
    await expect(picked).toHaveCount(2);
    for (const student of [bilal, sara]) {
      await roster.getByRole('checkbox', { name: `Select ${student.name}`, exact: true }).check();
    }
    await expect(roster.getByText('2 students selected', { exact: true })).toBeVisible();
    await roster.getByRole('button', { name: 'Give retake', exact: true }).click();

    const form = roster.getByRole('form', { name: 'Give retake' });
    const deadline = form.getByLabel('Retake open until');
    await expect(deadline).toBeFocused();
    await deadline.fill(date);
    const deadlineTime = form.getByLabel('Retake deadline time');
    await expect(deadlineTime).toHaveValue('23:59');
    await deadlineTime.fill(time);
    await form.getByLabel('Note for your records (optional)').fill(body.note);
    await expect(form.getByText('Their latest interview counts. Earlier ones stay in their report.')).toBeVisible();
    await form.getByRole('button', { name: 'Give retake to 2', exact: true }).click();
    await expect(form).toBeHidden();

    const write = requests.filter(request => request.method() === 'POST');
    expect(write.map(requestKey)).toEqual([retakeKey]);
    expect(write[0].postDataJSON()).toEqual(body);

    const granted = roster.getByRole('status').filter({
      hasText: startsInterview ? 'Retake given to 1 student' : 'Retake given to 2 students',
    });
    await expect(granted).toContainText(startsInterview ? bilal.name : `${bilal.name}, ${sara.name}`);
    const skipped = roster.getByRole('status').filter({ hasText: '1 student skipped' });
    if (startsInterview) {
      await expect(skipped.getByRole('listitem')).toHaveText(`${sara.name}. Interviewing now.`);
    } else {
      await expect(skipped).toHaveCount(0);
    }

    await roster.getByRole('button', { name: /^All\b/ }).click();
    const table = roster.getByRole('table', { name: 'Students' });
    const updatedRows = [
      [bilal.name, /Retake until Fri 20 Dec, 9:15 pm/],
      [sara.name, startsInterview ? /^Interviewing now$/ : /Retake until Fri 20 Dec, 9:15 pm/],
    ] as const;
    for (const [name, status] of updatedRows) {
      const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
      await expect(row.getByRole('cell', { name: status })).toBeVisible();
      await expect(row.getByRole('checkbox')).not.toBeChecked();
    }
  });
}

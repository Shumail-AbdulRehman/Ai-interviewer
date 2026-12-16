import { expect, type Page } from '@playwright/test';
import { vivaRoutes } from '../../src/lib/vivaRoutes';
import { studentTerm } from './courseData';
import { answer, assignment, course, openTime, opener, preparation, probe, report, topicGuide } from './vivaData';
import { checkSound, mockVivaSocket } from './vivaSocket';
import { assignmentPdf, setupWorkspace } from './workspace';

export const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];

const search = `?classroomId=${course.id}`;
export const screenRoutes = {
  courses: { role: 'TEACHER', path: vivaRoutes.teacher(), heading: 'All courses' },
  course: { role: 'TEACHER', path: vivaRoutes.course(course.id), heading: course.name },
  assignments: { role: 'TEACHER', path: vivaRoutes.courseAssignments(course.id), heading: 'Assignments' },
  students: { role: 'TEACHER', path: vivaRoutes.courseStudents(course.id), heading: 'Students' },
  'new-course': { role: 'TEACHER', path: '/classrooms/new', heading: 'New course' },
  create: { role: 'TEACHER', path: vivaRoutes.newAssignment(search), heading: 'New assignment' },
  preparing: { role: 'TEACHER', path: vivaRoutes.preparing(assignment.id, search), heading: 'Getting it ready' },
  published: { role: 'TEACHER', path: vivaRoutes.preparing(assignment.id, search), heading: 'It’s open' },
  results: { role: 'TEACHER', path: vivaRoutes.assignment(assignment.id, search), heading: assignment.title },
  report: { role: 'TEACHER', path: vivaRoutes.report(report.attempt.id, search), heading: report.student.name },
  topics: { role: 'TEACHER', path: vivaRoutes.topics(assignment.id, search), heading: 'What students are asked about' },
  'student-home': { role: 'STUDENT', path: vivaRoutes.student(), heading: 'Hi Hamza' },
  'student-course': { role: 'STUDENT', path: vivaRoutes.studentCourse(course.id), heading: course.name },
  join: { role: 'STUDENT', path: vivaRoutes.joinCourse(), heading: 'Join a course' },
  'get-ready': { role: 'STUDENT', path: vivaRoutes.getReady(assignment.id), heading: 'Check your sound first' },
  'sign-in': { role: 'STUDENT', path: '/login', heading: 'Sign in' },
  'sign-up': { role: 'STUDENT', path: '/signup?role=student', heading: 'Create a student account' },
} as const;

export type Screen = keyof typeof screenRoutes | 'live-question' | 'live-answer' | 'live-thinking';
export const screens = [...Object.keys(screenRoutes) as (keyof typeof screenRoutes)[], 'live-question', 'live-answer', 'live-thinking'] as const;

async function openLive(page: Page, moment: 'question' | 'answer' | 'thinking') {
  await setupWorkspace(page, 'STUDENT', { interviews: () => studentTerm });
  await mockVivaSocket(page, [{
    ready: { topicIndex: 3, elapsedSec: 550, closingNotice: { startSec: 540, softCloseSec: 600 } },
    onFrame(frame, connection) {
      if (frame.type !== 'hello') return;
      connection.send({ type: 'question', id: 'probe', text: probe, final: true });
      if (moment === 'question') return connection.send({ type: 'state', value: 'examiner' });
      connection.send({ type: 'state', value: 'listening' });
      connection.send({ type: 'caption', text: answer, final: moment === 'thinking' });
      if (moment === 'thinking') connection.send({ type: 'state', value: 'thinking' });
    },
  }]);
  await page.goto(vivaRoutes.liveInterview(assignment.id));
  await checkSound(page);
  await expect(page.getByRole('heading', { name: assignment.title, level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Examiner' })).toContainText(probe);
  if (moment !== 'question') await expect(page.getByRole('region', { name: 'You', exact: true })).toContainText(answer);
}

export async function openScreen(page: Page, screen: Screen) {
  await page.clock.setFixedTime(openTime);
  if (screen === 'live-question') return openLive(page, 'question');
  if (screen === 'live-answer') return openLive(page, 'answer');
  if (screen === 'live-thinking') return openLive(page, 'thinking');
  const { role, path, heading } = screenRoutes[screen];
  await setupWorkspace(page, role, {
    interviews: () => studentTerm,
    ...(screen === 'preparing' && { initialPreparation: preparation('MAKE_AUDIO'), preparationPolls: [] }),
  });
  await page.goto(path);
  await expect(page.getByRole('heading', { name: heading, level: 1, exact: true })).toBeVisible();
  if (screen === 'create') {
    await page.getByLabel('Title', { exact: true }).fill(assignment.title);
    await page.getByLabel('Students can take it until').fill(assignment.interviewTo);
    await page.locator('input[type=file]').setInputFiles(assignmentPdf);
    await expect(page.getByText(topicGuide.pdfName, { exact: true })).toBeVisible();
  }
  if (screen === 'topics') await expect(page.getByText(opener, { exact: true })).toBeVisible();
  if (screen === 'report') await expect(page.getByText('Where this mark sits in the class')).toBeVisible();
  await expect(page.locator('main[aria-busy]')).toHaveCount(0);
}

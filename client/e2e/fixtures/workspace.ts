import { readFileSync } from 'node:fs';
import type { Page, Request } from '@playwright/test';
import type {
  ApiError, AssignmentSummary, CreateAssignmentBody, JoinInterviewResponse, GiveRetakesBody, RetakesResponse,
  InterviewRecording, PdfUploadResponse, PrepareStatus, SetScoreBody, StudentInterviews, StudentReport,
} from '../../src/lib/vivaTypes';
import { secondCourse, teacherCourse, teacherCourses, teacherHome } from './courseData';
import { assignment, classView, course, preparation, report, studentInterviews, topicGuide } from './vivaData';

export const assignmentPdf = {
  name: topicGuide.pdfName,
  mimeType: 'application/pdf',
  buffer: readFileSync(new URL(topicGuide.pdfName, import.meta.url)),
};

export const workspaceEnv = {
  VITE_SUPABASE_URL: 'https://viva-fixture.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'fixture-publishable-key',
  VITE_API_URL: '/api',
  VITE_INTERVIEW_WS_URL: '',
};

type Role = 'TEACHER' | 'STUDENT';
type MockResponse = { status?: number; json?: unknown; body?: Buffer; contentType?: string };
type MockHandler = (request: Request) => MockResponse;
type WorkspaceOptions = {
  createError?: Pick<ApiError, 'code' | 'message' | 'details'>;
  pdfError?: Pick<ApiError, 'code' | 'message'>;
  initialPreparation?: PrepareStatus;
  preparationPolls?: readonly PrepareStatus[];
  emptyClass?: boolean;
  noCourses?: boolean;
  markingFailed?: boolean;
  reviewReasons?: string[];
  interviews?: () => StudentInterviews;
  startsInterviewBeforeRetake?: string;
  recording?: InterviewRecording;
  /** Answers a request for one piece of sound. Null is a failed request. */
  pieceSound?: (pieceId: string) => Buffer | null;
  recordingDays?: number;
  /** The student lost the connection and never came back. */
  connectionLost?: boolean;
  /** While true, the server cannot be reached to rejoin. */
  joinFails?: () => boolean;
};

const projectRef = new URL(workspaceEnv.VITE_SUPABASE_URL).hostname.split('.')[0];
const storageKey = `sb-${projectRef}-auth-token`;
const userId = '11111111-1111-4111-8111-111111111111';
const expiresAt = Date.parse('2099-01-01T00:00:00Z') / 1000;

function token(role: Role) {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: userId, exp: expiresAt, role: 'authenticated', account_role: role,
  })}.signature`;
}

export function joinTicket(attempt: number): JoinInterviewResponse {
  return { attemptId: report.attempt.id, ticket: `fixture-ticket-${attempt}` };
}

export async function setupWorkspace(page: Page, role: Role, options: WorkspaceOptions = {}) {
  const email = role === 'TEACHER' ? 'teacher@example.test' : 'student@example.test';
  const accessToken = token(role);
  const session = {
    access_token: accessToken,
    token_type: 'bearer',
    expires_at: expiresAt,
    refresh_token: 'fixture-refresh-token',
    user: {
      id: userId, aud: 'authenticated', role: 'authenticated', email,
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z',
    },
  };
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: storageKey, value: session,
  });

  const requests: Request[] = [];
  const currentClass = structuredClone(classView);
  if (options.emptyClass) {
    Object.assign(currentClass, { students: [], total: 0, interviewed: 0 });
    Object.assign(currentClass.header, { total: 0, missed: 0, done: 0, participants: 0, taken: 0, notTaken: 0, belowFive: 0, toCheck: 0 });
  }
  const currentReport: StudentReport = structuredClone(report);
  if (options.reviewReasons) currentReport.reviewReasons = options.reviewReasons;
  if (options.connectionLost) {
    Object.assign(currentReport, { needsReview: true, reviewReasons: ['connection_lost'], scoreStatus: 'INCOMPLETE' } satisfies Partial<StudentReport>);
    Object.assign(currentReport.attempt, { connectionLost: true, disconnections: { count: 2, offlineSec: 260 } } satisfies Partial<StudentReport['attempt']>);
  }
  if (options.markingFailed) {
    currentReport.attempt.markingStatus = 'marking_failed';
    Object.assign(currentReport, {
      aiScore: null, scoreStatus: null, summary: null, topics: [], needsReview: false, reviewReasons: [],
    } satisfies Partial<StudentReport>);
  }

  let prepare = options.initialPreparation ?? preparation('DONE');
  const polls = [...options.preparationPolls ?? [preparation('DONE')]];
  function prepareResponse(): PrepareStatus {
    return {
      ...prepare,
      classroomId: course.id,
      studentCount: currentClass.total,
      steps: prepare.steps.map(item => item.key === 'BUILD_GUIDE' && item.state === 'done'
        ? { ...item, detail: `Found ${topicGuide.topics.length} topics` } : item),
    };
  }
  let joinCount = 0;
  const joinRequest = {
    id: 'request-1', status: 'PENDING', requestedAt: '2030-12-10T09:00:00.000Z',
    student: { id: 'late-student', email: 'late@example.test', fullName: 'Amina Tariq' },
  };

  const assignmentPath = `/api/viva-assignments/${assignment.id}`;
  const attemptPath = `/api/viva-attempts/${report.attempt.id}`;
  const mocks: Record<string, MockHandler> = {
    'GET /api/user/me': () => ({ json: { data: { accountRole: role, email, fullName: role === 'TEACHER' ? 'Dr. Sana Malik' : 'Hamza Raza', onboardingRequired: false, recordingDays: options.recordingDays ?? null, offlineLimits: { totalSec: 300, returns: 3 } } } }),
    'GET /api/classrooms': () => ({ json: { data: options.noCourses ? [] : [course, secondCourse].map(classroom => ({ role, classroom })) } }),
    [`GET /api/classrooms/${course.id}/join-requests`]: () => ({ json: { data: options.emptyClass && joinRequest.status === 'PENDING' ? [joinRequest] : [] } }),
    [`POST /api/classrooms/${course.id}/join-code/rotate`]: () => ({ json: { data: { invitePath: '/join/fixture-code' } } }),
    [`POST /api/classrooms/join-requests/${joinRequest.id}/approve`]: () => {
      joinRequest.status = 'APPROVED';
      return { json: { data: joinRequest } };
    },
    'GET /api/teacher/home': () => ({ json: teacherHome(currentClass, currentReport.needsReview) }),
    'GET /api/teacher/courses': () => ({ json: options.noCourses ? { courses: [], interviewsPerDay: [] }
      : teacherCourses(currentClass, currentReport.needsReview, options.emptyClass && joinRequest.status === 'PENDING' ? 1 : 0) }),
    [`GET /api/teacher/courses/${course.id}`]: () => {
      const json = teacherCourse(currentClass);
      if (options.emptyClass) {
        if (joinRequest.status === 'PENDING') json.course.joinRequests = 1;
        else json.students = [{ userId: 'late-student', membershipId: 'late-member', name: 'Amina Tariq', email: 'late@example.test', joinedAt: joinRequest.requestedAt, marks: [] }];
      }
      return { json };
    },
    [`DELETE /api/classrooms/${course.id}/members/member-p4`]: () => {
      currentClass.students = currentClass.students.filter(({ participantId }) => participantId !== 'p4');
      currentClass.total -= 1;
      return { status: 204 };
    },
    [`POST /api/classrooms/${course.id}/viva-assignments`]: request => {
      if (options.createError) return {
        status: options.createError.code === 'ASSIGNMENT_CHANGED' ? 409 : 422,
        json: { code: options.createError.code, error: options.createError.message, details: options.createError.details },
      };
      const { title, deadline }: CreateAssignmentBody = request.postDataJSON();
      const json: AssignmentSummary = {
        id: assignment.id, classroomId: course.id, title,
        interviewFrom: new Date().toISOString().slice(0, 10),
        interviewTo: new Date(deadline).toISOString().slice(0, 10),
        topicCount: 0, prepareStatus: null, total: course._count.memberships,
        done: 0, missed: 0, median: null, state: 'preparing',
      };
      return { status: 201, json };
    },
    [`POST ${assignmentPath}/pdf`]: () => options.pdfError
      ? { status: 422, json: { code: options.pdfError.code, error: options.pdfError.message } }
      : { status: 201, json: { pages: 5, ok: true } satisfies PdfUploadResponse },
    [`POST ${assignmentPath}/prepare`]: () => {
      prepare = preparation(prepare.status === 'FAILED' && prepare.step && prepare.step !== 'DONE' ? prepare.step : 'READ_PDF');
      return { status: 202, json: prepareResponse() };
    },
    [`GET ${assignmentPath}/prepare`]: () => {
      if (prepare.status === 'PREPARING') prepare = polls.shift() ?? prepare;
      return { json: prepareResponse() };
    },
    [`GET ${assignmentPath}/class`]: () => ({ json: currentClass }),
    [`GET ${assignmentPath}/topics`]: () => ({ json: topicGuide }),
    [`GET ${attemptPath}/report`]: () => ({ json: currentReport }),
    [`GET ${attemptPath}/recording`]: () => ({ json: options.recording ?? { pieces: [], deletedOn: null } satisfies InterviewRecording }),
    ...Object.fromEntries((options.recording?.pieces ?? []).map(({ id }) => [`GET ${attemptPath}/recording/${id}`, () => {
      const body = options.pieceSound?.(id);
      return body ? { body, contentType: 'audio/wav' } : { status: 500, json: { error: 'Unable to complete this request' } };
    }])),
    [`POST ${attemptPath}/score`]: request => {
      const { score, reason }: SetScoreBody = request.postDataJSON();
      currentReport.teacherScore = score;
      currentReport.teacherReason = reason;
      return { status: 204 };
    },
    [`POST ${attemptPath}/review/resolve`]: () => {
      currentReport.needsReview = false;
      return { status: 204 };
    },
    [`POST ${attemptPath}/mark/retry`]: () => {
      currentReport.attempt.markingStatus = 'marking';
      return { status: 204 };
    },
    'GET /api/student/viva': () => ({ json: options.interviews?.() ?? studentInterviews }),
    [`POST /api/student/viva/${assignment.id}/join`]: () => options.joinFails?.()
      ? { status: 503, json: { code: 'UNAVAILABLE', error: 'The server cannot be reached.' } } : { json: joinTicket(++joinCount) },
    [`POST ${assignmentPath}/retakes`]: request => {
      const { participantIds, closesAt }: GiveRetakesBody = request.postDataJSON();
      const json: RetakesResponse = { granted: [], skipped: [] };
      for (const participantId of new Set(participantIds)) {
        const student = currentClass.students.find(row => row.participantId === participantId);
        if (student?.status === 'missed_deadline' && participantId === options.startsInterviewBeforeRetake) {
          // The roster still showed a missed deadline when the teacher selected this student.
          student.status = 'in_interview';
          currentClass.header.missed -= 1;
          currentClass.header.notTaken -= 1;
          currentClass.header.inInterview += 1;
        }
        if (!student || student.status === 'in_interview') {
          json.skipped.push({ participantId, reason: student ? 'in_interview' : 'not_in_assignment' });
          continue;
        }
        if (student.status === 'missed_deadline') currentClass.header.missed -= 1;
        student.status = 'retake_open';
        student.retakeClosesAt = closesAt;
        json.granted.push({ participantId, closesAt });
      }
      return { json };
    },
  };

  await page.route(url => url.pathname.startsWith('/api/'), async route => {
    const request = route.request();
    const key = requestKey(request);
    const respond = mocks[key];
    if (!respond || request.headers().authorization !== `Bearer ${accessToken}`) {
      await route.abort();
      throw new Error(`Unexpected or unauthenticated API request: ${key}`);
    }
    requests.push(request);
    await route.fulfill(respond(request));
  });

  await page.route(url => url.hostname !== '127.0.0.1' && /^https?:$/.test(url.protocol), async route => {
    await route.abort();
    throw new Error(`Unexpected remote request: ${new URL(route.request().url()).hostname}`);
  });
  return { requests };
}

export function requestKey(request: Request) {
  return `${request.method()} ${new URL(request.url()).pathname}`;
}

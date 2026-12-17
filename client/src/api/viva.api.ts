import { apiGet, apiGetFile, apiPost, apiUpload } from "./platform.api";
import { buildCreateAssignmentBody, toApiError } from "../lib/vivaTypes";
import type {
  AssignmentSummary,
  ClassView,
  CreateAssignmentBody,
  JoinInterviewResponse,
  GiveRetakesBody,
  InterviewRecording,
  RetakesResponse,
  PdfUploadResponse,
  PrepareStatus,
  SetScoreBody,
  StudentInterviews,
  StudentReport,
  TeacherHome,
  TopicGuideView,
} from "../lib/vivaTypes";

export { buildCreateAssignmentBody, toApiError };

export async function request<T>(send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (error) {
    throw toApiError(error);
  }
}

export function createAssignment(classroomId: string, body: CreateAssignmentBody): Promise<AssignmentSummary> {
  return request(() => apiPost<AssignmentSummary>(
    `/classrooms/${encodeURIComponent(classroomId)}/viva-assignments`,
    buildCreateAssignmentBody(body),
  ));
}

export function uploadPdf(
  assignmentId: string,
  file: File,
  options?: Parameters<typeof apiUpload>[2],
): Promise<PdfUploadResponse> {
  return request(() => {
    const body = new FormData();
    body.append("assignmentPdf", file);
    return apiUpload<PdfUploadResponse>(`/viva-assignments/${encodeURIComponent(assignmentId)}/pdf`, body, options);
  });
}

export function startPrepare(assignmentId: string): Promise<PrepareStatus> {
  return request(() => apiPost<PrepareStatus>(`/viva-assignments/${encodeURIComponent(assignmentId)}/prepare`));
}

export function getPrepareStatus(assignmentId: string): Promise<PrepareStatus> {
  return request(() => apiGet<PrepareStatus>(`/viva-assignments/${encodeURIComponent(assignmentId)}/prepare`));
}

export function getTeacherHome(classroomId: string): Promise<TeacherHome> {
  return request(() => apiGet<TeacherHome>(`/teacher/home?classroomId=${encodeURIComponent(classroomId)}`));
}

export function getClassView(assignmentId: string): Promise<ClassView> {
  return request(() => apiGet<ClassView>(`/viva-assignments/${encodeURIComponent(assignmentId)}/class`));
}

export function getTopics(assignmentId: string): Promise<TopicGuideView> {
  return request(() => apiGet<TopicGuideView>(`/viva-assignments/${encodeURIComponent(assignmentId)}/topics`));
}

export function getReport(attemptId: string): Promise<StudentReport> {
  return request(() => apiGet<StudentReport>(`/viva-attempts/${encodeURIComponent(attemptId)}/report`));
}

export function getRecording(attemptId: string): Promise<InterviewRecording> {
  return request(() => apiGet<InterviewRecording>(`/viva-attempts/${encodeURIComponent(attemptId)}/recording`));
}

export function getRecordingPiece(attemptId: string, pieceId: string): Promise<Blob> {
  return request(() => apiGetFile(`/viva-attempts/${encodeURIComponent(attemptId)}/recording/${encodeURIComponent(pieceId)}`));
}

export async function setScore(attemptId: string, body: SetScoreBody): Promise<void> {
  await request(() => apiPost<unknown>(`/viva-attempts/${encodeURIComponent(attemptId)}/score`, body));
}

export async function resolveReview(attemptId: string): Promise<void> {
  await request(() => apiPost<unknown>(`/viva-attempts/${encodeURIComponent(attemptId)}/review/resolve`));
}

export function giveRetakes(assignmentId: string, body: GiveRetakesBody): Promise<RetakesResponse> {
  return request(() => apiPost<RetakesResponse>(`/viva-assignments/${encodeURIComponent(assignmentId)}/retakes`, body));
}

export async function retryMarking(attemptId: string): Promise<void> {
  await request(() => apiPost<unknown>(`/viva-attempts/${encodeURIComponent(attemptId)}/mark/retry`));
}

export function getStudentInterviews(): Promise<StudentInterviews> {
  return request(() => apiGet<StudentInterviews>("/student/viva"));
}

export function joinInterview(assignmentId: string): Promise<JoinInterviewResponse> {
  return request(() => apiPost<JoinInterviewResponse>(`/student/viva/${encodeURIComponent(assignmentId)}/join`));
}

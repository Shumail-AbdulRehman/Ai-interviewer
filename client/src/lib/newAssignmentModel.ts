import { classroomDateToIso } from "./classroomTime.ts";
import { fullDateTime } from "./dates.ts";
import { plural } from "./shellModel.ts";
import type { ApiError, CreateAssignmentBody, PrepareStatus } from "./vivaTypes.ts";

export type AssignmentErrors = Partial<Record<keyof CreateAssignmentBody | "pdf", string>>;

export function validateAssignment(form: CreateAssignmentBody, hasPdf: boolean, now = Date.now()): AssignmentErrors {
  const errors: AssignmentErrors = {};
  const titleLength = form.title.trim().length;
  if (titleLength < 3 || titleLength > 120) errors.title = "Enter a title between 3 and 120 characters.";
  if (!hasPdf) errors.pdf = "Choose an assignment PDF.";
  const deadline = Date.parse(form.deadline);
  if (!Number.isFinite(deadline)) errors.deadline = "Choose a deadline date and time.";
  else if (deadline <= now) errors.deadline = "Choose a deadline in the future.";
  return errors;
}

const prepareLabels = {
  READ_PDF: "Read the PDF",
  BUILD_GUIDE: "Find topics in the PDF",
  MAKE_AUDIO: "Prepare the opening questions",
  SCHEDULE: "Schedule students",
  PUBLISH: "Publish the assignment",
} satisfies Record<PrepareStatus["steps"][number]["key"], string>;

const prepareKeys = Object.keys(prepareLabels) as (keyof typeof prepareLabels)[];

export function prepareSteps({ status, step, steps }: PrepareStatus): PrepareStatus["steps"] {
  const current = status === "READY" || step === "DONE" ? prepareKeys.length : step ? prepareKeys.indexOf(step) : -1;
  return prepareKeys.map((key, index) => ({
    key,
    state: index < current ? "done" : index === current ? "active" : "todo",
    detail: steps.find(item => item.key === key)?.detail || prepareLabels[key],
  }));
}

export function preparePollInterval(status: PrepareStatus | undefined) {
  return status?.status === "PREPARING" ? 2_000 : false;
}

export function preparationRetryNotice(status: PrepareStatus) {
  if (status.status !== "PREPARING" || !status.error) return;
  const aiStep = status.step === "BUILD_GUIDE" || status.step === "MAKE_AUDIO";
  const interrupted = status.error.code === "PREPARE_INTERRUPTED";
  return {
    title: aiStep && !interrupted
      ? "Having trouble with the AI service. Retrying automatically."
      : "Preparation was interrupted. Retrying automatically.",
    reason: status.error.reason,
  };
}

/** The moment a course's deadline falls on, or nothing while it is incomplete or does not exist. */
export function deadlineIso(date: string, time: string, timeZone: string) {
  try {
    return classroomDateToIso(`${date}T${time}`, timeZone);
  } catch {
    return undefined;
  }
}

export function deadlinePreview(date: string, time: string, timeZone: string) {
  const deadline = deadlineIso(date, time, timeZone);
  return deadline ? `Take it any time before ${fullDateTime(deadline, timeZone)}` : "Choose a deadline";
}

export function fileSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.ceil(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function pdfErrorText({ code, message }: Pick<ApiError, "code" | "message">) {
  return code === "PDF_NO_TEXT"
    ? "It looks like a scan with no readable text. Upload a version exported from Word or Google Docs."
    : message;
}

/** The steps a teacher cares about. Giving students access and opening it are one step to them. */
export function prepareRows(status: PrepareStatus, pdfPages?: number) {
  const [read, guide, audio, schedule, publish] = prepareSteps(status);
  const opening = schedule.state === "active" ? schedule : publish;
  const students = status.studentCount === undefined ? "your students" : plural(status.studentCount, "student");
  const rows = [
    { ...read, detail: read.state === "done" && pdfPages ? `Read the PDF, ${plural(pdfPages, "page")}` : "Read the PDF" },
    { ...guide, detail: guide.state === "done" && guide.detail?.startsWith("Found ") ? guide.detail : "Find the topics" },
    { ...audio, detail: "Write the questions and record the examiner’s voice" },
    { ...opening, detail: `Open it to ${students}` },
  ];
  const retrying = Boolean(preparationRetryNotice(status));
  return rows.map(({ key, state, detail }) => ({
    key,
    detail,
    state: state === "active" && status.status === "FAILED" ? "failed" as const : state,
    label: state === "done" ? "Done" : state === "todo" ? "Waiting" : status.status === "FAILED" ? "Stopped" : retrying ? "Trying again" : "In progress",
  }));
}

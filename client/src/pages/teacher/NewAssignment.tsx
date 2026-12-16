import { useRef, useState, type ChangeEvent, type SubmitEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { LuChevronRight, LuUpload } from "react-icons/lu";
import { useTeacherCourses } from "@/api/account";
import { buildCreateAssignmentBody, createAssignment, startPrepare, uploadPdf } from "@/api/viva.api";
import { Button, EmptyBlock, Notice, Page, PageError, PageSkeleton, PageTop, Spinner, Tile } from "@/components/viva/ui";
import type { TeacherCourses } from "@/lib/courseTypes";
import { deadlineIso, deadlinePreview, fileSize, pdfErrorText, validateAssignment, type AssignmentErrors } from "@/lib/newAssignmentModel";
import { plural } from "@/lib/shellModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";
import type { ApiError, CreateAssignmentBody } from "@/lib/vivaTypes";

type Course = TeacherCourses["courses"][number];
type UploadedPdf = { file: File; pages: number };
type Draft = { id: string; signature: string; pdf?: UploadedPdf };
type AssignmentFields = { title: string; date: string; time: string };

// oxlint-disable-next-line react/only-export-components -- The page owns the split-input adapter used by its unit tests.
export function assignmentSubmission({ title, date, time }: AssignmentFields, pdf: File | null, timeZone: string, now = Date.now()) {
  const form = { title, deadline: deadlineIso(date, time, timeZone) ?? "" };
  const errors = validateAssignment(form, pdf !== null, now);
  if (!pdf || Object.keys(errors).length) return { errors };
  return { body: buildCreateAssignmentBody(form), pdf };
}

function AssignmentForm({ course }: { course: Course }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<AssignmentFields>({ title: "", date: "", time: "23:59" });
  const [file, setFile] = useState<File | null>(null);
  const [uploaded, setUploaded] = useState<UploadedPdf>();
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [errors, setErrors] = useState<AssignmentErrors>({});
  const [submitError, setSubmitError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const draft = useRef<Draft>(null);
  const pages = uploaded?.file === file ? uploaded?.pages : undefined;
  const search = courseSearch(course.id);

  const submission = useMutation({
    mutationKey: vivaKeys.createAssignment(course.id),
    mutationFn: async ({ body, pdf }: { body: CreateAssignmentBody; pdf: File }) => {
      const signature = JSON.stringify(body);
      if (draft.current?.signature !== signature) {
        const { id } = await createAssignment(course.id, body);
        draft.current = { id, signature };
      }
      const current = draft.current;
      if (current.pdf?.file !== pdf) {
        setUploadPercent(0);
        const result = await uploadPdf(current.id, pdf, { onProgress: setUploadPercent });
        current.pdf = { file: pdf, pages: result.pages };
        setUploaded(current.pdf);
        setUploadPercent(null);
      }
      const status = await startPrepare(current.id);
      return { id: current.id, status, pages: current.pdf.pages };
    },
    onError: (error: ApiError, { body }) => {
      if (["PDF_NO_TEXT", "PDF_TEXT_UNREADABLE"].includes(error.code)) return;
      if (["PDF_REQUIRED", "UPLOAD_INVALID"].includes(error.code)) setErrors({ pdf: error.message });
      else if (error.code === "ASSIGNMENT_CHANGED" && draft.current?.signature !== JSON.stringify(body)) {
        setErrors({ deadline: error.message });
      } else setSubmitError(error.message || "Try preparing the assignment again.");
    },
    onSettled: () => setUploadPercent(null),
  });

  function update(key: keyof AssignmentFields, value: string) {
    setForm(previous => ({ ...previous, [key]: value }));
    const errorKey = key === "title" ? "title" : "deadline";
    setErrors(previous => ({ ...previous, [errorKey]: undefined }));
    setSubmitError(undefined);
  }

  function choosePdf(files: FileList | null) {
    if (!files?.length || submission.isPending) return;
    submission.reset();
    setSubmitError(undefined);
    const picked = files[0];
    if (files.length > 1 || (picked.type !== "application/pdf" && !/\.pdf$/i.test(picked.name))) {
      setFile(null);
      setErrors(previous => ({ ...previous, pdf: "Choose one PDF file." }));
      return;
    }
    setFile(picked);
    setErrors(previous => ({ ...previous, pdf: undefined }));
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submission.isPending) return;
    const result = assignmentSubmission(form, file, course.timezone);
    setSubmitError(undefined);
    if (result.errors) {
      setErrors(result.errors);
      return;
    }
    const { body, pdf } = result;
    setErrors({});
    submission.mutate({ body, pdf }, {
      onSuccess: ({ id, status, pages }) => {
        queryClient.setQueryData(vivaKeys.prepare(id), status);
        void queryClient.invalidateQueries({ queryKey: vivaKeys.courses() });
        void navigate(vivaRoutes.preparing(id, search), {
          state: { title: body.title, pages, pdfName: pdf.name },
        });
      },
    });
  }

  function input(field: keyof AssignmentFields) {
    const errorKey = field === "title" ? "title" : "deadline";
    return {
      id: field,
      value: form[field],
      required: true,
      "aria-invalid": Boolean(errors[errorKey]),
      "aria-describedby": errors[errorKey] ? `${errorKey}-error` : undefined,
      onChange: (event: ChangeEvent<HTMLInputElement>) => update(field, event.currentTarget.value),
    };
  }

  const error = submission.error;
  const unreadable = file && (error?.code === "PDF_NO_TEXT" || error?.code === "PDF_TEXT_UNREADABLE");
  const pdfDescription = errors.pdf ? "assignment-pdf-hint assignment-pdf-error" : "assignment-pdf-hint";
  const deadlineDescription = errors.deadline ? "deadline-error" : "deadline-hint";
  const openPicker = () => fileInput.current?.click();

  return (
    <div className="make">
      <form noValidate onSubmit={submit}>
        <fieldset disabled={submission.isPending} className="min-w-0 border-0 p-0">
          <legend className="sr">Assignment details</legend>
          <div className="field">
            <span className="lab" id="assignment-pdf-label">Assignment PDF</span>
            <input ref={fileInput} type="file" accept="application/pdf,.pdf" aria-label="Assignment PDF" hidden onChange={event => {
              choosePdf(event.currentTarget.files);
              event.currentTarget.value = "";
            }} />
            <div onDragOver={event => event.preventDefault()} onDrop={event => {
              event.preventDefault();
              choosePdf(event.dataTransfer.files);
            }}>
              {file ? (
                <div className="drop on">
                  <span className="pdf" aria-hidden="true">PDF</span>
                  <div className="min-w-0 flex-1 wrap-anywhere"><b><bdi>{file.name}</bdi></b><div className="faint sm">{pages === undefined ? fileSize(file.size) : plural(pages, "page")}</div></div>
                  <Button size="sm" aria-describedby={pdfDescription} onClick={openPicker}>Replace</Button>
                </div>
              ) : (
                <button type="button" className="drop w-full cursor-pointer hover:border-blue hover:text-blue" aria-labelledby="assignment-pdf-label assignment-pdf-choose"
                  aria-describedby={pdfDescription} onClick={openPicker}>
                  <LuUpload aria-hidden="true" className="i mx-auto mb-2" />
                  <span id="assignment-pdf-choose">Choose a PDF or drop it here</span>
                </button>
              )}
            </div>
            <p id="assignment-pdf-hint" className="hint">Students are only asked about what is in this file.</p>
            {errors.pdf && <p id="assignment-pdf-error" role="alert" className="err">{errors.pdf}</p>}
            {unreadable && <Notice tone="red" className="mt-3!" title={<>We could not read <bdi>{file.name}</bdi></>}>{pdfErrorText(error)}</Notice>}
            {uploadPercent !== null && (
              <div className="mt-3 flex items-center gap-3">
                <progress aria-label="PDF upload progress" className="h-2 w-32 accent-blue" value={uploadPercent} max={100} />
                <span className="sm mut">{uploadPercent === 100 ? "Checking the PDF…" : `Uploading, ${uploadPercent}%`}</span>
              </div>
            )}
          </div>
          <div className="field">
            <label htmlFor="title">Title</label>
            <input {...input("title")} className="in" maxLength={120} />
            {errors.title && <p id="title-error" role="alert" className="err">{errors.title}</p>}
          </div>
          <div className="field">
            <label htmlFor="date">Students can take it until</label>
            <div className="flex gap-[10px]">
              <input {...input("date")} className="in" type="date" aria-describedby={deadlineDescription} />
              <input {...input("time")} className="in max-w-[150px]" type="time" aria-label="Deadline time" aria-describedby={deadlineDescription} />
            </div>
            {errors.deadline ? <p id="deadline-error" role="alert" className="err">{errors.deadline}</p>
              : <p id="deadline-hint" className="hint">It opens as soon as the topics are ready, usually in a few minutes.</p>}
          </div>
          {submitError && <Notice tone="red" title="The assignment was not created" className="mb-5">{submitError}</Notice>}
          <div className="acts mt-8">
            <Button type="submit" variant="primary" size="lg">{submission.isPending && <Spinner />}{submission.isPending ? "Creating…" : "Create assignment"}</Button>
            {!submission.isPending && <Button variant="quiet" size="lg" to={vivaRoutes.courseAssignments(course.id)}>Cancel</Button>}
          </div>
        </fieldset>
      </form>
      <aside className="prev" aria-label="Student preview">
        <h2 className="k">{course.students ? `What your ${plural(course.students, "student")} will see` : "What your students will see"}</h2>
        <div className="next"><div className="next-a">
          <p className="course">{course.name}</p>
          <p className="mt-2 text-[25px] leading-[1.15] font-semibold tracking-tight wrap-anywhere">{form.title.trim() || "Untitled assignment"}</p>
          <p className="due text-[15px]!">{deadlinePreview(form.date, form.time, course.timezone)}</p>
        </div></div>
        <p className="faint sm mt-[14px]">You get a mark out of 10 for each student, with every wrong answer quoted.</p>
        {course.students === 0 && <p className="sm mt-3">This course has no students yet. <Link className="link" to={vivaRoutes.courseStudents(course.id)}>Invite students</Link></p>}
      </aside>
    </div>
  );
}

export default function NewAssignment() {
  const [params, setParams] = useSearchParams();
  const query = useTeacherCourses();
  if (query.isPending) return <PageSkeleton />;
  if (!query.data) return <PageError title="New assignment" message={query.error.message} retrying={query.isFetching} onRetry={() => void query.refetch()} />;

  const { courses } = query.data;
  const chosen = courses.find(({ id }) => id === params.get("classroomId"));
  const course = chosen ?? (courses.length === 1 ? courses[0] : undefined);
  return (
    <Page>
      <PageTop back={chosen ? { label: "Assignments", to: vivaRoutes.courseAssignments(chosen.id) } : { label: "All courses", to: vivaRoutes.teacher() }} />
      <h1 tabIndex={-1}>New assignment</h1>
      {course ? (
        <><p className="lead">For {course.name}</p><AssignmentForm key={course.id} course={course} /></>
      ) : courses.length === 0 ? (
        <div className="mt-7"><EmptyBlock title="Create a course first" action={<Button variant="primary" to="/classrooms/new">New course</Button>}>An assignment belongs to a course.</EmptyBlock></div>
      ) : (
        <>
          <p className="lead">Which course is it for?</p>
          <ul className="crs-l pan mt-7 block! max-w-[640px] overflow-hidden p-0!">
            {courses.map(({ id, name, courseCode, students }) => (
              <li key={id}>
                <button type="button" className="flex w-full cursor-pointer items-center gap-4 border-0 bg-transparent px-5 py-4 text-left hover:bg-mark-mid"
                  onClick={() => setParams({ classroomId: id })}>
                  <Tile name={name} />
                  <span className="min-w-0 flex-1"><b className="block wrap-anywhere">{name}</b><small className="faint">{[courseCode, plural(students, "student")].filter(Boolean).join(" · ")}</small></span>
                  <LuChevronRight aria-hidden="true" className="i text-ink-3" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}

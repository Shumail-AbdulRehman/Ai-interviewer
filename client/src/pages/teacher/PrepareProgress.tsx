import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { LuCheck, LuX } from "react-icons/lu";
import { getPrepareStatus, startPrepare, uploadPdf } from "@/api/viva.api";
import { Button, Notice, Page, PageError, PageSkeleton, PageTop, Spinner } from "@/components/viva/ui";
import { pdfErrorText, preparationRetryNotice, preparePollInterval, prepareRows } from "@/lib/newAssignmentModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";
import type { ApiError, PrepareStatus } from "@/lib/vivaTypes";

type Created = { pdfName?: string; pages?: number };

export function PrepareChecklist({ status, pdfPages }: { status: PrepareStatus; pdfPages?: number }) {
  return (
    <ol aria-label="Preparation steps" className="chk mt-7">
      {prepareRows(status, pdfPages).map(({ key, state, label, detail }) => (
        <li key={key} aria-current={state === "active" ? "step" : undefined} className={`prep ${state === "todo" ? "later" : state}`}>
          {state === "active" ? <Spinner /> : state === "failed" ? <span className="tick bad"><LuX aria-hidden="true" className="i" /></span>
            : <span className="tick"><LuCheck aria-hidden="true" className="i" /></span>}
          <h2 className="text-[15px]">{detail}</h2>
          <span className={`sm ${state === "failed" ? "text-red" : "faint"}`}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

function Preparation({ id, knownCourseId, created }: { id: string; knownCourseId: string | null; created: Created }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [replacement, setReplacement] = useState<{ name: string; pages: number }>();
  const queryClient = useQueryClient();
  const queryKey = vivaKeys.prepare(id);
  const preparation = useQuery({
    queryKey,
    queryFn: () => getPrepareStatus(id),
    staleTime: 0,
    refetchInterval: query => preparePollInterval(query.state.data),
  });
  const retry = useMutation({
    mutationKey: vivaKeys.startPrepare(id),
    mutationFn: async (pdf?: File) => {
      if (pdf) {
        const { pages } = await uploadPdf(id, pdf);
        setReplacement({ name: pdf.name, pages });
      }
      return startPrepare(id);
    },
    onSuccess: async status => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, status);
      void queryClient.invalidateQueries({ queryKey: vivaKeys.courses() });
    },
    onError: (_error: ApiError) => { void preparation.refetch(); },
  });

  const status = preparation.data;
  const courseId = status?.classroomId ?? knownCourseId;
  const back = { label: "Assignments", to: courseId ? vivaRoutes.courseAssignments(courseId) : vivaRoutes.teacher() };
  if (preparation.isPending) return <PageSkeleton />;
  if (!status) return <PageError title="Getting it ready" back={back} message={preparation.error?.message} retrying={preparation.isFetching} onRetry={() => void preparation.refetch()} />;

  const search = courseId ? courseSearch(courseId) : "";
  const ready = status.status === "READY";
  const failed = status.status === "FAILED";
  const automaticRetry = preparationRetryNotice(status);
  const unreadable = failed && ["PDF_NO_TEXT", "PDF_TEXT_UNREADABLE"].includes(status.error?.code ?? "");
  const fileName = replacement?.name ?? created.pdfName;
  return (
    <Page>
      <PageTop back={back} />
      <div className="max-w-[640px]">
        <h1 tabIndex={-1}>{ready ? "It’s open" : failed ? "It is not ready yet" : "Getting it ready"}</h1>
        <p className="lead" role="status">
          {ready ? "Your students can start their interviews now."
            : failed ? "Students can’t see it until this is fixed."
              : status.status === "PREPARING" ? "It takes a few minutes. You can leave this page." : "Nothing has started yet."}
        </p>
        {unreadable ? (
          <Notice tone="red" title={fileName ? <>We could not read <bdi>{fileName}</bdi></> : "We could not read the PDF"}
            actions={<Button size="sm" disabled={retry.isPending} onClick={() => fileInput.current?.click()}>{retry.isPending ? "Uploading…" : "Upload another"}</Button>}>
            {status.error && pdfErrorText(status.error)}
            <input ref={fileInput} type="file" accept="application/pdf,.pdf" aria-label="Replacement PDF" hidden onChange={event => {
              const pdf = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (pdf && !retry.isPending) retry.mutate(pdf);
            }} />
          </Notice>
        ) : failed || status.status === null ? (
          <Notice tone={failed ? "red" : "neutral"} title={failed ? status.error?.message || "Something went wrong" : "Start preparing it"}
            actions={<Button size="sm" disabled={retry.isPending} onClick={() => retry.mutate(undefined)}>{retry.isPending ? "Starting…" : failed ? "Try again" : "Start"}</Button>}>
            {status.error?.reason}
          </Notice>
        ) : automaticRetry && <Notice tone="amber" title={automaticRetry.title}>{automaticRetry.reason}</Notice>}
        {retry.isError && !ready && <Notice tone="red" title={unreadable ? "The PDF was not replaced" : "It did not start"}>{retry.error.message}</Notice>}
        <PrepareChecklist status={status} pdfPages={replacement?.pages ?? created.pages} />
        {ready && (
          <div className="acts mt-7">
            <Button variant="primary" size="lg" to={vivaRoutes.assignment(id, search)}>Open assignment</Button>
            <Button size="lg" to={vivaRoutes.topics(id, search)}>See the topics</Button>
          </div>
        )}
        {status.studentCount === 0 && courseId && (
          <p className="mut mt-6">This course has no students yet. <Link className="link" to={vivaRoutes.courseStudents(courseId)}>Invite students</Link></p>
        )}
      </div>
    </Page>
  );
}

export default function PrepareProgress() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const created: Created = {
    pdfName: typeof state?.pdfName === "string" ? state.pdfName : undefined,
    pages: typeof state?.pages === "number" && state.pages > 0 ? state.pages : undefined,
  };
  return <Preparation key={id} id={id} knownCourseId={params.get("classroomId")} created={created} />;
}

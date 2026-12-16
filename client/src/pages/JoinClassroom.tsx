import { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { apiGet, apiPost, messageFor } from "@/api/platform.api";
import { Bone, Button, Notice, Page, PageTop, Tile } from "@/components/viva/ui";

type Preview = { data: { classroom: { name: string; courseCode?: string | null; description?: string | null }; state: "ALREADY_MEMBER" | "PENDING" | "CAN_REQUEST" } };
type RequestResult = { data: { status: "PENDING" | "ALREADY_MEMBER" } };

export default function JoinClassroom() {
  const { classCode = "" } = useParams();
  const queryClient = useQueryClient();
  const accountRole = queryClient.getQueryData<{ data: { accountRole: "TEACHER" | "STUDENT" } }>(["me"])?.data.accountRole;
  const [note, setNote] = useState("");
  const previewKey = ["classroom-join-preview", classCode];
  const invitation = useQuery({
    queryKey: previewKey,
    queryFn: async () => (await apiGet<Preview>(`/classrooms/join-preview/${encodeURIComponent(classCode)}`)).data,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const request = useMutation({
    mutationFn: ({ code, note }: { code: string; note: string }) =>
      apiPost<RequestResult>("/classrooms/join-requests", { code, note: note.trim() || undefined }),
    onSuccess: ({ data }, { code }) => {
      queryClient.setQueryData<Preview["data"]>(["classroom-join-preview", code],
        current => current && { ...current, state: data.status });
    },
  });
  const preview = invitation.data;
  const invalid = axios.isAxiosError(invitation.error) && invitation.error.response?.data?.code === "INVALID_JOIN_LINK";
  const toHome = <Button className="mt-[18px]" to="/">Back to home</Button>;

  return (
    <Page busy={invitation.isPending}>
      <PageTop back={{ label: "Home", to: "/" }} />
      <div className="max-w-[560px]">
        {invitation.isPending ? <><h1 tabIndex={-1}>Join a course</h1><p role="status" className="sr">Looking for the course</p>
          <div className="pan mt-7 grid gap-3" aria-hidden="true"><Bone className="h-5 w-1/2" /><Bone className="h-4 w-24" /><Bone className="mt-3 h-4 w-full" /><Bone className="h-4 w-3/4" /></div></> : !preview ? (
          <>
            <h1 tabIndex={-1}>Join a course</h1>
            <Notice tone="red" title={invalid ? "This invite link does not work any more" : "The course could not be loaded"}
              actions={!invalid && <Button size="sm" onClick={() => void invitation.refetch()}>Try again</Button>}>
              {invalid ? "Ask your teacher for a new one." : "Check your connection and try again."}
            </Notice>
            {toHome}
          </>
        ) : (
          <>
            <div className="hd">
              <Tile name={preview.classroom.name} large active />
              <div><h1 tabIndex={-1}>{preview.classroom.name}</h1>{preview.classroom.courseCode && <p className="meta">{preview.classroom.courseCode}</p>}</div>
            </div>
            {preview.classroom.description && <p className="lead mt-5 whitespace-pre-wrap" dir="auto">{preview.classroom.description}</p>}
            {preview.state === "ALREADY_MEMBER" ? <><Notice tone="blue" title="You’re already in this course." />{toHome}</>
              : preview.state === "PENDING" ? (
                <><Notice tone="blue" title="Request sent.">Interviews for this course show up once your teacher approves it.</Notice>{toHome}</>
              ) : accountRole === "TEACHER" ? (
                <><Notice tone="amber" title="You’re signed in as a teacher.">Only student accounts can join a course.</Notice>{toHome}</>
              ) : (
                <form className="mt-[26px]" onSubmit={event => {
                  event.preventDefault();
                  if (!request.isPending) request.mutate({ code: classCode, note });
                }}>
                  <p className="mut mb-5">Your teacher approves each request.</p>
                  <div className="field">
                    <label htmlFor="join-note">Note to your teacher <span className="font-normal text-ink-3">(optional)</span></label>
                    <textarea className="in" id="join-note" maxLength={300} value={note} aria-describedby="join-note-hint"
                      placeholder="For example, your roll number" onChange={event => setNote(event.target.value)} />
                    <p id="join-note-hint" className="hint">Up to 300 characters</p>
                  </div>
                  {request.isError && request.variables?.code === classCode && (
                    <Notice tone="red" title="Your request was not sent" className="mb-5">{messageFor(request.error)}</Notice>
                  )}
                  <Button type="submit" variant="primary" size="lg" disabled={request.isPending}>{request.isPending ? "Sending…" : "Ask to join"}</Button>
                </form>
              )}
          </>
        )}
      </div>
    </Page>
  );
}

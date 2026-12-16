import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { LuCopy, LuLink } from "react-icons/lu";
import { apiPost, messageFor } from "@/api/platform.api";
import { Button, ConfirmDialog, Notice } from "./ui";

/** A button and, once there is a link, the panel that shows it. The page decides where each goes. */
export function useInviteLink(classroomId: string) {
  const fieldId = useId();
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState("");
  const rotate = useMutation({
    mutationFn: async () => {
      const { data } = await apiPost<{ data: { invitePath: string } }>(`/classrooms/${encodeURIComponent(classroomId)}/join-code/rotate`);
      return new URL(data.invitePath, window.location.origin).href;
    },
    onSuccess: link => copy(link),
    onSettled: () => setConfirm(false),
  });

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("Copied. Send it to your students.");
    } catch {
      setCopied("Select the link and copy it.");
    }
  }

  return {
    button: (variant: "primary" | "secondary" = "secondary") => (
      <Button variant={variant} disabled={rotate.isPending} onClick={() => setConfirm(true)}><LuLink aria-hidden="true" className="i" />Invite students</Button>
    ),
    panel: (
      <>
        {rotate.isError && <Notice tone="red" title="The invite link was not created">{messageFor(rotate.error)}</Notice>}
        {rotate.data && (
          <div className="joinbox mt-5">
            <label htmlFor={fieldId}>Invite link</label>
            <div className="flex gap-[10px]">
              <input id={fieldId} className="in mb-0!" readOnly value={rotate.data} onFocus={event => event.target.select()} />
              <Button className="min-h-11!" onClick={() => void copy(rotate.data)}><LuCopy aria-hidden="true" className="i" />Copy</Button>
            </div>
            <p role="status" className="hint">{copied}</p>
          </div>
        )}
        <ConfirmDialog open={confirm} title="Create a new invite link?" description="Links you shared before will stop working. Students already in the course are not affected."
          confirmLabel="Create link" busy={rotate.isPending} onConfirm={() => rotate.mutate()} onCancel={() => setConfirm(false)} />
      </>
    ),
  };
}

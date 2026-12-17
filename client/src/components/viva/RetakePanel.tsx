import { useEffect, useRef, useState } from "react";
import { Button, Notice } from "@/components/viva/ui";
import { studentCount } from "@/lib/classSummary";
import { classroomDateToIso } from "@/lib/classroomTime";
import type { GiveRetakesBody, RetakesResponse, StudentRow } from "@/lib/vivaTypes";

const skippedReasons = {
  in_interview: "Interviewing now",
  not_in_assignment: "No longer in this assignment",
} satisfies Record<RetakesResponse["skipped"][number]["reason"], string>;

// oxlint-disable-next-line react/only-export-components -- This is the form's submission boundary, shared with its unit tests.
export function submitSelectedRetakes(
  participantIds: readonly string[],
  fields: FormData,
  submit: (body: GiveRetakesBody) => void,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  now = Date.now(),
): string | undefined {
  const date = fields.get("date");
  const time = fields.get("time");
  if (!date || !time) return "Choose a deadline date and time.";
  let closesAt: string;
  try {
    closesAt = classroomDateToIso(`${date}T${time}`, timeZone);
  } catch {
    return "Choose a valid date and time.";
  }
  if (Date.parse(closesAt) <= now) return "Choose a deadline in the future.";
  if (participantIds.length === 0) return "Select at least one student.";
  if (participantIds.length > 200) return "Select up to 200 students per retake.";
  const note = fields.get("note")?.toString().trim();
  submit({ participantIds: [...participantIds], closesAt, ...(note ? { note } : {}) });
}

export function RetakePanel({ participantIds, pending, error, timeZone, onSubmit, onCancel }: {
  participantIds: readonly string[];
  pending: boolean;
  error?: string;
  timeZone?: string;
  onSubmit: (body: GiveRetakesBody) => void;
  onCancel: () => void;
}) {
  const [validation, setValidation] = useState<string>();
  const deadline = useRef<HTMLInputElement>(null);
  useEffect(() => { deadline.current?.focus(); }, []);

  return (
    <form className="joinbox reveal mb-4" aria-label="Give retake" aria-busy={pending} onChange={() => setValidation(undefined)} onSubmit={event => {
      event.preventDefault();
      if (!pending) setValidation(submitSelectedRetakes(participantIds, new FormData(event.currentTarget), onSubmit, timeZone));
    }}>
      <fieldset disabled={pending} className="flex min-w-0 flex-wrap items-end gap-4 border-0 p-0">
        <div>
          <label htmlFor="retake-date">Retake open until</label>
          <div className="flex flex-wrap gap-2">
            <input id="retake-date" name="date" type="date" required ref={deadline} className="in mb-0!" />
            <input name="time" type="time" aria-label="Retake deadline time" defaultValue="23:59" required className="in mb-0! max-w-[130px]" />
          </div>
        </div>
        <div className="min-w-[200px] flex-1">
          <label htmlFor="retake-note">Note for your records <span className="font-normal text-ink-3">(optional)</span></label>
          <input id="retake-note" name="note" className="in mb-0!" placeholder="For example, was ill on the day" maxLength={500} />
        </div>
        <div className="acts">
          <Button type="submit" variant="primary" className="min-h-11!" disabled={participantIds.length === 0 || pending}>
            {pending ? "Giving retake…" : `Give retake to ${participantIds.length}`}
          </Button>
          <Button variant="quiet" className="min-h-11!" onClick={onCancel}>Cancel</Button>
        </div>
      </fieldset>
      <p className="hint mt-3!">Their latest interview counts. Earlier ones stay in their report.</p>
      {(validation || error) && <p role="alert" className="err">{validation ?? error}</p>}
    </form>
  );
}

export function RetakeFeedback({ result, students }: {
  result: RetakesResponse;
  students: readonly Pick<StudentRow, "participantId" | "name">[];
}) {
  const names = new Map(students.map(student => [student.participantId, student.name]));
  const { granted, skipped } = result;
  return (
    <div className="mb-4">
      {granted.length > 0 && (
        <Notice tone="blue" title={`Retake given to ${studentCount(granted.length)}`}>
          {granted.map(({ participantId }) => names.get(participantId) ?? participantId).join(", ")}
        </Notice>
      )}
      {skipped.length > 0 && (
        <Notice tone="amber" title={`${studentCount(skipped.length)} skipped`}>
          <ul>
            {skipped.map(({ participantId, reason }) => (
              <li key={participantId}><b>{names.get(participantId) ?? participantId}</b>. {skippedReasons[reason]}.</li>
            ))}
          </ul>
        </Notice>
      )}
    </div>
  );
}

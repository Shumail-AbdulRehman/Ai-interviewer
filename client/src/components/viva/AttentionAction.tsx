import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { getClassView, retryMarking } from "@/api/viva.api";
import { attentionText, type AttentionItem } from "@/lib/attentionModel";
import { failedMarkingAttemptIds, firstFlaggedAttemptId } from "@/lib/teacherHomeModel";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { courseSearch, vivaRoutes } from "@/lib/vivaRoutes";
import { Button } from "./ui";

async function markAllAgain(ids: readonly string[]) {
  const results = await Promise.allSettled(ids.map(id => retryMarking(id)));
  const failed = results.filter(({ status }) => status === "rejected").length;
  if (failed) throw new Error(`${failed} of ${ids.length} could not be marked again. Try again in a moment.`);
}

/** The one thing to do about an item in "Needs you". */
export function AttentionAction({ item, title, classroomId, small = false }: {
  item: AttentionItem;
  title: string;
  classroomId: string;
  small?: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { assignmentId, kind } = item;
  const { action: label } = attentionText(item, title);
  const size = small ? "sm" : "md";
  const search = courseSearch(classroomId);
  const act = useMutation({
    mutationFn: async () => {
      const { students } = await queryClient.fetchQuery({ queryKey: vivaKeys.class(assignmentId), queryFn: () => getClassView(assignmentId), staleTime: 0 });
      if (kind === "marking_failed") return markAllAgain(failedMarkingAttemptIds(students));
      const attemptId = firstFlaggedAttemptId(students);
      if (attemptId) void navigate(vivaRoutes.report(attemptId, search));
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: vivaKeys.courses() }),
      queryClient.invalidateQueries({ queryKey: vivaKeys.class(assignmentId) }),
    ]),
  });

  switch (kind) {
    case "missed_deadline":
      return <Button size={size} to={vivaRoutes.assignment(assignmentId, courseSearch(classroomId, { filter: "not_taken" }))}>{label}</Button>;
    case "prepare_failed": return <Button size={size} to={vivaRoutes.preparing(assignmentId, search)}>{label}</Button>;
    case "ready": return <Button size={size} to={vivaRoutes.topics(assignmentId, search)}>{label}</Button>;
    default:
      return (
        <div className="grid justify-items-end gap-1 max-[900px]:justify-items-start">
          <Button size={size} disabled={act.isPending} onClick={() => act.mutate()}>{act.isPending ? "Working…" : label}</Button>
          {act.isError && <p role="alert" className="err max-w-56 text-right">{act.error.message}</p>}
        </div>
      );
  }
}

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRecording, getRecordingPiece } from "@/api/viva.api";
import { createRecordingPlayer } from "@/lib/recordingPlayer";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import type { ApiError, InterviewRecording } from "@/lib/vivaTypes";

const nothing: InterviewRecording["pieces"] = [];

/** The sound of one interview and a player for it. While an interview is marked, its last pieces may still be on their way. */
export function useRecording(attemptId: string, ready: boolean) {
  const query = useQuery<InterviewRecording, ApiError>({
    queryKey: vivaKeys.recording(attemptId), queryFn: () => getRecording(attemptId), enabled: ready,
  });
  const pieces = query.data?.pieces ?? nothing;
  const player = useMemo(() => createRecordingPlayer({
    pieces,
    load: async id => URL.createObjectURL(await getRecordingPiece(attemptId, id)),
    release: address => URL.revokeObjectURL(address),
    makeAudio: () => new Audio(),
    wait: ms => new Promise(resolve => { window.setTimeout(resolve, ms); }),
  }), [attemptId, pieces]);
  useEffect(() => () => player.dispose(), [player]);
  const state = useSyncExternalStore(player.subscribe, player.getState, player.getState);
  return { player, state, deletedOn: query.data?.deletedOn ?? null, error: query.error, retrying: query.isFetching, retry: () => void query.refetch() };
}

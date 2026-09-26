type TurnEvent = {
  type: string;
  response_id?: string;
  response?: {
    id: string;
    output?: Array<{ content?: Array<{ type: string }> }>;
  };
};

// Generation can finish before WebRTC finishes playing the audio.
export function createInterviewTurnGate(setListening: (enabled: boolean) => void) {
  const generating = new Set<string>();
  const playing = new Set<string>();
  const finishedPlayback = new Set<string>();
  let opening = true;
  setListening(false);

  return (event: TurnEvent) => {
    const id = event.response?.id ?? event.response_id;
    if (!id) return;

    switch (event.type) {
      case "response.created":
        opening = false;
        generating.add(id);
        break;
      case "output_audio_buffer.started":
        playing.add(id);
        break;
      case "response.done":
        generating.delete(id);
        // Failed or text-only responses have no playback to wait for.
        if (!finishedPlayback.has(id) && event.response?.output?.some((item) =>
          item.content?.some((part) => part.type === "audio" || part.type === "output_audio")
        )) playing.add(id);
        break;
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared":
        finishedPlayback.add(id);
        playing.delete(id);
        break;
      default:
        return;
    }

    setListening(!opening && generating.size === 0 && playing.size === 0);
  };
}

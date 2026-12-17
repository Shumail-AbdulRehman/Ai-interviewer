import { LuPause, LuPlay, LuRotateCcw, LuRotateCw, LuSquare } from "react-icons/lu";
import { Button, Notice } from "@/components/viva/ui";
import { shortDate } from "@/lib/dates";
import { playbackSpeeds, type PlayerState, type RecordingPlayer as Player } from "@/lib/recordingPlayer";
import { lengthText } from "@/lib/resultsModel";

const SKIP_MS = 10_000;
const timeText = (ms: number) => lengthText(Math.floor(ms / 1_000));

/** Plays the whole interview. The lines of the transcript have their own buttons. */
export function RecordingPlayer({ player, state, deletedOn }: { player: Player; state: PlayerState; deletedOn: string | null }) {
  const { status, positionMs, speed } = state;
  const active = status === "playing" || status === "loading";
  const total = timeText(player.totalMs);
  return (
    <>
      <div className="rec" role="group" aria-label="Interview recording">
        <Button variant="primary" aria-busy={status === "loading"} onClick={player.toggle}>
          {active ? <LuPause aria-hidden="true" className="i" /> : <LuPlay aria-hidden="true" className="i" />}{active ? "Pause" : "Play"}
        </Button>
        <Button variant="quiet" aria-label="Back 10 seconds" onClick={() => player.seek(positionMs - SKIP_MS)}><LuRotateCcw aria-hidden="true" className="i" />10</Button>
        <Button variant="quiet" aria-label="Forward 10 seconds" onClick={() => player.seek(positionMs + SKIP_MS)}><LuRotateCw aria-hidden="true" className="i" />10</Button>
        <input type="range" aria-label="Position" min={0} max={player.totalMs} step={1_000} value={positionMs}
          aria-valuetext={`${timeText(positionMs)} of ${total}`} onChange={event => player.seek(Number(event.target.value))} />
        <span className="sm mut" aria-hidden="true">{timeText(positionMs)} / {total}</span>
        <select className="in" aria-label="Speed" value={speed} onChange={event => player.setSpeed(Number(event.target.value))}>
          {playbackSpeeds.map(value => <option key={value} value={value}>{value}×</option>)}
        </select>
      </div>
      {status === "failed" && <Notice tone="red" title="This part could not be played" actions={<Button size="sm" onClick={player.toggle}>Try again</Button>}>Check your connection.</Notice>}
      {deletedOn && <p className="hint mb-4">The audio is deleted on {shortDate(deletedOn)} {new Date(deletedOn).getFullYear()}. The transcript stays.</p>}
    </>
  );
}

export function LineButton({ player, state, sequence, speaker }: { player: Player; state: PlayerState; sequence: number; speaker: string }) {
  if (!player.lines.has(sequence)) return null;
  const heard = state.sequence === sequence && (state.status === "playing" || state.status === "loading");
  return (
    <button type="button" className="hear" aria-label={`${heard ? "Stop" : "Play"} ${speaker}, line ${sequence}`} onClick={() => player.toggleLine(sequence)}>
      {heard ? <LuSquare aria-hidden="true" className="i" /> : <LuPlay aria-hidden="true" className="i" />}
    </button>
  );
}

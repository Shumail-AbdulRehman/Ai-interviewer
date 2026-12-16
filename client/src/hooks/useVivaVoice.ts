import { useCallback, useEffect, useRef, useState } from "react";
import { joinInterview } from "@/api/viva.api";
import { url } from "@/const/url";
import { createMp3Playback } from "@/lib/mp3Playback";
import {
  createVivaControls, initialVivaSession, parseVivaFrame,
  SPEECH_THRESHOLD, vivaSessionFlags, vivaSessionReducer,
} from "@/lib/vivaSessionReducer";
import type { MicLevel, VivaControl, VivaEndReason, VivaSessionEvent, VivaSessionState } from "@/lib/vivaSessionReducer";
import type { ApiError, JoinInterviewResponse } from "@/lib/vivaTypes";

const RESUME_WINDOW_MS = 120_000;
const PING_MS = 15_000;
const SOCKET_TIMEOUT_MS = 15_000;
const MAX_BUFFERED_BYTES = 1024 * 1024;
const BACKPRESSURE_MS = 2_000;

type ClientFrame =
  | ({ type: "hello"; sampleRate: number } & JoinInterviewResponse)
  | { type: "audio.started"; audioId: string; speechToOnsetMs?: number }
  | { type: "audio.played"; audioId: string }
  | { type: "leave" | "ping" | VivaControl };

function socketUrl() {
  if (import.meta.env.VITE_INTERVIEW_WS_URL) return import.meta.env.VITE_INTERVIEW_WS_URL;
  const endpoint = new URL(url, window.location.href);
  endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
  endpoint.pathname = "/ws/interview";
  endpoint.search = endpoint.hash = "";
  return endpoint.href;
}

function createAudioContext() {
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined" || typeof WebSocket === "undefined") {
    throw new Error("This browser needs microphone, AudioWorklet, and WebSocket support.");
  }
  try { return new AudioContext({ sampleRate: 16_000 }); }
  catch { return new AudioContext(); }
}

function openMicrophone(context: AudioContext, onChunk: (pcm: ArrayBuffer, rms: number) => void, onError: () => void) {
  let stream: MediaStream | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let node: AudioWorkletNode | undefined;
  let mute: GainNode | undefined;
  let stopped = false;

  async function open() {
    await context.resume();
    if (stopped) return;
    const media = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (stopped) {
      media.getTracks().forEach(track => track.stop());
      return;
    }
    stream = media;
    const tracks = stream.getAudioTracks();
    if (!tracks.some(track => track.readyState === "live")) throw new Error("No working microphone was found.");
    for (const track of tracks) {
      track.enabled = false;
      track.onended = onError;
    }
    await context.audioWorklet.addModule(`${import.meta.env.BASE_URL}mic-processor.js`);
    if (stopped) return;
    node = new AudioWorkletNode(context, "mic-processor");
    node.onprocessorerror = onError;
    node.port.onmessage = ({ data }) => {
      if (!stopped && data?.pcm instanceof ArrayBuffer && Number.isFinite(data.rms)) onChunk(data.pcm, data.rms);
    };
    mute = context.createGain();
    mute.gain.value = 0;
    source = context.createMediaStreamSource(stream);
    source.connect(node).connect(mute).connect(context.destination);
  }

  return {
    open,
    setEnabled(enabled: boolean) {
      for (const track of stream?.getAudioTracks() ?? []) track.enabled = enabled;
    },
    stop() {
      stopped = true;
      if (node) {
        node.onprocessorerror = node.port.onmessage = null;
        node.port.close();
        node.disconnect();
      }
      source?.disconnect();
      mute?.disconnect();
      for (const track of stream?.getTracks() ?? []) {
        track.onended = null;
        track.stop();
      }
      if (context.state !== "closed") void context.close().catch(() => undefined);
    },
  };
}

function micLevel(rms: number): MicLevel {
  if (rms < SPEECH_THRESHOLD) return 0;
  if (rms < 0.025) return 1;
  return rms < 0.06 ? 2 : 3;
}

function createVoiceSession(assignmentId: string, context: AudioContext, publish: (state: VivaSessionState) => void) {
  let state = initialVivaSession;
  let stopped = false;
  let socket: WebSocket | undefined;
  let attemptId: string | undefined;
  let ready = false;
  let leaving = false;
  let leaveSent = false;
  let lastSpeechAt: number | undefined;
  let speechEndAt: number | undefined;
  let micOpen = false;
  let backpressureAt: number | undefined;
  let clockStart: number | undefined;
  let clockTimer: ReturnType<typeof setInterval> | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let connectionTimeout: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let resumeExpiry: ReturnType<typeof setTimeout> | undefined;
  let retryDelay = 1_000;

  const mic = openMicrophone(context, onChunk, () => fail("MICROPHONE_FAILED", "The microphone stopped working. Reconnect it and retry."));
  const requestControl = createVivaControls(send, () => performance.now());
  const playback = createMp3Playback({
    context,
    onStarted: (audioId, startedAt) => {
      const elapsed = speechEndAt === undefined ? undefined : startedAt - speechEndAt;
      send({
        type: "audio.started", audioId,
        speechToOnsetMs: elapsed !== undefined && elapsed >= 0 ? elapsed : undefined,
      });
    },
    onPlayed: audioId => send({ type: "audio.played", audioId }),
    onPendingChange: value => update({ type: "audio.pending", value }),
    onPlayingChange: value => update({ type: "audio.playing", value }),
    onError: reconnect,
  });

  function update(event: VivaSessionEvent) {
    if (stopped) return;
    const next = vivaSessionReducer(state, event);
    const changed = state !== next;
    state = next;
    const open = !leaving && ready && vivaSessionFlags(state).micOpen;
    if (open !== micOpen) {
      micOpen = open;
      mic.setEnabled(open);
    }
    if (!open) backpressureAt = undefined;
    if (changed) publish(state);
  }

  function disconnect() {
    clearInterval(heartbeat);
    clearTimeout(connectionTimeout);
    ready = false;
    leaveSent = false;
    lastSpeechAt = speechEndAt = undefined;
    const previous = socket;
    socket = undefined;
    if (previous) {
      previous.onopen = previous.onmessage = previous.onerror = previous.onclose = null;
      previous.close();
    }
    playback.stopAll();
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(retry);
    clearTimeout(resumeExpiry);
    clearInterval(clockTimer);
    disconnect();
    mic.stop();
  }

  function finish(reason: VivaEndReason) {
    update({ type: "ended", reason });
    stop();
  }

  function fail(code: string, message: string) {
    update({ type: "error", code, message, retryable: false });
    stop();
  }

  function scheduleRetry() {
    clearTimeout(retry);
    retry = setTimeout(connect, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 10_000);
  }

  function reconnect() {
    if (stopped) return;
    disconnect();
    if (state.phase === "error") return stop();
    if (state.phase === "ended") return finish("failed");
    update({ type: "socket.closed" });
    resumeExpiry ??= setTimeout(() => finish("failed"), RESUME_WINDOW_MS);
    scheduleRetry();
  }

  function send(frame: ClientFrame | ArrayBuffer) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    try {
      socket.send(frame instanceof ArrayBuffer ? frame : JSON.stringify(frame));
      return true;
    } catch {
      reconnect();
      return false;
    }
  }

  function onChunk(pcm: ArrayBuffer, rms: number) {
    if (!micOpen || socket?.readyState !== WebSocket.OPEN) return;
    const capturedAt = performance.now();
    update({ type: "mic.level", level: micLevel(rms) });
    if (socket.bufferedAmount > MAX_BUFFERED_BYTES) {
      backpressureAt ??= performance.now();
      if (performance.now() - backpressureAt > BACKPRESSURE_MS) reconnect();
      return;
    }
    backpressureAt = undefined;
    if (send(pcm) && rms >= SPEECH_THRESHOLD) lastSpeechAt = capturedAt;
  }

  function sendLeave() {
    if (!ready || leaveSent || !send({ type: "leave" })) return;
    leaveSent = true;
    connectionTimeout = setTimeout(reconnect, SOCKET_TIMEOUT_MS);
  }

  function receive(data: unknown) {
    if (data instanceof ArrayBuffer) {
      if (ready && !leaving && state.phase !== "error") playback.append(data);
      return;
    }
    const frame = typeof data === "string" ? parseVivaFrame(data) : null;
    if (!frame) return reconnect();
    if (frame.type === "ended") return finish(frame.reason);
    if (state.phase === "error" || state.phase === "ended") return;
    if (frame.type === "error") {
      if (resumeExpiry !== undefined && frame.code === "RESUME_EXPIRED") return finish("failed");
      update(frame);
      if (frame.retryable) return reconnect();
      playback.stopAll();
      clearTimeout(connectionTimeout);
      // A terminal server error can precede the final `ended` frame while writes drain.
      connectionTimeout = setTimeout(stop, SOCKET_TIMEOUT_MS);
      return;
    }
    if (frame.type === "ready") {
      if (ready) return;
      ready = true;
      clearTimeout(connectionTimeout);
      clearTimeout(resumeExpiry);
      resumeExpiry = undefined;
      retryDelay = 1_000;
      clockStart = performance.now() - frame.elapsedSec * 1_000;
      clockTimer ??= setInterval(() => {
        if (clockStart !== undefined) update({ type: "clock", elapsedSec: Math.floor((performance.now() - clockStart) / 1_000) });
      }, 1_000);
      update(frame);
      if (leaving) {
        update({ type: "leave" });
        sendLeave();
      }
      return;
    }
    if (!ready || leaving) return;

    if (frame.type === "state" && frame.value === "listening" && state.phase !== "listening" && state.phase !== "thinking") {
      lastSpeechAt = speechEndAt = undefined;
    }
    if (frame.type === "caption" && frame.final) speechEndAt = lastSpeechAt;
    update(frame);
    if (frame.type === "state" && frame.value === "closing") playback.interruptIncomplete();
    if (frame.type === "audio.start") playback.start(frame.audioId);
    if (frame.type === "audio.end") playback.end(frame.audioId);
  }

  function onJoinFailure(error: ApiError) {
    if (stopped) return;
    if (attemptId && error.code === "ALREADY_DONE") return finish("completed");
    if (attemptId && (error.code === "RESUME_EXPIRED" || error.code === "WINDOW_CLOSED")) return finish("failed");
    if (resumeExpiry !== undefined) scheduleRetry();
    else fail(error.code, error.message);
  }

  function acceptTicket(joined: JoinInterviewResponse) {
    if (stopped) return;
    if (attemptId && joined.attemptId !== attemptId) return finish("failed");
    attemptId = joined.attemptId;
    try {
      const next = new WebSocket(socketUrl());
      socket = next;
      next.binaryType = "arraybuffer";
      connectionTimeout = setTimeout(reconnect, SOCKET_TIMEOUT_MS);
      next.onopen = () => {
        if (socket !== next) return;
        if (send({ type: "hello", attemptId: joined.attemptId, ticket: joined.ticket, sampleRate: context.sampleRate })) {
          heartbeat = setInterval(() => send({ type: "ping" }), PING_MS);
        }
      };
      next.onmessage = ({ data }) => { if (socket === next) receive(data); };
      next.onerror = next.onclose = () => { if (socket === next) reconnect(); };
    } catch {
      reconnect();
    }
  }

  function connect() {
    if (!stopped) void joinInterview(assignmentId).then(acceptTicket, onJoinFailure);
  }

  function request(type: VivaControl) {
    if (ready && !stopped && !leaving && requestControl(type, state)) update({ type: "state", value: "thinking" });
  }

  return {
    assignmentId,
    start() {
      void mic.open().then(connect).catch(cause => {
        if (stopped) return;
        const message = cause instanceof Error ? cause.message : "The microphone could not start.";
        fail("MICROPHONE_FAILED", message);
      });
    },
    requestRepeat() { request("control.repeat"); },
    requestTime() { request("control.need_time"); },
    leave() {
      if (stopped || leaving || !attemptId) return;
      leaving = true;
      update({ type: "leave" });
      playback.stopAll();
      sendLeave();
    },
    get stopped() { return stopped; },
    stop,
  };
}

export function useVivaVoice({ assignmentId }: { assignmentId: string }) {
  const [snapshot, setSnapshot] = useState({ assignmentId, state: initialVivaSession });
  const current = useRef<ReturnType<typeof createVoiceSession> | null>(null);

  useEffect(() => () => {
    if (current.current?.assignmentId === assignmentId) {
      current.current.stop();
      current.current = null;
    }
  }, [assignmentId]);

  const start = useCallback(() => {
    if (current.current?.assignmentId === assignmentId && !current.current.stopped) return;
    current.current?.stop();
    current.current = null;
    const publish = (state: VivaSessionState) => setSnapshot({ assignmentId, state });
    publish(initialVivaSession);
    try {
      const session = createVoiceSession(assignmentId, createAudioContext(), publish);
      current.current = session;
      session.start();
    } catch (cause) {
      publish(vivaSessionReducer(initialVivaSession, {
        type: "error", code: "AUDIO_UNAVAILABLE", retryable: false,
        message: cause instanceof Error ? cause.message : "Audio is unavailable in this browser.",
      }));
    }
  }, [assignmentId]);

  const requestRepeat = useCallback(() => {
    if (current.current?.assignmentId === assignmentId) current.current.requestRepeat();
  }, [assignmentId]);
  const requestTime = useCallback(() => {
    if (current.current?.assignmentId === assignmentId) current.current.requestTime();
  }, [assignmentId]);
  const leave = useCallback(() => {
    if (current.current?.assignmentId === assignmentId) current.current.leave();
  }, [assignmentId]);
  const state = snapshot.assignmentId === assignmentId ? snapshot.state : initialVivaSession;
  return { ...state, ...vivaSessionFlags(state), start, requestRepeat, requestTime, leave };
}

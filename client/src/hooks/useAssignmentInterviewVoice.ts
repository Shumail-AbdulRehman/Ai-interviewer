import { useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiPost, messageFor } from "@/api/platform.api";
import { applyOutputDevice } from "@/lib/audioDevices";
import { interviewErrorAction } from "@/lib/assignmentInterviewError";

export type VoiceState = "PREFLIGHT" | "READY" | "CONNECTING" | "THINKING" | "AI_SPEAKING" | "LISTENING" | "USER_SPEAKING" | "RECONNECTING" | "COMPLETING" | "COMPLETED" | "ENDED";
export type DeviceOption = { id: string; label: string };
type AudioMeta = { sequence: number; audioId: string; mimeType: string; byteLength: number };
type AttemptStatus = { status: string; finishBy: string | null };

const CHUNK_MS = 20;
const PRE_ROLL_CHUNKS = 15;
const END_SILENCE_MS = 1500;
const MAX_BUFFERED_BYTES = 1024 * 1024;
const BACKPRESSURE_MS = 2000;

function socketUrl() {
  const configured = import.meta.env.VITE_INTERVIEW_WS_URL;
  if (configured) return configured;
  const apiBase = new URL(import.meta.env.VITE_API_URL || "/api", window.location.href);
  apiBase.protocol = apiBase.protocol === "https:" ? "wss:" : "ws:";
  apiBase.pathname = "/ws/interview";
  apiBase.search = "";
  return apiBase.href;
}

function testTone(): Blob {
  const rate = 22050;
  const length = Math.round(rate * 0.32);
  const bytes = new ArrayBuffer(44 + length * 2);
  const view = new DataView(bytes);
  const write = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  write(0, "RIFF"); view.setUint32(4, 36 + length * 2, true); write(8, "WAVE"); write(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true);
  view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const fade = Math.min(1, i / 1100, (length - i) / 1100);
    view.setInt16(44 + i * 2, Math.round(Math.sin(i * 2 * Math.PI * 440 / rate) * 8500 * fade), true);
  }
  return new Blob([bytes], { type: "audio/wav" });
}

export function useAssignmentInterviewVoice(attemptId: string) {
  const [state, setState] = useState<VoiceState>("PREFLIGHT");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [level, setLevel] = useState(0);
  const [calibrated, setCalibrated] = useState(false);
  const [micDetected, setMicDetected] = useState(false);
  const [speakerTested, setSpeakerTested] = useState(false);
  const [playbackIssue, setPlaybackIssue] = useState(false);
  const [inputs, setInputs] = useState<DeviceOption[]>([]);
  const [outputs, setOutputs] = useState<DeviceOption[]>([]);
  const [inputId, setInputId] = useState("");
  const [outputId, setOutputId] = useState("");
  const [finishBy, setFinishBy] = useState<string | null>(null);

  const stateRef = useRef<VoiceState>("PREFLIGHT");
  const generation = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const nodeRef = useRef<AudioWorkletNode | null>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const pendingAudio = useRef<AudioMeta | null>(null);
  const turn = useRef<string | null>(null);
  const preRoll = useRef<ArrayBuffer[]>([]);
  const loudFrames = useRef(0);
  const silenceMs = useRef(0);
  const backpressureAt = useRef<number | null>(null);
  const threshold = useRef(0.008);
  const calibration = useRef<number[]>([]);
  const calibratedRef = useRef(false);
  const activeAudio = useRef<{ sequence: number; audioId: string } | null>(null);
  const intentionalClose = useRef(false);
  const finalPollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalPollActive = useRef(false);

  const changeState = useCallback((next: VoiceState) => {
    stateRef.current = next;
    setState(next);
    const enabled = next === "READY" || next === "LISTENING" || next === "USER_SPEAKING";
    streamRef.current?.getAudioTracks().forEach(track => { track.enabled = enabled; });
    if (!enabled) { preRoll.current = []; loudFrames.current = 0; silenceMs.current = 0; }
  }, []);

  const stopPlayback = useCallback(() => {
    const player = playerRef.current;
    if (player) { player.onended = null; player.onerror = null; player.pause(); player.removeAttribute("src"); player.load(); }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    activeAudio.current = null;
    pendingAudio.current = null;
    setPlaybackIssue(false);
  }, []);

  const closeSocket = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; ws.close(); }
  }, []);

  const release = useCallback(() => {
    generation.current++;
    if (finalPollTimer.current) clearTimeout(finalPollTimer.current);
    finalPollTimer.current = null; finalPollActive.current = false;
    closeSocket();
    stopPlayback();
    nodeRef.current?.port.close();
    nodeRef.current?.disconnect();
    nodeRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") void context.close();
    playerRef.current?.remove();
    playerRef.current = null;
    turn.current = null;
  }, [closeSocket, stopPlayback]);

  useEffect(() => () => release(), [release]);

  const enumerate = useCallback(async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    setInputs(devices.filter(item => item.kind === "audioinput").map((item, i) => ({ id: item.deviceId, label: item.label || `Microphone ${i + 1}` })));
    setOutputs(devices.filter(item => item.kind === "audiooutput").map((item, i) => ({ id: item.deviceId, label: item.label || `Speaker ${i + 1}` })));
  }, []);

  useEffect(() => {
    if (!navigator.mediaDevices?.addEventListener) return;
    const changed = () => { void enumerate(); if (stateRef.current !== "PREFLIGHT" && stateRef.current !== "READY") setNotice("An audio device changed. Check your microphone and speaker before continuing."); };
    navigator.mediaDevices.addEventListener("devicechange", changed);
    return () => navigator.mediaDevices.removeEventListener("devicechange", changed);
  }, [enumerate]);

  const finishAnswer = useCallback(() => {
    const ws = wsRef.current;
    if (!turn.current || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: "speech.end", turnId: turn.current }));
    turn.current = null;
    changeState("THINKING");
  }, [changeState]);

  const onChunk = useCallback((pcm: ArrayBuffer, rms: number) => {
    setLevel(value => Math.abs(value - rms) > 0.008 ? rms : value);
    if (!calibratedRef.current) {
      calibration.current.push(rms);
      if (calibration.current.length >= 100) {
        const mean = calibration.current.reduce((a, b) => a + b, 0) / calibration.current.length;
        threshold.current = Math.max(0.005, Math.min(0.03, mean * 3));
        const detected = Math.max(...calibration.current) > Math.max(0.006, mean * 2);
        setMicDetected(detected);
        if (!detected) setNotice("No clear microphone input was detected. Speak while checking the level, then check again.");
        calibratedRef.current = true;
        setCalibrated(true);
      }
    }
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !["LISTENING", "USER_SPEAKING"].includes(stateRef.current)) return;
    if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      backpressureAt.current ??= performance.now();
      if (performance.now() - backpressureAt.current > BACKPRESSURE_MS) {
        setError("The connection is too slow for audio. Reconnect to continue; this answer was not submitted.");
        closeSocket(); changeState("RECONNECTING");
      }
      return;
    }
    backpressureAt.current = null;
    if (!turn.current) {
      preRoll.current.push(pcm);
      if (preRoll.current.length > PRE_ROLL_CHUNKS) preRoll.current.shift();
      loudFrames.current = rms >= threshold.current ? loudFrames.current + 1 : 0;
      if (loudFrames.current >= 3) {
        turn.current = crypto.randomUUID();
        ws.send(JSON.stringify({ type: "speech.start", turnId: turn.current }));
        preRoll.current.forEach(frame => ws.send(frame));
        preRoll.current = [];
        changeState("USER_SPEAKING");
      }
      return;
    }
    ws.send(pcm);
    silenceMs.current = rms < threshold.current ? silenceMs.current + CHUNK_MS : 0;
    if (silenceMs.current >= END_SILENCE_MS) finishAnswer();
  }, [changeState, closeSocket, finishAnswer]);

  const prepare = useCallback(async (chosenInput = inputId) => {
    setError(""); setNotice(""); setCalibrated(false); setMicDetected(false); calibratedRef.current = false; calibration.current = [];
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode || !window.WebSocket) {
      setError("This browser needs microphone, AudioWorklet, and WebSocket support. Try a current browser over HTTPS."); return;
    }
    release();
    const epoch = generation.current;
    try {
      const context = new AudioContext(); contextRef.current = context;
      await context.resume();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: chosenInput ? { exact: chosenInput } : undefined, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (epoch !== generation.current) { stream.getTracks().forEach(track => track.stop()); return; }
      if (!stream.getAudioTracks().some(track => track.readyState === "live")) throw new Error("No working microphone was found.");
      streamRef.current = stream;
      stream.getAudioTracks().forEach(track => { track.enabled = false; track.onended = () => { setError("Your microphone disconnected. Reconnect it and retry."); closeSocket(); changeState("RECONNECTING"); }; });
      await context.audioWorklet.addModule(`${import.meta.env.BASE_URL}mic-processor.js`);
      if (epoch !== generation.current) return;
      const node = new AudioWorkletNode(context, "mic-processor"); nodeRef.current = node;
      const mute = context.createGain(); mute.gain.value = 0;
      context.createMediaStreamSource(stream).connect(node).connect(mute).connect(context.destination);
      node.port.onmessage = event => { if (epoch === generation.current && event.data?.pcm instanceof ArrayBuffer && typeof event.data?.rms === "number") onChunk(event.data.pcm, event.data.rms); };
      node.onprocessorerror = () => { setError("Microphone processing stopped. Reconnect to continue."); closeSocket(); changeState("RECONNECTING"); };
      if (!playerRef.current) { const player = document.createElement("audio"); player.style.display = "none"; player.setAttribute("aria-hidden", "true"); document.body.appendChild(player); playerRef.current = player; }
      await enumerate();
      changeState("READY");
    } catch (cause) { release(); changeState("PREFLIGHT"); setError(messageFor(cause)); }
  }, [changeState, closeSocket, enumerate, inputId, onChunk, release]);

  const testSpeaker = useCallback(async () => {
    setError("");
    if (!playerRef.current) { const player = document.createElement("audio"); player.style.display = "none"; player.setAttribute("aria-hidden", "true"); document.body.appendChild(player); playerRef.current = player; }
    const player = playerRef.current;
    stopPlayback();
    try {
      await applyOutputDevice(player, outputId || undefined);
      const toneUrl = URL.createObjectURL(testTone()); objectUrlRef.current = toneUrl;
      player.src = toneUrl;
      await player.play();
      setSpeakerTested(true);
      player.onended = () => { URL.revokeObjectURL(toneUrl); if (objectUrlRef.current === toneUrl) objectUrlRef.current = null; };
    } catch { setSpeakerTested(false); setError("Speaker test could not play. Check your output device or browser playback permission and retry."); }
  }, [outputId, stopPlayback]);

  const playAssistant = useCallback(async (buffer: ArrayBuffer, meta: AudioMeta, epoch: number) => {
    const player = playerRef.current;
    if (!player) throw new Error("Audio player is unavailable. Test your speaker and retry.");
    if (buffer.byteLength !== meta.byteLength || !buffer.byteLength) throw new Error("Interviewer audio was incomplete. Reconnect to retry it.");
    stopPlayback();
    const audioUrl = URL.createObjectURL(new Blob([buffer], { type: meta.mimeType }));
    objectUrlRef.current = audioUrl; activeAudio.current = { sequence: meta.sequence, audioId: meta.audioId };
    player.src = audioUrl;
    changeState("AI_SPEAKING");
    player.onended = () => {
      if (generation.current !== epoch || activeAudio.current?.audioId !== meta.audioId) return;
      const ws = wsRef.current;
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "assistant.audio.played", sequence: meta.sequence, audioId: meta.audioId }));
      stopPlayback();
    };
    player.onerror = () => { setPlaybackIssue(true); setError("Interviewer audio could not play. Use Retry playback or reconnect."); };
    try { await player.play(); setError(""); }
    catch { setPlaybackIssue(true); setError("Interviewer audio was blocked. Press Retry playback to hear the question."); }
  }, [changeState, stopPlayback]);

  const retryPlayback = useCallback(async () => {
    if (!activeAudio.current || !playerRef.current) return;
    try { await playerRef.current.play(); setPlaybackIssue(false); setError(""); } catch { setError("Playback is still blocked. Check your speaker settings, then retry."); }
  }, []);

  const connect = useCallback(async (targetAttemptId = attemptId) => {
    if (!streamRef.current || !contextRef.current || !playerRef.current || !calibrated || !micDetected || !speakerTested) { setError("Check your microphone and speaker before starting."); return; }
    if (wsRef.current) return;
    setError(""); setNotice(""); intentionalClose.current = false;
    changeState("CONNECTING");
    const epoch = generation.current;
    const pollFinalStatus = () => {
      if (finalPollActive.current) return;
      finalPollActive.current = true;
      let checks = 0;
      const check = async () => {
        if (epoch !== generation.current) { finalPollActive.current = false; return; }
        try {
          const result = await apiGet<{ data: AttemptStatus }>(`/student/attempts/${targetAttemptId}`);
          if (epoch !== generation.current) { finalPollActive.current = false; return; }
          if (result.data.status === "COMPLETED") { intentionalClose.current = true; closeSocket(); stopPlayback(); changeState("COMPLETED"); finalPollActive.current = false; return; }
          if (["ABANDONED", "TECHNICAL_FAILURE", "EXPIRED", "CANCELLED"].includes(result.data.status)) { intentionalClose.current = true; closeSocket(); stopPlayback(); changeState("ENDED"); finalPollActive.current = false; return; }
        } catch { /* A transient status failure leaves the interview outcome unknown. Retry within the bounded window. */ }
        if (++checks >= 20) { finalPollActive.current = false; setNotice("Completion is still being confirmed. Refresh this page to check the saved status."); return; }
        finalPollTimer.current = setTimeout(() => { void check(); }, 3000);
      };
      void check();
    };
    try {
      await contextRef.current.resume();
      const ticket = await apiPost<{ data: { ticket: string } }>(`/student/attempts/${targetAttemptId}/ticket`);
      if (epoch !== generation.current) return;
      const ws = new WebSocket(socketUrl()); ws.binaryType = "arraybuffer"; wsRef.current = ws;
      ws.onopen = () => {
        if (epoch !== generation.current) return;
        ws.send(JSON.stringify({ type: "interview.start", protocolVersion: 1, attemptId: targetAttemptId, ticket: ticket.data.ticket, sampleRate: contextRef.current?.sampleRate }));
      };
      ws.onmessage = event => {
        if (epoch !== generation.current) return;
        if (typeof event.data !== "string") {
          const meta = pendingAudio.current;
          pendingAudio.current = null;
          if (!meta) { setError("Unexpected interviewer audio. Reconnect to continue."); closeSocket(); changeState("RECONNECTING"); return; }
          const read = event.data instanceof Blob ? event.data.arrayBuffer() : Promise.resolve(event.data as ArrayBuffer);
          void read.then(buffer => playAssistant(buffer, meta, epoch)).catch(cause => { setError(messageFor(cause)); closeSocket(); changeState("RECONNECTING"); });
          return;
        }
        let message: Record<string, unknown>;
        try { message = JSON.parse(event.data) as Record<string, unknown>; }
        catch { setError("Invalid interview response. Reconnect to continue."); closeSocket(); changeState("RECONNECTING"); return; }
        switch (message.type) {
          case "interview.ready":
            if (typeof message.finishBy === "string") setFinishBy(message.finishBy);
            changeState("THINKING"); break;
          case "state":
            if (message.state === "THINKING" || message.state === "AI_SPEAKING" || message.state === "COMPLETING") changeState(message.state);
            if (message.state === "LISTENING" && !activeAudio.current && !pendingAudio.current) changeState("LISTENING");
            break;
          case "user.transcript": if (typeof message.text === "string") setAnswer(message.text); break;
          case "assistant.text": if (typeof message.text === "string") setQuestion(message.text); break;
          case "assistant.audio.meta":
            if (pendingAudio.current || activeAudio.current || message.mimeType !== "audio/mpeg" || typeof message.sequence !== "number" || typeof message.audioId !== "string" || typeof message.byteLength !== "number" || message.byteLength <= 0) {
              setError("Interviewer audio could not be matched. Reconnect to continue."); closeSocket(); changeState("RECONNECTING"); break;
            }
            pendingAudio.current = { sequence: message.sequence, audioId: message.audioId, mimeType: message.mimeType, byteLength: message.byteLength };
            break;
          case "interview.complete": intentionalClose.current = true; if (finalPollTimer.current) clearTimeout(finalPollTimer.current); finalPollActive.current = false; closeSocket(); stopPlayback(); changeState("COMPLETED"); break;
          case "interview.ended": intentionalClose.current = true; if (finalPollTimer.current) clearTimeout(finalPollTimer.current); finalPollActive.current = false; closeSocket(); stopPlayback(); changeState("ENDED"); break;
          case "error": {
            const action = interviewErrorAction(message.code);
            const detail = typeof message.message === "string" ? message.message : "The interview could not continue.";
            if (action === "NOTICE") { setNotice(detail); break; }
            if (action === "PROCESSING") { turn.current = null; changeState("THINKING"); setNotice(detail); break; }
            if (action === "FINALIZING") { setNotice(detail); changeState("COMPLETING"); pollFinalStatus(); break; }
            setError(detail); closeSocket(); changeState("RECONNECTING"); break;
          }
        }
      };
      ws.onerror = () => { setError("Connection interrupted. Your saved answers remain on the server. Resume when ready."); };
      ws.onclose = () => {
        if (wsRef.current !== ws || intentionalClose.current || epoch !== generation.current) return;
        wsRef.current = null; stopPlayback();
        if (stateRef.current === "COMPLETING") { pollFinalStatus(); return; }
        changeState("RECONNECTING");
        void apiGet<{ data: AttemptStatus }>(`/student/attempts/${targetAttemptId}`).then(result => {
          if (epoch !== generation.current) return;
          if (result.data.status === "COMPLETED") changeState("COMPLETED");
          else if (["ABANDONED", "TECHNICAL_FAILURE", "EXPIRED", "CANCELLED"].includes(result.data.status)) changeState("ENDED");
          else if (result.data.status === "COMPLETING") { changeState("COMPLETING"); pollFinalStatus(); }
          else { setFinishBy(result.data.finishBy); setNotice("Connection lost. Your completed answers are saved. Resume to continue the same interview."); }
        }).catch(() => setNotice("Connection lost. Check your network and retry."));
      };
    } catch (cause) { setError(messageFor(cause)); changeState("RECONNECTING"); }
  }, [attemptId, calibrated, changeState, closeSocket, micDetected, playAssistant, speakerTested, stopPlayback]);

  const endInterview = useCallback(async () => {
    changeState("COMPLETING");
    try {
      const result = await apiPost<{ data: { status: string } }>(`/student/attempts/${attemptId}/end`);
      if (!["ABANDONED", "CANCELLED"].includes(result.data.status)) throw new Error("Interview end was not confirmed.");
      intentionalClose.current = true;
      closeSocket(); stopPlayback(); changeState("ENDED");
    } catch (cause) {
      try {
        const result = await apiGet<{ data: AttemptStatus }>(`/student/attempts/${attemptId}`);
        if (["ABANDONED", "CANCELLED"].includes(result.data.status)) {
          intentionalClose.current = true;
          closeSocket(); stopPlayback(); changeState("ENDED");
          return;
        }
      } catch { /* Keep the attempt outcome unknown until reconnect verifies it. */ }
      setError(messageFor(cause));
      closeSocket(); stopPlayback(); changeState("RECONNECTING");
    }
  }, [attemptId, changeState, closeSocket, stopPlayback]);

  const selectInput = (id: string) => { release(); changeState("PREFLIGHT"); setInputId(id); setCalibrated(false); setMicDetected(false); calibratedRef.current = false; };
  const selectOutput = (id: string) => { setOutputId(id); setSpeakerTested(false); };
  return { state, error, notice, question, answer, level, calibrated, micDetected, speakerTested, inputs, outputs, inputId, outputId, finishBy,
    setInputId: selectInput, setOutputId: selectOutput, prepare, testSpeaker, connect, finishAnswer, retryPlayback, endInterview, release,
    hasPlaybackIssue: playbackIssue };
}

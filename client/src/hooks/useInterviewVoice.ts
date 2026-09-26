import { useCallback, useRef, useState } from "react";
import { applyOutputDevice, chooseAudioDevices, type AudioDeviceChoice } from "@/lib/audioDevices";
import { getUserAccessToken } from "@/hooks/getUserAccessToken";

export type InterviewState = "DISCONNECTED" | "CONNECTING" | "LISTENING" |
  "USER_SPEAKING" | "THINKING" | "AI_SPEAKING";

// Keep quiet syllables and normal low-volume speech from being treated as silence.
const SPEECH_THRESHOLD = 0.008;
const REQUIRED_LOUD_FRAMES = 3;
// A conversational pause can easily be longer than 700 ms. Wait before ending
// the turn so the interviewer does not cut off a candidate who is thinking.
const END_SILENCE_MS = 1500;
const CHUNK_MS = 20;
const PRE_ROLL_CHUNKS = 15;

export function useInterviewVoice() {
  const [state, setState] = useState<InterviewState>("DISCONNECTED");
  const [userTranscript, setUserTranscript] = useState("");
  const [assistantText, setAssistantText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef<InterviewState>("DISCONNECTED");
  const socketRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<AudioWorkletNode | null>(null);
  const playbackRef = useRef<AudioBufferSourceNode | null>(null);
  const playbackElementRef = useRef<HTMLAudioElement | null>(null);
  const devicesRef = useRef<AudioDeviceChoice>({});
  const generationRef = useRef(0);
  const vad = useRef({ speaking: false, loud: 0, silence: 0, preRoll: [] as ArrayBuffer[] });

  const resetVad = useCallback(() => {
    vad.current = { speaking: false, loud: 0, silence: 0, preRoll: [] };
  }, []);

  const updateState = useCallback((next: InterviewState) => {
    stateRef.current = next;
    setState(next);
    const listening = next === "LISTENING" || next === "USER_SPEAKING";
    streamRef.current?.getAudioTracks().forEach(track => { track.enabled = listening; });
    if (!listening) resetVad();
  }, [resetVad]);

  const disconnect = useCallback(() => {
    generationRef.current++;
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "interview.end" }));
      }
      socket.close();
    }
    if (playbackRef.current) {
      playbackRef.current.onended = null;
      playbackRef.current.stop();
      playbackRef.current.disconnect();
      playbackRef.current = null;
    }
    if (playbackElementRef.current) {
      playbackElementRef.current.pause();
      playbackElementRef.current.removeAttribute("src");
      playbackElementRef.current.load();
      playbackElementRef.current.remove();
      playbackElementRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.port.onmessage = null;
      processorRef.current.port.close();
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    const context = contextRef.current;
    contextRef.current = null;
    void (async () => {
      if (context && context.state !== "closed") await context.close();
    })().catch(console.error);
    updateState("DISCONNECTED");
  }, [updateState]);

  const handleAudioChunk = useCallback((pcm: ArrayBuffer, rms: number) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN ||
      !["LISTENING", "USER_SPEAKING"].includes(stateRef.current)) return;
    const detector = vad.current;
    if (!detector.speaking) {
      detector.preRoll.push(pcm);
      if (detector.preRoll.length > PRE_ROLL_CHUNKS) detector.preRoll.shift();
      detector.loud = rms >= SPEECH_THRESHOLD ? detector.loud + 1 : 0;
      if (detector.loud >= REQUIRED_LOUD_FRAMES) {
        detector.speaking = true;
        socket.send(JSON.stringify({ type: "speech.start" }));
        detector.preRoll.forEach(chunk => socket.send(chunk));
        detector.preRoll = [];
        updateState("USER_SPEAKING");
      }
      return;
    }
    socket.send(pcm);
    detector.silence = rms < SPEECH_THRESHOLD ? detector.silence + CHUNK_MS : 0;
    if (detector.silence >= END_SILENCE_MS) {
      socket.send(JSON.stringify({ type: "speech.end" }));
      updateState("THINKING");
    }
  }, [updateState]);

  const connect = useCallback(async (interviewId: string, cvText: string) => {
    if (stateRef.current !== "DISCONNECTED") return;
    const generation = ++generationRef.current;
    const active = () => generationRef.current === generation;
    const fail = (cause: unknown) => {
      if (!active()) return;
      console.error("Interview voice:", cause);
      setError(cause instanceof Error ? cause.message : "Voice interview failed. Please restart.");
      disconnect();
    };
    setError(null);
    setAssistantText("");
    setUserTranscript("");
    updateState("CONNECTING");
    try {
      // Create AND resume in the Start button's gesture, before waiting for permissions.
      const context = new AudioContext();
      contextRef.current = context;
      await context.resume();
      if (!active()) return;
      // Permission is requested first so device labels become available. The matching
      // USB/earphone microphone is then selected when the browser exposes one.
      const firstStream = await navigator.mediaDevices.getUserMedia({ audio: {
        channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true,
      } });
      devicesRef.current = await chooseAudioDevices();
      const hasLiveAudioTrack = (candidate: MediaStream) =>
        candidate.getAudioTracks().some(track => track.readyState === "live");
      let stream = firstStream;
      const firstTrackDeviceId = firstStream.getAudioTracks()[0]?.getSettings().deviceId;
      // Device lists can change between permission and the second request. Keep
      // the already-authorized stream unless the preferred earphone stream is
      // successfully returned with a real audio track.
      if (devicesRef.current.inputDeviceId && devicesRef.current.inputDeviceId !== firstTrackDeviceId) {
        try {
          const preferredStream = await navigator.mediaDevices.getUserMedia({ audio: {
            channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true,
            deviceId: { exact: devicesRef.current.inputDeviceId },
          } });
          if (hasLiveAudioTrack(preferredStream)) {
            firstStream.getTracks().forEach(track => track.stop());
            stream = preferredStream;
          } else {
            preferredStream.getTracks().forEach(track => track.stop());
          }
        } catch (deviceError) {
          console.warn("Preferred earphone microphone unavailable; using the working microphone.", deviceError);
        }
      }
      if (!hasLiveAudioTrack(stream)) {
        throw new Error("No microphone audio track is available. Check your microphone permission and reconnect the earphones.");
      }
      if (!active()) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      stream.getAudioTracks().forEach(track => { track.enabled = false; });
      const micTrack = stream.getAudioTracks()[0];
      console.log("Microphone track:", {
        label: micTrack.label,
        state: micTrack.readyState,
        deviceId: micTrack.getSettings().deviceId,
      });
      await context.audioWorklet.addModule(`${import.meta.env.BASE_URL}mic-processor.js`);
      if (!active()) return;
      const processor = new AudioWorkletNode(context, "mic-processor");
      processorRef.current = processor;
      const mute = context.createGain();
      mute.gain.value = 0;
      let microphone: MediaStreamAudioSourceNode;
      try {
        microphone = context.createMediaStreamSource(stream);
      } catch (sourceError) {
        // Some browsers report a device during permission selection and then
        // end that track while the earphone profile switches. Recover once with
        // the system/default microphone before giving up.
        console.warn("Selected microphone stream ended; requesting a fresh microphone.", sourceError);
        stream.getTracks().forEach(track => track.stop());
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ audio: {
          channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true,
        } });
        if (!hasLiveAudioTrack(fallbackStream)) {
          fallbackStream.getTracks().forEach(track => track.stop());
          throw new Error("No live microphone track is available. Check your microphone permission and reconnect the earphones.");
        }
        stream = fallbackStream;
        streamRef.current = stream;
        microphone = context.createMediaStreamSource(stream);
      }
      microphone.connect(processor);
      const playbackElement = document.createElement("audio");
      playbackElement.preload = "auto";
      playbackElement.setAttribute("aria-hidden", "true");
      playbackElement.style.display = "none";
      document.body.appendChild(playbackElement);
      playbackElementRef.current = playbackElement;
      // Create this during the Start click so later async TTS playback remains allowed.
      await applyOutputDevice(playbackElement, devicesRef.current.outputDeviceId);
      console.log("Selected microphone:", devicesRef.current.inputLabel || "system default");
      console.log("Selected speaker:", devicesRef.current.outputLabel || "system default");
      processor.connect(mute).connect(context.destination);
      processor.port.onmessage = event => {
        if (active()) handleAudioChunk(event.data.pcm, event.data.rms);
      };
      processor.onprocessorerror = () => fail(new Error("Microphone processing failed. Please restart."));
      console.log("Microphone sample rate:", context.sampleRate);

      const endpoint = new URL("/ws/interview", window.location.href);
      endpoint.protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const socket = new WebSocket(import.meta.env.VITE_INTERVIEW_WS_URL || endpoint.href);
      socket.binaryType = "arraybuffer";
      socketRef.current = socket;
      socket.onopen = async () => {
        if (!active()) return;
        console.log("WebSocket connected");
        try {
          const accessToken = await getUserAccessToken();
          if (!accessToken) throw new Error("Please sign in before starting the interview.");
          socket.send(JSON.stringify({ type: "interview.start", sampleRate: context.sampleRate, cvText, interviewId, accessToken }));
        } catch (cause) { fail(cause); }
      };
      socket.onmessage = async event => {
        if (!active()) return;
        try {
          if (typeof event.data !== "string") {
            const audio = event.data instanceof Blob ? await event.data.arrayBuffer() : event.data;
            if (!active()) return;
            if (!(audio instanceof ArrayBuffer) || !audio.byteLength) throw new Error("AI audio is empty or invalid.");
            console.log("AI audio received:", audio.byteLength, "bytes", event.data.constructor.name);
            console.log("AudioContext state:", context.state);
            if (context.state === "suspended") await context.resume();
            if (!active()) return;
            if (!playbackElementRef.current) throw new Error("AI audio player is unavailable.");
            const playbackElement = playbackElementRef.current;
            if (!playbackElement.paused) throw new Error("Received overlapping AI audio.");
            const url = URL.createObjectURL(new Blob([audio], { type: "audio/mpeg" }));
            playbackElement.src = url;
            playbackElement.onended = () => {
              URL.revokeObjectURL(url);
              if (!active()) return;
              console.log("AI audio playback finished");
              if (socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({ type: "assistant.audio.played" }));
              }
            };
            console.log("Playing AI audio through:", devicesRef.current.outputLabel || "system default");
            await playbackElement.play();
            return;
          }
          const message = JSON.parse(event.data);
          switch (message.type) {
            case "state":
              // A delayed server acknowledgement must not reopen the mic after local speech.end.
              if (message.state === "USER_SPEAKING" && !vad.current.speaking) break;
              updateState(message.state);
              break;
            case "user.transcript":
              setUserTranscript(message.text);
              break;
            case "assistant.text":
              console.log("assistant.text received:", message.text);
              setAssistantText(message.text);
              break;
            case "assistant.audio.meta":
              console.log("assistant.audio.meta received:", message.mimeType);
              if (message.mimeType !== "audio/mpeg") throw new Error("Unsupported AI audio format.");
              break;
            case "error": throw new Error(message.message);
          }
        } catch (cause) { fail(cause); }
      };
      socket.onerror = () => fail(new Error("WebSocket connection failed. Check that the backend is running."));
      socket.onclose = () => fail(new Error("Interview connection closed. Please start again."));
    } catch (cause) { fail(cause); }
  }, [disconnect, handleAudioChunk, updateState]);

  return { state, userTranscript, assistantText, error, connect, disconnect };
}

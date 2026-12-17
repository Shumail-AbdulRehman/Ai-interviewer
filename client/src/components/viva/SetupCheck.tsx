import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LuCheck, LuPlay } from "react-icons/lu";
import { chooseAudioDevices } from "@/lib/audioDevices";
import { levelBars, microphoneHelp, setupReady, type MicrophoneState } from "@/lib/setupModel";
import { Button, Notice } from "./ui";

type Preview = { context?: AudioContext; stream?: MediaStream; timer?: number };

function closePreview(preview: Preview) {
  window.clearInterval(preview.timer);
  preview.stream?.getTracks().forEach(track => track.stop());
  if (preview.context && preview.context.state !== "closed") void preview.context.close().catch(() => undefined);
}

export function MicrophoneLevel({ level }: { level: number }) {
  return (
    <span role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={3} aria-valuenow={level} className="lvl live-level">
      {levelBars(level).map((height, index) => <i key={index} aria-hidden="true" style={{ "--l": height } as CSSProperties} />)}
    </span>
  );
}

function Step({ title, done, detail, action }: { title: string; done: boolean; detail: ReactNode; action: ReactNode }) {
  return (
    <li className={done ? "done" : undefined}>
      <span className="tick"><LuCheck aria-hidden="true" className="i" /></span>
      <div className="min-w-0"><h3>{title}<span className="sr">{done ? ", checked" : ", not checked yet"}</span></h3><p className="wrap-anywhere">{detail}</p></div>
      <div className="act">{action}</div>
    </li>
  );
}

/** Two real checks. Start opens once the microphone hears something and the student has heard the sound. */
export function SetupCheck({ recordingDays, onStart }: { recordingDays?: number | null; onStart: () => void }) {
  const preview = useRef<Preview>({});
  const [microphone, setMicrophone] = useState<MicrophoneState>("idle");
  const [level, setLevel] = useState(0);
  const [micLabel, setMicLabel] = useState("");
  const [sound, setSound] = useState<"idle" | "played" | "heard" | "failed">("idle");

  function releasePreview() {
    closePreview(preview.current);
    preview.current = {};
  }
  useEffect(() => releasePreview, []);

  async function checkMicrophone() {
    const check = preview.current;
    setMicrophone("checking");
    setMicLabel("");
    setLevel(0);
    try {
      check.context ??= new AudioContext();
      await check.context.resume();
      if (preview.current !== check) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (preview.current !== check) return stream.getTracks().forEach(track => track.stop());
      check.stream = stream;
      const track = stream.getAudioTracks()[0];
      if (track?.readyState !== "live") throw new Error("Microphone unavailable");
      track.addEventListener("ended", () => {
        if (preview.current !== check) return;
        releasePreview();
        setLevel(0);
        setMicrophone("lost");
      }, { once: true });

      const analyser = check.context.createAnalyser();
      check.context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      check.timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
        const heard = Math.min(3, Math.floor(Math.log2(1 + rms * 100)));
        setLevel(heard);
        if (heard > 0) setMicrophone("heard");
      }, 100);
      setMicLabel(track.label);
      setMicrophone("listening");

      if (!track.label) {
        const device = await chooseAudioDevices().catch(() => null);
        if (preview.current === check && device?.inputDeviceId && device.inputDeviceId === track.getSettings().deviceId) setMicLabel(device.inputLabel ?? "");
      }
    } catch (error) {
      if (preview.current !== check) return;
      releasePreview();
      setMicrophone(error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name) ? "blocked" : "unavailable");
    }
  }

  async function playSound() {
    const check = preview.current;
    try {
      check.context ??= new AudioContext();
      await check.context.resume();
      if (preview.current !== check) return;
      const { currentTime } = check.context;
      const tone = check.context.createOscillator();
      const volume = check.context.createGain();
      tone.frequency.value = 440;
      volume.gain.setValueAtTime(0, currentTime);
      volume.gain.linearRampToValueAtTime(0.12, currentTime + 0.025);
      volume.gain.linearRampToValueAtTime(0, currentTime + 0.6);
      tone.connect(volume).connect(check.context.destination);
      tone.onended = () => { tone.disconnect(); volume.disconnect(); };
      tone.start();
      tone.stop(currentTime + 0.6);
      setSound(state => state === "heard" ? state : "played");
    } catch {
      if (preview.current === check) setSound("failed");
    }
  }

  const problem = microphoneHelp(microphone, navigator.userAgent);
  const live = microphone === "listening" || microphone === "heard";
  const name = micLabel ? `${micLabel}. ` : "";
  return (
    <section aria-labelledby="sound-check">
      <h2 id="sound-check" className="sr">Sound check</h2>
      <ol className="chk">
        <Step title="Microphone" done={microphone === "heard"}
          detail={microphone === "heard" ? `${name}We can hear you.` : microphone === "listening" ? `${name}Say something out loud.` : "Allow access so the examiner can hear you."}
          action={live ? <MicrophoneLevel level={level} /> : !problem && (
            <Button disabled={microphone === "checking"} onClick={() => void checkMicrophone()}>{microphone === "checking" ? "Checking…" : "Check microphone"}</Button>
          )} />
        <Step title="Speaker or headphones" done={sound === "heard"}
          detail={sound === "heard" ? "You heard the test sound." : sound === "played" ? "Did you hear it?" : "Play a short sound. Headphones work best."}
          action={<div className="acts">
            {sound === "played" && <Button variant="primary" onClick={() => setSound("heard")}>I heard it</Button>}
            <Button onClick={() => void playSound()}><LuPlay aria-hidden="true" className="i" />{sound === "idle" || sound === "failed" ? "Play sound" : "Play again"}</Button>
          </div>} />
      </ol>
      {problem && <Notice tone="red" title={problem.title} actions={<Button onClick={() => void checkMicrophone()}>Try again</Button>}>{problem.text}</Notice>}
      {sound === "failed" && <Notice tone="red" title="The sound did not play">Check your speaker or headphones, then try again.</Notice>}
      {recordingDays != null && <Notice title="This interview is recorded">Your teacher can listen to it. The audio is deleted after {recordingDays} days.</Notice>}
      <div className="start">
        <Button variant="primary" size="lg" disabled={!setupReady(microphone, sound === "heard")} onClick={() => { releasePreview(); onStart(); }}>Start interview</Button>
        <span className="faint">You have one attempt. Finish it in one go.</span>
      </div>
    </section>
  );
}

export type MicrophoneState = "idle" | "checking" | "listening" | "heard" | "blocked" | "unavailable" | "lost";

export function setupReady(microphone: MicrophoneState, heardSound: boolean) {
  return microphone === "heard" && heardSound;
}

function allowText(browser: string) {
  if (/Firefox|FxiOS/.test(browser)) return "Open the permissions icon beside the address, clear the microphone block, then try again and choose Allow.";
  if (/Edg|Chrome|CriOS/.test(browser)) return "Open the site controls beside the address, set Microphone to Allow, then try again.";
  if (/Safari/.test(browser)) return "Open Website Settings for this site, allow Microphone, then try again.";
  return "Open this site’s permissions in your browser, allow the microphone, then try again.";
}

/** What to do about a microphone problem, or nothing when there is none. */
export function microphoneHelp(state: MicrophoneState, browser: string) {
  switch (state) {
    case "blocked": return { title: "Your browser is blocking the microphone", text: allowText(browser) };
    case "unavailable": return { title: "We could not find a microphone", text: "Connect one, close other apps that use it, then try again." };
    case "lost": return { title: "Your microphone was disconnected", text: "Connect it again or use another one, then check it once more." };
    default: return null;
  }
}

const shape = [.35, .6, .85, .5, 1, .7, .9, .45, .75, .95, .55, .4];

/** Twelve bars that grow with the level, from 0 to 3. */
export function levelBars(level: number) {
  return shape.map(height => Math.max(.16, height * level / 3));
}

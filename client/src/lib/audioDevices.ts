export type AudioDeviceChoice = {
  inputDeviceId?: string;
  outputDeviceId?: string;
  inputLabel?: string;
  outputLabel?: string;
};

const preferredWords = ["ab13x", "usb audio", "usb", "headset", "headphone", "earphone", "bluetooth"];

function score(label: string) {
  const value = label.toLowerCase();
  return preferredWords.reduce((total, word, index) => total + (value.includes(word) ? 100 - index : 0), 0);
}

export async function chooseAudioDevices(): Promise<AudioDeviceChoice> {
  if (!navigator.mediaDevices?.enumerateDevices) return {};
  const devices = await navigator.mediaDevices.enumerateDevices();
  const inputs = devices.filter(device => device.kind === "audioinput" && device.deviceId);
  const outputs = devices.filter(device => device.kind === "audiooutput" && device.deviceId);
  const input = inputs.sort((a, b) => score(b.label) - score(a.label))[0];
  const output = outputs.sort((a, b) => score(b.label) - score(a.label))[0];
  return {
    inputDeviceId: input?.deviceId,
    outputDeviceId: output?.deviceId,
    inputLabel: input?.label,
    outputLabel: output?.label,
  };
}

export async function applyOutputDevice(element: HTMLMediaElement, deviceId?: string) {
  if (!deviceId) return false;
  const mediaElement = element as HTMLMediaElement & {
    setSinkId?: (sinkId: string) => Promise<void>;
  };
  if (!mediaElement.setSinkId) {
    console.warn("This browser does not support selecting an audio output device.");
    return false;
  }
  try {
    await mediaElement.setSinkId(deviceId);
    console.log("AI output device:", deviceId);
    return true;
  } catch (error) {
    console.warn("Could not select the preferred output device; using the system default.", error);
    return false;
  }
}

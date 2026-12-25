/** Sound and screen settings for workouts live on the device, not in the account. */
export type WorkoutDevicePrefs = { sound: boolean; awake: boolean };

const KEY = "kexu-workout-device";
const DEFAULTS: WorkoutDevicePrefs = { sound: true, awake: true };

let prefs: WorkoutDevicePrefs | null = null;
const listeners = new Set<() => void>();

export function readDevicePrefs(): WorkoutDevicePrefs {
  if (prefs) return prefs;
  try {
    prefs = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<WorkoutDevicePrefs>) };
  } catch {
    prefs = DEFAULTS;
  }
  return prefs;
}

export function setDevicePrefs(patch: Partial<WorkoutDevicePrefs>) {
  prefs = { ...readDevicePrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // private mode: lasts until the app closes
  }
  for (const fn of listeners) fn();
}

export function subscribeDevicePrefs(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/* ---------- Sound ---------- */

let audio: AudioContext | null = null;

/** Setting up audio can take a tenth of a second. Do it before the first set is ticked, not during. */
export function prepareSound() {
  if (audio || !readDevicePrefs().sound || typeof AudioContext === "undefined") return;
  try {
    audio = new AudioContext();
  } catch {
    audio = null;
  }
}

/** iOS only lets a page make sound after a tap, so call this from one. */
export function unlockSound() {
  prepareSound();
  if (readDevicePrefs().sound && audio && audio.state !== "running") void audio.resume().catch(() => {});
}

/** Two short tones, plus a buzz where the phone supports it (Android; iPhones ignore it). */
export function chime() {
  if (!readDevicePrefs().sound) return;
  navigator.vibrate?.([180, 90, 180]);
  if (!audio || audio.state !== "running") return;
  const t0 = audio.currentTime + 0.02;
  for (const [i, freq] of [880, 1174.66].entries()) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const at = t0 + i * 0.2;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.35);
  }
}

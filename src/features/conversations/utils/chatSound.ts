import type { AlertLevel } from "./chatAlerts";

// The chat's sounds, "Whoosh and land": a whoosh for Dash that ends on a note, or on two rising notes
// for a mention or a reply. Made by the browser itself: no file to load.

const VOLUME = 1;
const WHOOSH_SECONDS = 0.24;

type Note = { hz: number; at: number; seconds: number };
type Sound = { whoosh: number; note: number; notes: Note[] };

/** `whoosh` and `note` are how loud each is, from 0 to 1. */
const SOUNDS: Record<AlertLevel, Sound> = {
  message: { whoosh: 0.4, note: 0.22, notes: [{ hz: 784, at: 0.17, seconds: 0.35 }] },
  direct: {
    whoosh: 0.45,
    note: 0.28,
    notes: [
      { hz: 784, at: 0.17, seconds: 0.25 },
      { hz: 1175, at: 0.29, seconds: 0.5 },
    ],
  },
};
/** A sound fades to this: an exponential ramp cannot reach zero. */
const SILENT = 0.0001;

let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function noiseOf(ctx: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return noise;
}

/** Noise through a filter that sweeps up, while it moves from left to right. */
function playWhoosh(ctx: AudioContext, start: number, loudness: number) {
  const end = start + WHOOSH_SECONDS;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const pan = ctx.createStereoPanner();
  source.buffer = noiseOf(ctx);
  filter.type = "bandpass";
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(500, start);
  filter.frequency.exponentialRampToValueAtTime(3500, end);
  gain.gain.setValueAtTime(SILENT, start);
  gain.gain.exponentialRampToValueAtTime(loudness, start + WHOOSH_SECONDS * 0.45);
  gain.gain.exponentialRampToValueAtTime(SILENT, end);
  pan.pan.setValueAtTime(-0.7, start);
  pan.pan.linearRampToValueAtTime(0.7, end);
  source.connect(filter).connect(gain).connect(pan).connect(ctx.destination);
  source.start(start);
  source.stop(end + 0.05);
}

function playNote(ctx: AudioContext, start: number, { hz, seconds }: Note, loudness: number) {
  const note = ctx.createOscillator();
  const gain = ctx.createGain();
  note.frequency.value = hz;
  gain.gain.setValueAtTime(SILENT, start);
  gain.gain.linearRampToValueAtTime(loudness, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(SILENT, start + seconds);
  note.connect(gain).connect(ctx.destination);
  note.start(start);
  note.stop(start + seconds + 0.05);
}

export function playChatSound(level: AlertLevel): void {
  try {
    context ??= new AudioContext();
    const ctx = context;
    // A browser lets a page make sound only once it has been clicked or typed in.
    void ctx
      .resume()
      .then(() => {
        const { whoosh, note, notes } = SOUNDS[level];
        const start = ctx.currentTime + 0.03;
        playWhoosh(ctx, start, whoosh * VOLUME);
        for (const n of notes) playNote(ctx, start + n.at, n, note * VOLUME);
      })
      .catch(() => {});
  } catch {
    // No audio here: the badge still shows the message.
  }
}

let isSoundTab = false;
/** With several Dash tabs open, only one makes the sound. */
export const isTheSoundTab = () => isSoundTab;

/**
 * Stands in line to be the tab that makes the sound, once the browser lets this one: after a click or a
 * key that counts (Cmd in Cmd+Tab does not). A tab without permission must not take the turn, or it
 * would silence the others. The next tab takes over when this one closes.
 */
export function queueForSound(): () => void {
  const stop = new AbortController();
  let queued = false;
  const queue = () => {
    if (queued || stop.signal.aborted) return;
    queued = true;
    unlisten();
    if (!navigator.locks) {
      isSoundTab = true;
      return;
    }
    navigator.locks
      .request("dash-chat-sound", { signal: stop.signal }, () => {
        if (stop.signal.aborted) return;
        isSoundTab = true;
        return new Promise<void>((release) =>
          stop.signal.addEventListener("abort", () => release()),
        );
      })
      .catch(() => {});
  };
  /** The browser starts the audio only when it is allowed; until then this waits. */
  const tryToStart = () => {
    try {
      context ??= new AudioContext();
      const ctx = context;
      void ctx
        .resume()
        .then(() => ctx.state === "running" && queue())
        .catch(() => {});
    } catch {
      // No audio here.
    }
  };
  const unlisten = () => {
    window.removeEventListener("pointerup", tryToStart);
    window.removeEventListener("keydown", tryToStart);
  };
  window.addEventListener("pointerup", tryToStart);
  window.addEventListener("keydown", tryToStart);
  if (navigator.userActivation?.hasBeenActive) tryToStart();
  return () => {
    unlisten();
    isSoundTab = false;
    stop.abort();
  };
}

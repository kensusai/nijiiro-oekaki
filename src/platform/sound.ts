import { Capacitor, registerPlugin } from "@capacitor/core";
import type { MusicId } from "../core/settings";
import { loopTune } from "./music";

/** Every sound effect the app can make. The first six match the drawing tools. */
export type SoundName =
  | "pen"
  | "rainbow"
  | "sparkle"
  | "eraser"
  | "stamp"
  | "bucket"
  | "undo"
  | "redo"
  | "clear"
  | "sculpt"
  | "boing"
  | "pop"
  | "away"
  | "save";

export type SoundPlayer = {
  /** Plays a short effect. Silent when the device is in silent or vibrate mode. */
  play: (sound: SoundName) => void;
  /** Starts a background tune, replacing the current one. Pass null for no music. */
  setMusic: (music: MusicId | null) => void;
};

/** Implemented natively in android/app/src/main/java/.../RingerPlugin.java. */
type RingerPlugin = { isSilent: () => Promise<{ silent: boolean }> };

/** How long a reading of the device's silent switch is trusted. */
const RINGER_FRESH_MS = 3000;
/** Overall loudness; effects are feedback, not music. */
const MASTER_GAIN = 0.5;
/** Music stays well under the effects, so they still stand out. */
const MUSIC_GAIN = 0.16;

type Voice = {
  /** Seconds after the effect starts. */
  at: number;
  seconds: number;
  /** Start and end pitch in hertz; the pitch glides between them. */
  from: number;
  to: number;
  gain: number;
  wave: OscillatorType;
};

const note = (
  at: number,
  seconds: number,
  from: number,
  to: number,
  gain: number,
  wave: OscillatorType = "sine",
): Voice => ({ at, seconds, from, to, gain, wave });

/** Each effect is a few short notes; "noise" adds a breath of hiss for rubbing or sweeping. */
const EFFECTS: Record<SoundName, { voices: Voice[]; noise?: number }> = {
  pen: { voices: [note(0, 0.07, 700, 880, 0.25)] },
  rainbow: {
    voices: [
      note(0, 0.07, 1047, 1047, 0.22, "triangle"),
      note(0.06, 0.07, 1319, 1319, 0.22, "triangle"),
      note(0.12, 0.1, 1568, 1568, 0.22, "triangle"),
    ],
  },
  sparkle: {
    voices: [
      note(0, 0.12, 1760, 1760, 0.2, "triangle"),
      note(0.07, 0.12, 2349, 2349, 0.2, "triangle"),
      note(0.14, 0.2, 2794, 2794, 0.16, "triangle"),
    ],
  },
  eraser: { voices: [], noise: 0.1 },
  stamp: {
    voices: [
      note(0, 0.14, 560, 240, 0.45),
      note(0, 0.03, 1200, 900, 0.15, "square"),
    ],
  },
  bucket: {
    voices: [note(0, 0.1, 320, 260, 0.4), note(0.08, 0.16, 300, 760, 0.4)],
  },
  undo: { voices: [note(0, 0.09, 620, 420, 0.25)] },
  redo: { voices: [note(0, 0.09, 420, 620, 0.25)] },
  clear: { voices: [note(0, 0.22, 700, 220, 0.2)], noise: 0.22 },
  sculpt: {
    voices: [
      note(0, 0.12, 523, 523, 0.3, "triangle"),
      note(0.09, 0.12, 659, 659, 0.3, "triangle"),
      note(0.18, 0.12, 784, 784, 0.3, "triangle"),
      note(0.27, 0.32, 1047, 1047, 0.32, "triangle"),
      note(0.27, 0.32, 2093, 2093, 0.1),
    ],
  },
  boing: {
    voices: [
      note(0, 0.09, 260, 640, 0.4, "triangle"),
      note(0.09, 0.14, 640, 380, 0.3, "triangle"),
    ],
  },
  pop: { voices: [note(0, 0.08, 420, 900, 0.35)] },
  away: { voices: [note(0, 0.1, 820, 380, 0.3)] },
  save: {
    voices: [
      note(0, 0.14, 784, 784, 0.3, "triangle"),
      note(0.12, 0.34, 1047, 1047, 0.32, "triangle"),
    ],
  },
};

/**
 * Sound effects made with Web Audio, so the app ships no sound files.
 * Web audio counts as media on Android and would ignore silent mode, so the device's ringer
 * setting is asked for natively and respected here.
 */
export function createSoundPlayer(): SoundPlayer {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let hiss: AudioBuffer | null = null;

  const ringer = Capacitor.isNativePlatform()
    ? registerPlugin<RingerPlugin>("Ringer")
    : null;
  let silent = false;
  let ringerReadAt = 0;
  const readRinger = () => {
    if (!ringer) return;
    ringerReadAt = performance.now();
    ringer.isSilent().then(
      (result) => {
        silent = result.silent;
      },
      () => {
        // Without an answer (for example on iOS, where the system mutes for us), keep playing.
        silent = false;
      },
    );
  };
  readRinger();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") readRinger();
  });

  const refreshRinger = () => {
    if (ringer && performance.now() - ringerReadAt > RINGER_FRESH_MS) {
      readRinger();
    }
  };

  /** The audio output, made on first use. Browsers keep it suspended until the first touch. */
  const output = (): { context: AudioContext; master: GainNode } => {
    if (!context || !master) {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(context.destination);
    }
    if (context.state === "suspended") void context.resume();
    return { context, master };
  };

  let stopMusic: (() => void) | null = null;
  let musicBus: GainNode | null = null;
  const setMusic = (music: MusicId | null) => {
    stopMusic?.();
    stopMusic = null;
    // Cut the notes of the old tune that are still ringing.
    musicBus?.disconnect();
    musicBus = null;
    if (music === null) return;
    try {
      const { context, master } = output();
      const bus = context.createGain();
      bus.gain.value = MUSIC_GAIN / MASTER_GAIN;
      bus.connect(master);
      musicBus = bus;
      stopMusic = loopTune(context, bus, music, () => {
        refreshRinger();
        return !silent && document.visibilityState === "visible";
      });
    } catch {
      // No music is better than an app that stops working.
    }
  };
  // A tune chosen on an earlier day starts with the first touch, when audio is allowed to run.
  document.addEventListener("pointerdown", () => {
    if (stopMusic && context?.state === "suspended") void context.resume();
  });

  const play = (sound: SoundName) => {
    refreshRinger();
    if (silent) return;
    try {
      const { context, master } = output();
      const start = context.currentTime + 0.005;
      const effect = EFFECTS[sound];

      for (const voice of effect.voices) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        const begin = start + voice.at;
        const end = begin + voice.seconds;
        oscillator.type = voice.wave;
        oscillator.frequency.setValueAtTime(voice.from, begin);
        oscillator.frequency.exponentialRampToValueAtTime(voice.to, end);
        // A fast attack and a smooth fall, so notes neither click nor drone.
        envelope.gain.setValueAtTime(0.0001, begin);
        envelope.gain.exponentialRampToValueAtTime(voice.gain, begin + 0.008);
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        oscillator.connect(envelope).connect(master);
        oscillator.start(begin);
        oscillator.stop(end + 0.02);
      }

      if (effect.noise) {
        if (!hiss) {
          hiss = context.createBuffer(
            1,
            context.sampleRate / 2,
            context.sampleRate,
          );
          const samples = hiss.getChannelData(0);
          for (let k = 0; k < samples.length; k++) {
            samples[k] = Math.random() * 2 - 1;
          }
        }
        const source = context.createBufferSource();
        source.buffer = hiss;
        const filter = context.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 2600;
        const envelope = context.createGain();
        envelope.gain.setValueAtTime(0.0001, start);
        envelope.gain.exponentialRampToValueAtTime(0.22, start + 0.015);
        envelope.gain.exponentialRampToValueAtTime(
          0.0001,
          start + effect.noise,
        );
        source.connect(filter).connect(envelope).connect(master);
        source.start(start);
        source.stop(start + effect.noise + 0.02);
      }
    } catch {
      // A sound that cannot play must never get in the way of drawing.
    }
  };

  return { play, setMusic };
}

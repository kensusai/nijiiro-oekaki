import type { MusicId } from "../core/settings";

/**
 * One line of a tune. For "tone" lines each step holds a note (MIDI number) or a rest (null).
 * For drum lines any number means a hit.
 */
type Part = {
  kind?: "tone" | "kick" | "snare" | "hat";
  notes: readonly (number | null)[];
  /** Tone lines only. */
  wave?: OscillatorType;
  gain: number;
  /** Tone lines only: how long each note rings, in steps. */
  length?: number;
  /** Tone lines only: adds a quieter copy an octave up, as a share of `gain`. It makes the line sparkle. */
  shine?: number;
  /** Tone lines only: softens a buzzy wave by cutting what lies above this pitch (hertz). */
  soften?: number;
};

type Tune = {
  /** Seconds per step (an eighth note). */
  step: number;
  /**
   * Delays every second step by this share of a step, so pairs of notes go long-short
   * ("swing"). 0 plays them evenly.
   */
  swing?: number;
  parts: readonly Part[];
};

const _ = null;
const x = 1;

/** Short original loops in three clearly different styles. */
const TUNES: Record<MusicId, Tune> = {
  // In the manner of a baroque minuet: three beats to the bar, eight bars, in G.
  // A music-box melody over an "oom-pah-pah" accompaniment.
  classic: {
    step: 60 / 116 / 2,
    parts: [
      {
        wave: "triangle",
        gain: 0.5,
        length: 1.7,
        shine: 0.4,
        notes: [
          79,
          _,
          74,
          71,
          74,
          79,
          78,
          _,
          74,
          72,
          74,
          78,
          76,
          _,
          79,
          76,
          72,
          76,
          74,
          72,
          71,
          69,
          67,
          _,
          76,
          _,
          72,
          67,
          72,
          76,
          74,
          _,
          71,
          67,
          71,
          74,
          72,
          _,
          69,
          74,
          72,
          69,
          67,
          _,
          71,
          74,
          79,
          _,
        ],
      },
      {
        wave: "triangle",
        gain: 0.2,
        length: 1.2,
        notes: [
          _,
          _,
          62,
          _,
          62,
          _,
          _,
          _,
          60,
          _,
          60,
          _,
          _,
          _,
          59,
          _,
          59,
          _,
          _,
          _,
          57,
          _,
          60,
          _,
          _,
          _,
          60,
          _,
          60,
          _,
          _,
          _,
          62,
          _,
          62,
          _,
          _,
          _,
          60,
          _,
          57,
          _,
          _,
          _,
          59,
          _,
          _,
          _,
        ],
      },
      {
        wave: "sine",
        gain: 0.5,
        length: 2.4,
        notes: [
          55,
          _,
          _,
          _,
          _,
          _,
          50,
          _,
          _,
          _,
          _,
          _,
          52,
          _,
          _,
          _,
          _,
          _,
          50,
          _,
          _,
          _,
          _,
          _,
          48,
          _,
          _,
          _,
          _,
          _,
          47,
          _,
          _,
          _,
          _,
          _,
          45,
          _,
          _,
          50,
          _,
          _,
          55,
          _,
          _,
          _,
          _,
          _,
        ],
      },
    ],
  },
  // Rock, in A: chugging two-note chords, a bold lead, and a drum kit.
  rock: {
    step: 60 / 132 / 2,
    parts: [
      {
        wave: "sawtooth",
        gain: 0.26,
        length: 1.3,
        soften: 2600,
        notes: [
          69,
          _,
          73,
          76,
          _,
          76,
          73,
          _,
          74,
          _,
          78,
          81,
          _,
          78,
          74,
          _,
          76,
          _,
          80,
          83,
          _,
          80,
          76,
          _,
          81,
          80,
          76,
          73,
          69,
          _,
          _,
          _,
        ],
      },
      {
        wave: "square",
        gain: 0.13,
        length: 0.8,
        soften: 1800,
        notes: [
          57,
          57,
          _,
          57,
          57,
          _,
          57,
          57,
          62,
          62,
          _,
          62,
          62,
          _,
          62,
          62,
          64,
          64,
          _,
          64,
          64,
          _,
          64,
          64,
          57,
          57,
          _,
          57,
          57,
          _,
          57,
          _,
        ],
      },
      {
        wave: "square",
        gain: 0.11,
        length: 0.8,
        soften: 1800,
        notes: [
          64,
          64,
          _,
          64,
          64,
          _,
          64,
          64,
          69,
          69,
          _,
          69,
          69,
          _,
          69,
          69,
          71,
          71,
          _,
          71,
          71,
          _,
          71,
          71,
          64,
          64,
          _,
          64,
          64,
          _,
          64,
          _,
        ],
      },
      {
        wave: "triangle",
        gain: 0.55,
        length: 1.6,
        notes: [
          45,
          _,
          45,
          _,
          45,
          _,
          45,
          _,
          50,
          _,
          50,
          _,
          50,
          _,
          50,
          _,
          52,
          _,
          52,
          _,
          52,
          _,
          52,
          _,
          45,
          _,
          45,
          _,
          45,
          _,
          52,
          _,
        ],
      },
      {
        kind: "kick",
        gain: 0.9,
        notes: [
          x,
          _,
          _,
          _,
          x,
          x,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          x,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          x,
          _,
          _,
          x,
          _,
          _,
          x,
          x,
          _,
          _,
          _,
        ],
      },
      {
        kind: "snare",
        gain: 0.5,
        notes: [
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          x,
        ],
      },
      {
        kind: "hat",
        gain: 0.16,
        notes: [
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
          x,
        ],
      },
    ],
  },
  // Jazz, in C: swung notes, a walking bass, soft chords off the beat, and a ride cymbal.
  jazz: {
    step: 60 / 120 / 2,
    swing: 0.34,
    parts: [
      {
        wave: "sine",
        gain: 0.42,
        length: 1.5,
        shine: 0.25,
        notes: [
          77,
          _,
          81,
          84,
          _,
          81,
          _,
          79,
          77,
          _,
          74,
          71,
          _,
          74,
          77,
          _,
          76,
          _,
          79,
          83,
          _,
          79,
          76,
          _,
          73,
          _,
          76,
          79,
          _,
          81,
          _,
          _,
        ],
      },
      {
        wave: "triangle",
        gain: 0.13,
        length: 0.9,
        notes: [
          _,
          _,
          _,
          65,
          _,
          _,
          65,
          _,
          _,
          _,
          _,
          65,
          _,
          _,
          65,
          _,
          _,
          _,
          _,
          64,
          _,
          _,
          64,
          _,
          _,
          _,
          _,
          67,
          _,
          _,
          67,
          _,
        ],
      },
      {
        wave: "triangle",
        gain: 0.13,
        length: 0.9,
        notes: [
          _,
          _,
          _,
          72,
          _,
          _,
          72,
          _,
          _,
          _,
          _,
          71,
          _,
          _,
          71,
          _,
          _,
          _,
          _,
          71,
          _,
          _,
          71,
          _,
          _,
          _,
          _,
          73,
          _,
          _,
          73,
          _,
        ],
      },
      {
        wave: "sine",
        gain: 0.55,
        length: 1.8,
        notes: [
          50,
          _,
          53,
          _,
          57,
          _,
          60,
          _,
          55,
          _,
          59,
          _,
          62,
          _,
          61,
          _,
          60,
          _,
          64,
          _,
          67,
          _,
          69,
          _,
          57,
          _,
          61,
          _,
          64,
          _,
          55,
          _,
        ],
      },
      {
        kind: "hat",
        gain: 0.14,
        notes: [
          x,
          _,
          x,
          x,
          x,
          _,
          x,
          x,
          x,
          _,
          x,
          x,
          x,
          _,
          x,
          x,
          x,
          _,
          x,
          x,
          x,
          _,
          x,
          x,
          x,
          _,
          x,
          x,
          x,
          _,
          x,
          x,
        ],
      },
      {
        kind: "kick",
        gain: 0.3,
        notes: [
          x,
          _,
          _,
          _,
          _,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          _,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          _,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          _,
          _,
          _,
          _,
        ],
      },
      {
        kind: "snare",
        gain: 0.1,
        notes: [
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
          _,
          _,
          x,
          _,
        ],
      },
    ],
  },
};

/** How far ahead notes are handed to the audio clock, and how often that is topped up. */
const LOOKAHEAD_SECONDS = 0.35;
const TICK_MS = 100;

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Plays a tune in a loop into `output` until the returned function is called.
 * @param mayPlay Asked on every tick; while it answers false the tune pauses.
 */
export function loopTune(
  context: AudioContext,
  output: AudioNode,
  id: MusicId,
  mayPlay: () => boolean,
): () => void {
  const tune = TUNES[id];
  const steps = tune.parts[0]?.notes.length ?? 0;
  let step = 0;
  let nextAt = 0;

  // Half a second of hiss, the raw material of the snare and the cymbals.
  const hiss = context.createBuffer(
    1,
    context.sampleRate / 2,
    context.sampleRate,
  );
  const samples = hiss.getChannelData(0);
  for (let k = 0; k < samples.length; k++) samples[k] = Math.random() * 2 - 1;

  /** A burst of filtered hiss that dies away. */
  const burst = (
    at: number,
    seconds: number,
    gain: number,
    filter: BiquadFilterType,
    hertz: number,
  ) => {
    const source = context.createBufferSource();
    source.buffer = hiss;
    const shape = context.createBiquadFilter();
    shape.type = filter;
    shape.frequency.value = hertz;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(gain, at);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    source.connect(shape).connect(envelope).connect(output);
    source.start(at);
    source.stop(at + seconds + 0.02);
  };

  /** A tone that may slide in pitch and dies away. */
  const tone = (
    at: number,
    seconds: number,
    wave: OscillatorType,
    from: number,
    to: number,
    gain: number,
    soften?: number,
  ) => {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, at);
    if (to !== from) {
      oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
    }
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(gain, at + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    if (soften) {
      const shape = context.createBiquadFilter();
      shape.type = "lowpass";
      shape.frequency.value = soften;
      oscillator.connect(shape).connect(envelope).connect(output);
    } else {
      oscillator.connect(envelope).connect(output);
    }
    oscillator.start(at);
    oscillator.stop(at + seconds + 0.02);
  };

  const play = (part: Part, value: number, at: number) => {
    if (part.kind === "kick") {
      tone(at, 0.14, "sine", 150, 48, part.gain);
    } else if (part.kind === "snare") {
      burst(at, 0.13, part.gain, "bandpass", 1900);
      tone(at, 0.08, "triangle", 190, 150, part.gain * 0.5);
    } else if (part.kind === "hat") {
      burst(at, 0.045, part.gain, "highpass", 7000);
    } else {
      const seconds = (part.length ?? 1) * tune.step;
      const wave = part.wave ?? "sine";
      tone(
        at,
        seconds,
        wave,
        frequency(value),
        frequency(value),
        part.gain,
        part.soften,
      );
      if (part.shine) {
        const octave = frequency(value + 12);
        tone(
          at,
          seconds,
          wave,
          octave,
          octave,
          part.gain * part.shine,
          part.soften,
        );
      }
    }
  };

  const tick = () => {
    if (!mayPlay() || context.state !== "running") {
      // Start again on the beat after a pause instead of rushing to catch up.
      nextAt = 0;
      return;
    }
    if (nextAt < context.currentTime) nextAt = context.currentTime + 0.05;
    while (nextAt < context.currentTime + LOOKAHEAD_SECONDS) {
      // With swing, the second step of each pair arrives late.
      const at = nextAt + (step % 2 === 1 ? (tune.swing ?? 0) * tune.step : 0);
      for (const part of tune.parts) {
        const value = part.notes[step];
        if (value === null || value === undefined) continue;
        play(part, value, at);
      }
      step = (step + 1) % steps;
      nextAt += tune.step;
    }
  };

  const timer = window.setInterval(tick, TICK_MS);
  tick();
  return () => window.clearInterval(timer);
}

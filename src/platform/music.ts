import type { MusicId } from "../core/settings";

/** One line of a tune: a note (MIDI number) or a rest (null) for each step. */
type Part = {
  notes: readonly (number | null)[];
  wave: OscillatorType;
  gain: number;
  /** How long each note rings, in steps. */
  length: number;
};

type Tune = {
  /** Seconds per step (an eighth note). */
  step: number;
  parts: readonly Part[];
};

const _ = null;

/** Short original loops of four bars, eight steps to the bar. */
const TUNES: Record<MusicId, Tune> = {
  // Unhurried, in C: a singing line over a rocking accompaniment.
  calm: {
    step: 60 / 84 / 2,
    parts: [
      {
        wave: "triangle",
        gain: 0.5,
        length: 2.4,
        notes: [
          76,
          _,
          79,
          _,
          81,
          _,
          79,
          _,
          76,
          _,
          74,
          _,
          72,
          _,
          _,
          _,
          74,
          _,
          76,
          _,
          79,
          _,
          76,
          _,
          74,
          _,
          72,
          _,
          74,
          _,
          _,
          _,
        ],
      },
      {
        wave: "sine",
        gain: 0.28,
        length: 1.2,
        notes: [
          _,
          64,
          _,
          67,
          _,
          64,
          _,
          67,
          _,
          60,
          _,
          64,
          _,
          60,
          _,
          64,
          _,
          60,
          _,
          65,
          _,
          60,
          _,
          65,
          _,
          59,
          _,
          62,
          _,
          59,
          _,
          62,
        ],
      },
      {
        wave: "sine",
        gain: 0.55,
        length: 3.5,
        notes: [
          48,
          _,
          _,
          _,
          55,
          _,
          _,
          _,
          45,
          _,
          _,
          _,
          52,
          _,
          _,
          _,
          41,
          _,
          _,
          _,
          48,
          _,
          _,
          _,
          43,
          _,
          _,
          _,
          50,
          _,
          _,
          _,
        ],
      },
    ],
  },
  // Skipping along, in G: a busy tune over a bass that hops between two notes.
  bouncy: {
    step: 60 / 126 / 2,
    parts: [
      {
        wave: "triangle",
        gain: 0.45,
        length: 1.1,
        notes: [
          79,
          83,
          86,
          83,
          79,
          _,
          81,
          _,
          83,
          _,
          81,
          79,
          76,
          _,
          74,
          _,
          76,
          79,
          81,
          79,
          76,
          _,
          79,
          _,
          81,
          _,
          83,
          81,
          79,
          _,
          _,
          _,
        ],
      },
      {
        wave: "sine",
        gain: 0.5,
        length: 1.4,
        notes: [
          43,
          _,
          50,
          _,
          43,
          _,
          50,
          _,
          40,
          _,
          47,
          _,
          40,
          _,
          47,
          _,
          48,
          _,
          43,
          _,
          48,
          _,
          43,
          _,
          50,
          _,
          45,
          _,
          50,
          _,
          45,
          _,
        ],
      },
    ],
  },
  // Slow and floating, in F: bell notes far apart over a rippling middle.
  dreamy: {
    step: 60 / 66 / 2,
    parts: [
      {
        wave: "sine",
        gain: 0.42,
        length: 5,
        notes: [
          84,
          _,
          _,
          81,
          _,
          _,
          77,
          _,
          86,
          _,
          _,
          81,
          _,
          _,
          77,
          _,
          82,
          _,
          _,
          77,
          _,
          _,
          74,
          _,
          84,
          _,
          _,
          79,
          _,
          _,
          76,
          _,
        ],
      },
      {
        wave: "triangle",
        gain: 0.2,
        length: 1.6,
        notes: [
          65, 69, 72, 69, 65, 69, 72, 69, 62, 65, 69, 65, 62, 65, 69, 65, 58,
          62, 65, 62, 58, 62, 65, 62, 60, 64, 67, 64, 60, 64, 67, 64,
        ],
      },
      {
        wave: "sine",
        gain: 0.5,
        length: 7.5,
        notes: [
          41,
          _,
          _,
          _,
          _,
          _,
          _,
          _,
          38,
          _,
          _,
          _,
          _,
          _,
          _,
          _,
          34,
          _,
          _,
          _,
          _,
          _,
          _,
          _,
          36,
          _,
          _,
          _,
          _,
          _,
          _,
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

  const tick = () => {
    if (!mayPlay() || context.state !== "running") {
      // Start again on the beat after a pause instead of rushing to catch up.
      nextAt = 0;
      return;
    }
    if (nextAt < context.currentTime) nextAt = context.currentTime + 0.05;
    while (nextAt < context.currentTime + LOOKAHEAD_SECONDS) {
      for (const part of tune.parts) {
        const midi = part.notes[step];
        if (midi === null || midi === undefined) continue;
        const end = nextAt + part.length * tune.step;
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = part.wave;
        oscillator.frequency.value = frequency(midi);
        envelope.gain.setValueAtTime(0.0001, nextAt);
        envelope.gain.exponentialRampToValueAtTime(part.gain, nextAt + 0.02);
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        oscillator.connect(envelope).connect(output);
        oscillator.start(nextAt);
        oscillator.stop(end + 0.02);
      }
      step = (step + 1) % steps;
      nextAt += tune.step;
    }
  };

  const timer = window.setInterval(tick, TICK_MS);
  tick();
  return () => window.clearInterval(timer);
}

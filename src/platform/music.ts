import type { MusicId } from "../core/settings";

/** One line of a tune: a note (MIDI number) or a rest (null) for each step. */
type Part = {
  notes: readonly (number | null)[];
  wave: OscillatorType;
  gain: number;
  /** How long each note rings, in steps. */
  length: number;
  /** Adds a quieter copy an octave up, as a share of `gain`. It makes the line sparkle. */
  shine?: number;
};

type Tune = {
  /** Seconds per step (an eighth note). */
  step: number;
  parts: readonly Part[];
};

const _ = null;

/** Short original loops of four bars, eight steps to the bar. All stay in bright major chords. */
const TUNES: Record<MusicId, Tune> = {
  // Easy-going, in C: a tune that climbs and comes back over a rocking accompaniment.
  calm: {
    step: 60 / 104 / 2,
    parts: [
      {
        wave: "triangle",
        gain: 0.5,
        length: 2.2,
        shine: 0.3,
        notes: [
          76,
          _,
          79,
          _,
          84,
          _,
          79,
          _,
          81,
          _,
          84,
          _,
          81,
          _,
          77,
          _,
          79,
          _,
          83,
          _,
          86,
          _,
          83,
          _,
          84,
          _,
          79,
          _,
          84,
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
          65,
          _,
          69,
          _,
          65,
          _,
          69,
          _,
          67,
          _,
          71,
          _,
          67,
          _,
          71,
          _,
          64,
          _,
          67,
          _,
          64,
          _,
          67,
        ],
      },
      {
        wave: "sine",
        gain: 0.5,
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
          48,
          _,
          _,
          _,
          55,
          _,
          _,
          _,
        ],
      },
    ],
  },
  // Skipping along, in G: a busy tune, a hopping bass, and little chirps off the beat.
  bouncy: {
    step: 60 / 138 / 2,
    parts: [
      {
        wave: "triangle",
        gain: 0.45,
        length: 1.1,
        shine: 0.3,
        notes: [
          79,
          83,
          86,
          83,
          79,
          _,
          83,
          _,
          84,
          _,
          88,
          84,
          79,
          _,
          76,
          _,
          79,
          83,
          86,
          83,
          91,
          _,
          86,
          _,
          86,
          _,
          81,
          78,
          79,
          _,
          _,
          _,
        ],
      },
      {
        wave: "square",
        gain: 0.07,
        length: 0.5,
        notes: [
          _,
          71,
          _,
          71,
          _,
          71,
          _,
          71,
          _,
          72,
          _,
          72,
          _,
          72,
          _,
          72,
          _,
          71,
          _,
          71,
          _,
          71,
          _,
          71,
          _,
          69,
          _,
          69,
          _,
          69,
          _,
          69,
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
          48,
          _,
          55,
          _,
          48,
          _,
          55,
          _,
          43,
          _,
          50,
          _,
          43,
          _,
          50,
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
  // Floating but sunny, in F: bell notes that rise at the end over a rippling middle.
  dreamy: {
    step: 60 / 88 / 2,
    parts: [
      {
        wave: "triangle",
        gain: 0.42,
        length: 4,
        shine: 0.4,
        notes: [
          84,
          _,
          _,
          81,
          _,
          _,
          77,
          _,
          88,
          _,
          _,
          84,
          _,
          _,
          79,
          _,
          86,
          _,
          _,
          82,
          _,
          _,
          77,
          _,
          84,
          _,
          _,
          88,
          _,
          _,
          91,
          _,
        ],
      },
      {
        wave: "triangle",
        gain: 0.2,
        length: 1.6,
        notes: [
          65, 69, 72, 69, 65, 69, 72, 69, 64, 67, 72, 67, 64, 67, 72, 67, 62,
          65, 70, 65, 62, 65, 70, 65, 64, 67, 72, 67, 64, 67, 72, 67,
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
          48,
          _,
          _,
          _,
          _,
          _,
          _,
          _,
          46,
          _,
          _,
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
        const layers = part.shine
          ? [
              { hertz: frequency(midi), gain: part.gain },
              { hertz: frequency(midi + 12), gain: part.gain * part.shine },
            ]
          : [{ hertz: frequency(midi), gain: part.gain }];
        for (const layer of layers) {
          const oscillator = context.createOscillator();
          const envelope = context.createGain();
          oscillator.type = part.wave;
          oscillator.frequency.value = layer.hertz;
          envelope.gain.setValueAtTime(0.0001, nextAt);
          envelope.gain.exponentialRampToValueAtTime(layer.gain, nextAt + 0.02);
          envelope.gain.exponentialRampToValueAtTime(0.0001, end);
          oscillator.connect(envelope).connect(output);
          oscillator.start(nextAt);
          oscillator.stop(end + 0.02);
        }
      }
      step = (step + 1) % steps;
      nextAt += tune.step;
    }
  };

  const timer = window.setInterval(tick, TICK_MS);
  tick();
  return () => window.clearInterval(timer);
}

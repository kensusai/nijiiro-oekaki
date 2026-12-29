import type { Object3D } from "three";

/** What a tapped solid can do, and for how long (seconds). */
const REACTIONS = [
  { kind: "hop", seconds: 0.55 },
  { kind: "wobble", seconds: 0.75 },
  { kind: "spin", seconds: 0.65 },
] as const;

export type Reaction = {
  kind: (typeof REACTIONS)[number]["kind"];
  seconds: number;
  /** When it began, in the clock of `performance.now()`. */
  start: number;
};

/**
 * Picks the reaction for the `count`-th tap. They cycle, so every tap feels different but none
 * is skipped.
 */
export function startReaction(count: number, now: number): Reaction {
  const next = REACTIONS[
    count % REACTIONS.length
  ] as (typeof REACTIONS)[number];
  return { ...next, start: now };
}

/**
 * Poses `actor` for this frame. Without a reaction the actor rests.
 * @returns false once the reaction has finished.
 */
export function poseReaction(
  actor: Object3D,
  reaction: Reaction | null,
  now: number,
): boolean {
  actor.position.set(0, 0, 0);
  actor.rotation.set(0, 0, 0);
  actor.scale.setScalar(1);
  if (!reaction) return false;
  const p = (now - reaction.start) / (reaction.seconds * 1000);
  if (p >= 1) return false;
  if (reaction.kind === "hop") {
    // Up and down once, squashing a little at take-off and landing.
    const lift = Math.sin(Math.PI * p);
    actor.position.y = lift * 0.75;
    actor.scale.set(
      1 - 0.12 * (1 - lift),
      1 + 0.16 * (1 - lift) * Math.sin(Math.PI * p * 2),
      1,
    );
  } else if (reaction.kind === "wobble") {
    actor.rotation.z = Math.sin(p * Math.PI * 6) * 0.38 * (1 - p);
  } else {
    const eased = 1 - (1 - p) ** 3;
    actor.rotation.y = eased * Math.PI * 2;
  }
  return true;
}

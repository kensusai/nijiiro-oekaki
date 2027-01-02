/**
 * What the solids in the plaza do together (REQ-073):
 * - "ring": they gather in a ring, join hands and go round once, then walk home.
 * - "wave": they hop one after another, from left to right, twice.
 * - "jump": they all hop together three times and spin on the last hop.
 */
export const GROUP_ACTS = ["ring", "wave", "jump"] as const;

export type GroupAct = (typeof GROUP_ACTS)[number];

/** How long each act takes, in seconds. */
export const ACT_SECONDS: Record<GroupAct, number> = {
  ring: 6.5,
  wave: 3.2,
  jump: 2.8,
};

/** A position on the floor, in the stage's own units. */
export type Spot = { x: number; z: number };

/** Where the ring stands, and how far it reaches sideways (`radiusX`) and in depth (`radiusZ`). */
export type RingRoom = { centre: Spot; radiusX: number; radiusZ: number };

/** One solid at one moment of an act. */
export type ActPose = {
  x: number;
  z: number;
  /** Height above the floor. */
  lift: number;
  /** Turn around the upright axis, in radians. */
  turn: number;
  /** 0 to 1: how far the hands are joined (the ribbon between neighbours). */
  joined: number;
};

/**
 * Picks the act for the `count`-th time. They take turns; a solid on its own skips the ring,
 * which needs someone to hold hands with.
 */
export function groupActAt(count: number, solids: number): GroupAct {
  const acts =
    solids < 2 ? GROUP_ACTS.filter((act) => act !== "ring") : GROUP_ACTS;
  return acts[count % acts.length] as GroupAct;
}

/**
 * The places in the ring, as indexes into `homes`: neighbours on the floor become neighbours
 * in the ring, so nobody has to cross the ring to reach a place.
 */
export function ringOrder(homes: readonly Spot[], centre: Spot): number[] {
  const angle = (spot: Spot) =>
    Math.atan2(spot.x - centre.x, spot.z - centre.z);
  return homes
    .map((home, index) => ({ index, angle: angle(home) }))
    .sort((a, b) => a.angle - b.angle || a.index - b.index)
    .map((each) => each.index);
}

/** The order of the wave, as indexes into `homes`: from left to right. */
export function waveOrder(homes: readonly Spot[]): number[] {
  return homes
    .map((home, index) => ({ index, x: home.x }))
    .sort((a, b) => a.x - b.x || a.index - b.index)
    .map((each) => each.index);
}

/** Seen from the camera, depth looks shorter than width; a ring this much flatter reads as round. */
const RING_DEPTH = 0.7;

/**
 * A ring just big enough for the solids, inside the floor. `roomX` and `roomZ` are how far the
 * floor reaches from the centre, sideways and in depth. On a narrow floor (a phone held
 * upright) the ring cannot be wide, so it is made deep instead, to keep the solids apart.
 */
export function ringRoom(
  solids: number,
  centre: Spot,
  roomX: number,
  roomZ: number,
): RingRoom {
  const wanted = Math.max(1.3, 0.5 * solids);
  const radiusX = Math.min(roomX, wanted);
  return {
    centre,
    radiusX,
    radiusZ: Math.min(roomZ, radiusX < wanted ? wanted : wanted * RING_DEPTH),
  };
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** Eases in and out between 0 and 1. */
const smooth = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
/** One hop: up and down again while `p` goes from 0 to 1, and on the floor outside that. */
const hop = (p: number) => (p > 0 && p < 1 ? Math.sin(Math.PI * p) : 0);

const RING_WALK_SECONDS = 0.9;
const WAVE_DELAY_SECONDS = 0.16;
const WAVE_HOP_SECONDS = 0.5;
const WAVE_SECOND_ROUND = 1.45;
const JUMP_EVERY_SECONDS = 0.7;
const JUMP_HOP_SECONDS = 0.55;

/**
 * Where one solid is `seconds` into an act. `slot` is its place in the act's order (see
 * `ringOrder` and `waveOrder`) out of `solids`; `home` is where it stands at rest.
 * Before and after the act the solid is at home, on the floor.
 */
export function poseAct(
  act: GroupAct,
  seconds: number,
  slot: number,
  solids: number,
  home: Spot,
  ring: RingRoom,
): ActPose {
  const rest: ActPose = { x: home.x, z: home.z, lift: 0, turn: 0, joined: 0 };
  const total = ACT_SECONDS[act];
  if (seconds <= 0 || seconds >= total) return rest;

  if (act === "wave") {
    const t = seconds - slot * WAVE_DELAY_SECONDS;
    return {
      ...rest,
      lift:
        0.8 *
        (hop(t / WAVE_HOP_SECONDS) +
          hop((t - WAVE_SECOND_ROUND) / WAVE_HOP_SECONDS)),
    };
  }

  if (act === "jump") {
    const last = 2 * JUMP_EVERY_SECONDS;
    return {
      ...rest,
      lift:
        0.6 * hop(seconds / JUMP_HOP_SECONDS) +
        0.6 * hop((seconds - JUMP_EVERY_SECONDS) / JUMP_HOP_SECONDS) +
        1.0 * hop((seconds - last) / (total - last)),
      turn: smooth((seconds - last) / (total - last)) * Math.PI * 2,
    };
  }

  // The ring: walk in, go round once, walk home.
  const round = total - 2 * RING_WALK_SECONDS;
  const inRing = Math.min(
    smooth(seconds / RING_WALK_SECONDS),
    smooth((total - seconds) / RING_WALK_SECONDS),
  );
  const going = clamp01((seconds - RING_WALK_SECONDS) / round);
  // Places start where `ringOrder` found the solids, so the walk in is short.
  const angle =
    -Math.PI +
    ((slot + 0.5) / solids) * Math.PI * 2 +
    smooth(going) * Math.PI * 2;
  const spot = {
    x: ring.centre.x + Math.sin(angle) * ring.radiusX,
    z: ring.centre.z + Math.cos(angle) * ring.radiusZ,
  };
  return {
    x: home.x + (spot.x - home.x) * inRing,
    z: home.z + (spot.z - home.z) * inRing,
    // Little skips while going round.
    lift:
      going > 0 && going < 1
        ? 0.16 * Math.abs(Math.sin(going * Math.PI * 8))
        : 0,
    turn: 0,
    joined: smooth((inRing - 0.85) / 0.15),
  };
}

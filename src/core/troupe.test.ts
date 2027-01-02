import { expect, test } from "vitest";
import {
  ACT_SECONDS,
  GROUP_ACTS,
  groupActAt,
  poseAct,
  ringOrder,
  ringRoom,
  waveOrder,
} from "./troupe";

const ROOM = { centre: { x: 0, z: 0 }, radiusX: 2, radiusZ: 1.4 };
const HOMES = [
  { x: -3, z: 1 },
  { x: 2, z: -1 },
  { x: 0.5, z: 2 },
];

test("the acts take turns, and a lone solid skips the ring", () => {
  expect([0, 1, 2, 3].map((count) => groupActAt(count, 3))).toEqual([
    "ring",
    "wave",
    "jump",
    "ring",
  ]);
  expect([0, 1, 2].map((count) => groupActAt(count, 1))).toEqual([
    "wave",
    "jump",
    "wave",
  ]);
});

test("every solid is at home on the floor before and after every act", () => {
  for (const act of GROUP_ACTS) {
    for (const seconds of [-1, 0, ACT_SECONDS[act], ACT_SECONDS[act] + 1]) {
      HOMES.forEach((home, slot) => {
        expect(poseAct(act, seconds, slot, HOMES.length, home, ROOM)).toEqual({
          x: home.x,
          z: home.z,
          lift: 0,
          turn: 0,
          joined: 0,
        });
      });
    }
  }
});

test("no act ever puts a solid under the floor or leaves it far from the floor", () => {
  for (const act of GROUP_ACTS) {
    for (let seconds = 0; seconds <= ACT_SECONDS[act]; seconds += 0.05) {
      HOMES.forEach((home, slot) => {
        const pose = poseAct(act, seconds, slot, HOMES.length, home, ROOM);
        expect(pose.lift).toBeGreaterThanOrEqual(0);
        expect(pose.lift).toBeLessThanOrEqual(1.01);
        expect(pose.joined).toBeGreaterThanOrEqual(0);
        expect(pose.joined).toBeLessThanOrEqual(1);
      });
    }
  }
});

test("in the ring the solids stand evenly around the middle with hands joined", () => {
  const middle = ACT_SECONDS.ring / 2;
  const poses = HOMES.map((home, slot) =>
    poseAct("ring", middle, slot, HOMES.length, home, ROOM),
  );
  for (const pose of poses) {
    expect(pose.joined).toBe(1);
    expect(Math.abs(pose.x)).toBeLessThanOrEqual(ROOM.radiusX + 1e-9);
    expect(Math.abs(pose.z)).toBeLessThanOrEqual(ROOM.radiusZ + 1e-9);
  }
  // Evenly spread: the places add up to the middle of the ring.
  expect(poses.reduce((sum, pose) => sum + pose.x, 0)).toBeCloseTo(0);
  expect(poses.reduce((sum, pose) => sum + pose.z, 0)).toBeCloseTo(0);
});

test("the ring moves: a solid is somewhere else a second later", () => {
  const at = (seconds: number) =>
    poseAct("ring", seconds, 0, 3, HOMES[0] as (typeof HOMES)[number], ROOM);
  expect(Math.hypot(at(3).x - at(2).x, at(3).z - at(2).z)).toBeGreaterThan(0.3);
});

test("the wave starts at the left and reaches the right later", () => {
  const early = 0.2;
  const first = poseAct("wave", early, 0, 3, HOMES[0] as never, ROOM);
  const last = poseAct("wave", early, 2, 3, HOMES[1] as never, ROOM);
  expect(first.lift).toBeGreaterThan(0);
  expect(last.lift).toBe(0);
  expect(waveOrder(HOMES)).toEqual([0, 2, 1]);
});

test("in the jump everyone is in the air together and spins once at the end", () => {
  const poses = HOMES.map((home, slot) =>
    poseAct("jump", 0.25, slot, HOMES.length, home, ROOM),
  );
  expect(new Set(poses.map((pose) => pose.lift)).size).toBe(1);
  expect(poses[0]?.lift).toBeGreaterThan(0.3);
  const nearEnd = poseAct(
    "jump",
    ACT_SECONDS.jump - 0.01,
    0,
    3,
    HOMES[0] as never,
    ROOM,
  );
  expect(nearEnd.turn).toBeCloseTo(Math.PI * 2, 1);
});

test("ring places follow the way the solids stand around the middle", () => {
  const order = ringOrder(HOMES, ROOM.centre);
  expect([...order].sort()).toEqual([0, 1, 2]);
  // Going round the ring, the angle around the middle only grows.
  const angles = order.map((index) => {
    const home = HOMES[index] as (typeof HOMES)[number];
    return Math.atan2(home.x, home.z);
  });
  expect(angles).toEqual([...angles].sort((a, b) => a - b));
});

test("the ring grows with the number of solids but stays inside the floor", () => {
  const centre = { x: 0, z: 0 };
  // A wide floor: a ring that looks round from the camera (flatter in depth).
  expect(ringRoom(2, centre, 5, 5)).toEqual({
    centre,
    radiusX: 1.3,
    radiusZ: 1.3 * 0.7,
  });
  expect(ringRoom(8, centre, 5, 5).radiusX).toBe(4);
  // A narrow floor: as wide as it allows, and deep instead, to keep the solids apart.
  expect(ringRoom(3, centre, 0.8, 3)).toEqual({
    centre,
    radiusX: 0.8,
    radiusZ: 1.5,
  });
  expect(ringRoom(8, centre, 0.8, 2).radiusZ).toBe(2);
});

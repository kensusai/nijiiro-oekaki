import type { SpaceStroke } from "./strokes";

export type Vec3 = readonly [number, number, number];

/** Lines are drawn inside a box that runs from -SPACE_HALF to SPACE_HALF on every axis. */
export const SPACE_HALF = 1;

/** Most lines a work may hold, and most points over all of them; phones stay smooth below this. */
export const MAX_STROKES = 200;
export const MAX_POINTS = 20000;

/** Points closer together than this add nothing to a line's shape. */
export const MIN_POINT_GAP = 0.02;

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Where a finger touches the drawing board. The board is a see-through sheet through the
 * middle of the box, squarely facing the viewer; a finger's ray meets it at one point.
 * @param origin Where the ray starts (the eye).
 * @param direction Which way the ray goes; any length.
 * @param facing The direction the viewer looks in; the board is at right angles to it.
 * @returns the point, kept inside the box, or null when the ray runs along the board.
 */
export function pointOnBoard(
  origin: Vec3,
  direction: Vec3,
  facing: Vec3,
): [number, number, number] | null {
  const along = dot(direction, facing);
  if (Math.abs(along) < 1e-6) return null;
  const distance = -dot(origin, facing) / along;
  if (!(distance > 0) || !Number.isFinite(distance)) return null;
  const clamp = (value: number) =>
    Math.min(SPACE_HALF, Math.max(-SPACE_HALF, value));
  return [
    clamp(origin[0] + direction[0] * distance),
    clamp(origin[1] + direction[1] * distance),
    clamp(origin[2] + direction[2] * distance),
  ];
}

/**
 * Adds a point to the end of a line unless it is too close to the last one.
 * @returns true when the point was added.
 */
export function extendLine(points: number[], point: Vec3): boolean {
  const count = points.length;
  if (count >= 3) {
    const gap = Math.hypot(
      point[0] - (points[count - 3] as number),
      point[1] - (points[count - 2] as number),
      point[2] - (points[count - 1] as number),
    );
    if (gap < MIN_POINT_GAP) return false;
  }
  points.push(point[0], point[1], point[2]);
  return true;
}

export function countPoints(strokes: readonly SpaceStroke[]): number {
  let total = 0;
  for (const stroke of strokes) total += stroke.points.length / 3;
  return total;
}

/** True when no more can be drawn: the work holds as many lines or points as it may. */
export function isSpaceFull(
  strokes: readonly SpaceStroke[],
  extraPoints = 0,
): boolean {
  return (
    strokes.length >= MAX_STROKES ||
    countPoints(strokes) + extraPoints >= MAX_POINTS
  );
}

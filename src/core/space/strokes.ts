/**
 * One line drawn in space. `points` holds x, y, z for each point, inside a box that runs
 * from -1 to 1 on every axis. `width` is the thickness of the tube in the same units.
 */
export type SpaceStroke = {
  color: string;
  width: number;
  points: number[];
};

/** Reads stored strokes defensively. @returns null when anything is not as expected. */
export function parseStrokes(value: unknown): SpaceStroke[] | null {
  if (!Array.isArray(value)) return null;
  const strokes: SpaceStroke[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) return null;
    const { color, width, points } = item as Record<string, unknown>;
    if (typeof color !== "string") return null;
    if (typeof width !== "number" || !(width > 0) || !Number.isFinite(width)) {
      return null;
    }
    if (
      !Array.isArray(points) ||
      points.length === 0 ||
      points.length % 3 !== 0 ||
      !points.every((n) => typeof n === "number" && Number.isFinite(n))
    ) {
      return null;
    }
    strokes.push({ color, width, points: points as number[] });
  }
  return strokes;
}

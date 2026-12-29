import { describe, expect, it } from "vitest";
import {
  countPoints,
  extendLine,
  isSpaceFull,
  MAX_POINTS,
  MAX_STROKES,
  pointOnBoard,
} from "./board";
import { parseStrokes, type SpaceStroke } from "./strokes";

describe("pointOnBoard", () => {
  it("puts a finger seen from the front on the upright sheet through the middle", () => {
    const point = pointOnBoard([0, 0, 5], [0.1, 0.05, -1], [0, 0, -1]);
    expect(point?.[0]).toBeCloseTo(0.5);
    expect(point?.[1]).toBeCloseTo(0.25);
    expect(point?.[2]).toBeCloseTo(0);
  });

  it("gives depth to the same finger position once the space is seen from the side", () => {
    // Seen from +x, looking towards -x: the sheet is the y-z plane.
    const point = pointOnBoard([5, 0, 0], [-1, 0.05, 0.1], [-1, 0, 0]);
    expect(point?.[0]).toBeCloseTo(0);
    expect(point?.[1]).toBeCloseTo(0.25);
    expect(point?.[2]).toBeCloseTo(0.5);
  });

  it("tilts the sheet with a slanted view", () => {
    const facing = [-Math.SQRT1_2, 0, -Math.SQRT1_2] as const;
    const point = pointOnBoard([4, 0, 4], [-1, 0, -0.8], facing);
    expect(point).not.toBeNull();
    if (!point) return;
    // On the sheet: at right angles to the viewing direction.
    expect(point[0] * facing[0] + point[2] * facing[2]).toBeCloseTo(0);
    expect(point[0]).toBeCloseTo(-0.4444, 3);
    expect(point[2]).toBeCloseTo(0.4444, 3);
  });

  it("keeps the point inside the box", () => {
    expect(pointOnBoard([0, 0, 5], [1, -1, -1], [0, 0, -1])).toEqual([
      1, -1, 0,
    ]);
  });

  it("finds nothing behind the eye or along the sheet", () => {
    expect(pointOnBoard([0, 0, 5], [0, 0, 1], [0, 0, -1])).toBeNull();
    expect(pointOnBoard([0, 0, 5], [1, 0, 0], [0, 0, -1])).toBeNull();
  });
});

describe("lines", () => {
  it("skips points that barely move", () => {
    const points: number[] = [];
    expect(extendLine(points, [0, 0, 0])).toBe(true);
    expect(extendLine(points, [0.001, 0, 0])).toBe(false);
    expect(extendLine(points, [0.1, 0, 0])).toBe(true);
    expect(points).toEqual([0, 0, 0, 0.1, 0, 0]);
  });

  it("is full at the limit of lines or of points", () => {
    const line = (count: number): SpaceStroke => ({
      color: "#fff",
      width: 0.1,
      points: new Array(count * 3).fill(0),
    });
    expect(isSpaceFull([])).toBe(false);
    expect(isSpaceFull(new Array(MAX_STROKES).fill(line(1)))).toBe(true);
    expect(isSpaceFull([line(MAX_POINTS)])).toBe(true);
    expect(isSpaceFull([line(MAX_POINTS - 5)], 5)).toBe(true);
    expect(countPoints([line(3), line(4)])).toBe(7);
  });

  it("reads stored lines and refuses damaged ones", () => {
    const good = [
      { color: "#ff5d7a", width: 0.05, points: [0, 0, 0, 1, 1, 1] },
    ];
    expect(parseStrokes(good)).toEqual(good);
    expect(parseStrokes([])).toEqual([]);
    expect(parseStrokes("lines")).toBeNull();
    expect(
      parseStrokes([{ color: "#fff", width: 0, points: [0, 0, 0] }]),
    ).toBeNull();
    expect(
      parseStrokes([{ color: "#fff", width: 0.1, points: [0, 0] }]),
    ).toBeNull();
    expect(
      parseStrokes([{ color: 1, width: 0.1, points: [0, 0, 0] }]),
    ).toBeNull();
  });
});

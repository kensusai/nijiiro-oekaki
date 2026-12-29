import { describe, expect, it } from "vitest";
import {
  angleDelta,
  coverSource,
  MAX_OFFSET,
  MAX_SCALE,
  MIN_SCALE,
  movePlacement,
  PLACEMENT_START,
  pinchPlacement,
} from "./overlay";

describe("overlay placement", () => {
  it("moves the solid and stops near the edges", () => {
    const moved = movePlacement(PLACEMENT_START, 0.3, -0.2);
    expect(moved.x).toBeCloseTo(0.3);
    expect(moved.y).toBeCloseTo(-0.2);
    const far = movePlacement(moved, 5, -5);
    expect(far.x).toBe(MAX_OFFSET);
    expect(far.y).toBe(-MAX_OFFSET);
  });

  it("scales within its limits and keeps the position", () => {
    const start = movePlacement(PLACEMENT_START, 0.2, 0.1);
    expect(pinchPlacement(start, 1.5, 0).scale).toBeCloseTo(1.5);
    expect(pinchPlacement(start, 100, 0).scale).toBe(MAX_SCALE);
    expect(pinchPlacement(start, 0.01, 0).scale).toBe(MIN_SCALE);
    expect(pinchPlacement(start, 2, 0).x).toBe(start.x);
  });

  it("turns by the twist of the fingers", () => {
    const turned = pinchPlacement(PLACEMENT_START, 1, 0.5);
    expect(turned.turn).toBeCloseTo(0.5);
    expect(turned.scale).toBe(1);
  });

  it("ignores a gesture that makes no sense", () => {
    expect(pinchPlacement(PLACEMENT_START, 0, Number.NaN)).toEqual(
      PLACEMENT_START,
    );
    expect(pinchPlacement(PLACEMENT_START, Number.NaN, 0)).toEqual(
      PLACEMENT_START,
    );
  });

  it("measures a twist the short way round", () => {
    expect(angleDelta(0.1, 0.3)).toBeCloseTo(0.2);
    expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
    expect(angleDelta(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2);
  });
});

describe("coverSource", () => {
  it("cuts the sides of a picture wider than the frame", () => {
    expect(coverSource(1280, 720, 720, 720)).toEqual({
      x: 280,
      y: 0,
      width: 720,
      height: 720,
    });
  });

  it("cuts the top and bottom of a picture taller than the frame", () => {
    expect(coverSource(720, 1280, 720, 360)).toEqual({
      x: 0,
      y: 460,
      width: 720,
      height: 360,
    });
  });

  it("takes the whole picture when the shapes match", () => {
    expect(coverSource(640, 480, 1280, 960)).toEqual({
      x: 0,
      y: 0,
      width: 640,
      height: 480,
    });
  });

  it("returns null for an empty size", () => {
    expect(coverSource(0, 480, 100, 100)).toBeNull();
    expect(coverSource(640, 480, 100, 0)).toBeNull();
  });
});

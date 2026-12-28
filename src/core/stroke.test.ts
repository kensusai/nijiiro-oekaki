import { expect, test } from "vitest";
import { distance, midpoint, smoothSegment, toPaperPoint } from "./stroke";

test("midpoint and distance", () => {
  expect(midpoint({ x: 0, y: 0 }, { x: 10, y: 4 })).toEqual({ x: 5, y: 2 });
  expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
});

test("consecutive smooth segments join end to start", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ] as const;
  const first = smoothSegment(points[0], points[1], points[2]);
  const second = smoothSegment(points[1], points[2], points[3]);
  expect(first.control).toEqual(points[1]);
  expect(first.to).toEqual(second.from);
});

test("pointer positions map to paper pixels regardless of on-screen size", () => {
  const rect = { left: 100, top: 50, width: 200, height: 200 };
  expect(toPaperPoint({ x: 200, y: 150 }, rect, 1024)).toEqual({
    x: 512,
    y: 512,
  });
  expect(toPaperPoint({ x: 100, y: 50 }, rect, 1024)).toEqual({ x: 0, y: 0 });
});

test("pointer positions outside the paper clamp to its edge", () => {
  const rect = { left: 100, top: 50, width: 200, height: 200 };
  expect(toPaperPoint({ x: 0, y: 999 }, rect, 1024)).toEqual({ x: 0, y: 1024 });
});

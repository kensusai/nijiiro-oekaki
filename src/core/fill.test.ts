import { expect, test } from "vitest";
import { floodFill, hexToRgb, isBlank } from "./fill";

const W = 20;
const H = 20;
const RED: [number, number, number] = [255, 0, 0];

/** A blank paper with an opaque black square outline from (5,5) to (14,14). */
function boxed(gapAt?: { x: number; y: number }): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 5; y <= 14; y++) {
    for (let x = 5; x <= 14; x++) {
      const onEdge = x === 5 || x === 14 || y === 5 || y === 14;
      if (onEdge && !(gapAt && gapAt.x === x && gapAt.y === y))
        data[(y * W + x) * 4 + 3] = 255;
    }
  }
  return data;
}
const alphaAt = (data: Uint8ClampedArray, x: number, y: number) =>
  data[(y * W + x) * 4 + 3];
const redAt = (data: Uint8ClampedArray, x: number, y: number) =>
  data[(y * W + x) * 4];

test("filling inside a closed shape stays inside", () => {
  const data = boxed();
  const rect = floodFill(data, W, H, 10, 10, RED);
  expect(rect).toEqual({ x: 5, y: 5, width: 10, height: 10 });
  expect(redAt(data, 6, 6)).toBe(255);
  expect(redAt(data, 13, 13)).toBe(255);
  expect(alphaAt(data, 2, 2)).toBe(0);
  expect(redAt(data, 5, 5)).toBe(0);
});

test("without bridging, a gap lets the colour out, up to the paper edge", () => {
  const data = boxed({ x: 14, y: 10 });
  floodFill(data, W, H, 10, 10, RED, 48, 0);
  expect(redAt(data, 0, 0)).toBe(255);
  expect(redAt(data, W - 1, H - 1)).toBe(255);
});

/** A blank 80x80 paper with a 3-pixel-thick square outline, optionally with a gap in its right side. */
function bigBox(gap: number): { data: Uint8ClampedArray; size: number } {
  const size = 80;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 15; y <= 64; y++) {
    for (let x = 15; x <= 64; x++) {
      const onEdge = x < 18 || x > 61 || y < 18 || y > 61;
      const inGap = x > 61 && y >= 40 && y < 40 + gap;
      if (onEdge && !inGap) data[(y * size + x) * 4 + 3] = 255;
    }
  }
  return { data, size };
}

test("a small gap in the outline is bridged: the colour stays inside and closes the gap", () => {
  const { data, size } = bigBox(4);
  floodFill(data, size, size, 40, 40, RED, 48, 4);
  const red = (x: number, y: number) => data[(y * size + x) * 4];
  expect(red(40, 40)).toBe(255);
  expect(red(20, 20)).toBe(255);
  // Outside the box, including just beyond the gap, nothing is coloured.
  expect(data[(41 * size + 70) * 4 + 3]).toBe(0);
  expect(data[(5 * size + 5) * 4 + 3]).toBe(0);
  // The gap itself is filled.
  expect(red(62, 41)).toBe(255);
});

test("in a small shape, a smaller gap is still bridged", () => {
  // The inside is 44 pixels wide: too narrow for a radius of 30, wide enough for 15 and 7.
  const { data, size } = bigBox(4);
  floodFill(data, size, size, 40, 40, RED, 48, 30);
  expect(data[(40 * size + 40) * 4]).toBe(255);
  expect(data[(5 * size + 5) * 4 + 3]).toBe(0);
});

test("tapping the background fills all of it, gaps or not", () => {
  const { data, size } = bigBox(4);
  floodFill(data, size, size, 5, 5, RED, 48, 4);
  const red = (x: number, y: number) => data[(y * size + x) * 4];
  expect(red(5, 5)).toBe(255);
  expect(red(75, 75)).toBe(255);
  // The box is not closed, so the background colour gets into it as well.
  expect(red(40, 40)).toBe(255);
});

test("a wide gap still lets the colour out", () => {
  const { data, size } = bigBox(14);
  floodFill(data, size, size, 40, 40, RED, 48, 4);
  expect(data[(5 * size + 5) * 4]).toBe(255);
});

test("a space narrower than a gap can still be filled", () => {
  const { data, size } = bigBox(0);
  // Split the box with a vertical line, leaving a 5-pixel-wide strip on the left.
  for (let y = 18; y <= 61; y++) data[(y * size + 23) * 4 + 3] = 255;
  floodFill(data, size, size, 20, 40, RED, 48, 4);
  expect(data[(30 * size + 19) * 4]).toBe(255);
  expect(data[(30 * size + 40) * 4]).toBe(0);
});

test("a soft line edge next to the fill is tinted, not left pale", () => {
  const data = boxed();
  data[(10 * W + 6) * 4 + 3] = 128;
  floodFill(data, W, H, 10, 10, RED, 48);
  expect(alphaAt(data, 6, 10)).toBe(255);
  expect(redAt(data, 6, 10)).toBeGreaterThan(100);
});

test("filling with the colour that is already there changes nothing", () => {
  const data = boxed();
  floodFill(data, W, H, 10, 10, RED);
  expect(floodFill(data, W, H, 10, 10, RED)).toBeNull();
  expect(floodFill(data, W, H, -1, 3, RED)).toBeNull();
});

test("isBlank and hexToRgb", () => {
  expect(isBlank(new Uint8ClampedArray(16))).toBe(true);
  expect(isBlank(boxed())).toBe(false);
  expect(hexToRgb("#ff9a3c")).toEqual([255, 154, 60]);
});

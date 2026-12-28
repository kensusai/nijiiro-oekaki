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

test("a gap lets the colour out, up to the paper edge", () => {
  const data = boxed({ x: 14, y: 10 });
  floodFill(data, W, H, 10, 10, RED);
  expect(redAt(data, 0, 0)).toBe(255);
  expect(redAt(data, W - 1, H - 1)).toBe(255);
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

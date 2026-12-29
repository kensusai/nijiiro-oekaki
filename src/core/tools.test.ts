import { expect, test } from "vitest";
import { rainbowHue, STAMPS } from "./tools";

test("rainbow hue changes along a stroke and wraps around", () => {
  expect(rainbowHue(0)).toBe(0);
  expect(rainbowHue(450)).toBe(180);
  expect(rainbowHue(900)).toBe(0);
  expect(rainbowHue(225)).not.toBe(rainbowHue(450));
});

test("there are eight stamps with unique ids and hiragana names", () => {
  expect(STAMPS).toHaveLength(8);
  expect(new Set(STAMPS.map((stamp) => stamp.id)).size).toBe(8);
  for (const stamp of STAMPS) {
    expect(stamp.name).toMatch(/^[\u3041-\u309f\u30fc]+$/);
  }
});

import { expect, test } from "vitest";
import { SAVE_FORMAT_VERSION } from "./version";

test("save format version is a positive integer", () => {
  expect(Number.isInteger(SAVE_FORMAT_VERSION)).toBe(true);
  expect(SAVE_FORMAT_VERSION).toBeGreaterThan(0);
});

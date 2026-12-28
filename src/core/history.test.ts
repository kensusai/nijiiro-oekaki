import { expect, test } from "vitest";
import { createHistory } from "./history";

const history = (maxEntries = 30, maxBytes = 1000) =>
  createHistory<{ id: number; size: number }>({
    maxEntries,
    maxBytes,
    sizeOf: (e) => e.size,
  });

test("undo and redo walk back and forth", () => {
  const h = history();
  h.push({ id: 1, size: 1 });
  h.push({ id: 2, size: 1 });
  expect(h.undo()?.id).toBe(2);
  expect(h.undo()?.id).toBe(1);
  expect(h.undo()).toBeNull();
  expect(h.canUndo()).toBe(false);
  expect(h.redo()?.id).toBe(1);
  expect(h.redo()?.id).toBe(2);
  expect(h.redo()).toBeNull();
});

test("a new step after undo discards what could be redone", () => {
  const h = history();
  h.push({ id: 1, size: 1 });
  h.undo();
  h.push({ id: 2, size: 1 });
  expect(h.canRedo()).toBe(false);
  expect(h.undo()?.id).toBe(2);
});

test("only the newest steps are kept past the entry limit", () => {
  const h = history(3);
  for (let id = 1; id <= 5; id++) h.push({ id, size: 1 });
  expect([h.undo()?.id, h.undo()?.id, h.undo()?.id, h.undo()]).toEqual([
    5,
    4,
    3,
    null,
  ]);
});

test("old steps are dropped to stay within the memory budget, but never the newest", () => {
  const h = history(30, 10);
  h.push({ id: 1, size: 6 });
  h.push({ id: 2, size: 6 });
  expect([h.undo()?.id, h.undo()]).toEqual([2, null]);
  h.push({ id: 3, size: 500 });
  expect(h.undo()?.id).toBe(3);
});

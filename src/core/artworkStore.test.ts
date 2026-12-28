import { expect, test } from "vitest";
import { createArtworkStore, createMemoryFileStore } from "./artworkStore";

function setup() {
  const files = createMemoryFileStore();
  let time = 1000;
  let count = 0;
  const store = createArtworkStore(files, {
    now: () => {
      time += 1;
      return time;
    },
    newId: () => {
      count += 1;
      return `work${count}`;
    },
  });
  return { files, store };
}
const work = (paper: string, id: string | null = null) => ({
  id,
  shape: "balloon" as const,
  paper,
  thumbnail: `thumb:${paper}`,
});

test("a saved work can be listed, opened and removed", async () => {
  const { store } = setup();
  const meta = await store.save(work("A"));
  expect(await store.list()).toEqual([{ ...meta, thumbnail: "thumb:A" }]);
  expect((await store.loadPaper(meta.id))?.paper).toBe("A");
  await store.remove(meta.id);
  expect(await store.list()).toEqual([]);
  expect(await store.loadPaper(meta.id)).toBeNull();
});

test("the most recently changed work comes first", async () => {
  const { store } = setup();
  const first = await store.save(work("A"));
  const second = await store.save(work("B"));
  expect((await store.list()).map((w) => w.id)).toEqual([second.id, first.id]);
  await store.save({ ...work("A2", first.id), shape: "cookie" });
  const list = await store.list();
  expect(list.map((w) => w.id)).toEqual([first.id, second.id]);
  expect(list[0]?.shape).toBe("cookie");
  expect(list[0]?.createdAt).toBe(first.createdAt);
  expect(list[0]?.updatedAt).toBeGreaterThan(first.updatedAt);
});

test("a half-written or damaged work is not listed", async () => {
  const { files, store } = setup();
  const meta = await store.save(work("A"));
  await files.write("works/broken/paper.txt", "X");
  await files.write("works/garbled/meta.json", "{not json");
  await files.write(
    "works/future/meta.json",
    JSON.stringify({ ...meta, id: "future", version: 99 }),
  );
  await files.write(
    "works/copied/meta.json",
    JSON.stringify({ version: 1, ...meta }),
  );
  expect((await store.list()).map((w) => w.id)).toEqual([meta.id]);
});

test("saving with an id that no longer exists creates a new work", async () => {
  const { store } = setup();
  const meta = await store.save(work("A", "gone"));
  expect(meta.id).not.toBe("gone");
});

test("the draft round-trips and can be forgotten", async () => {
  const { files, store } = setup();
  expect(await store.loadDraft()).toBeNull();
  const draft = { artworkId: null, shape: "cookie" as const, paper: "P" };
  await store.saveDraft(draft);
  expect(await store.loadDraft()).toEqual(draft);
  await store.saveDraft(null);
  expect(await store.loadDraft()).toBeNull();
  await files.write("draft.json", "oops");
  expect(await store.loadDraft()).toBeNull();
});

test("the plaza is stored, and a deleted work leaves it", async () => {
  const { store } = setup();
  const first = await store.save(work("a"));
  const second = await store.save(work("b"));
  expect(await store.loadPlaza()).toEqual({
    pieces: [],
    background: "rainbow",
  });

  await store.savePlaza({
    background: "garden",
    pieces: [
      { artworkId: first.id, u: -0.5, v: 0.2 },
      { artworkId: second.id, u: 0.5, v: 0.8 },
    ],
  });
  await store.remove(first.id);

  expect(await store.loadPlaza()).toEqual({
    background: "garden",
    pieces: [{ artworkId: second.id, u: 0.5, v: 0.8 }],
  });
});

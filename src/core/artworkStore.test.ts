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
const work = (
  paper: string,
  id: string | null = null,
  shape: "balloon" | "cookie" = "balloon",
) => ({
  id,
  content: { kind: "drawing" as const, shape, paper },
  thumbnail: `thumb:${paper}`,
});
const paperOf = async (
  store: ReturnType<typeof setup>["store"],
  id: string,
) => {
  const loaded = await store.load(id);
  return loaded?.content.kind === "drawing" ? loaded.content.paper : null;
};

test("a saved work can be listed, opened and removed", async () => {
  const { store } = setup();
  const meta = await store.save(work("A"));
  expect(await store.list()).toEqual([{ ...meta, thumbnail: "thumb:A" }]);
  expect(await paperOf(store, meta.id)).toBe("A");
  await store.remove(meta.id);
  expect(await store.list()).toEqual([]);
  expect(await store.load(meta.id)).toBeNull();
});

test("the most recently changed work comes first", async () => {
  const { store } = setup();
  const first = await store.save(work("A"));
  const second = await store.save(work("B"));
  expect((await store.list()).map((w) => w.id)).toEqual([second.id, first.id]);
  await store.save(work("A2", first.id, "cookie"));
  const list = await store.list();
  expect(list.map((w) => w.id)).toEqual([first.id, second.id]);
  expect(list[0]).toMatchObject({ kind: "drawing", shape: "cookie" });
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
    JSON.stringify({ version: 2, ...meta }),
  );
  await files.write(
    "works/hologram/meta.json",
    JSON.stringify({ ...meta, id: "hologram", version: 2, kind: "hologram" }),
  );
  await files.write(
    "works/dragon/meta.json",
    JSON.stringify({
      ...meta,
      id: "dragon",
      version: 2,
      kind: "coloring",
      model: "dragon",
    }),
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
  const draft = {
    artworkId: null,
    content: { kind: "drawing" as const, shape: "cookie" as const, paper: "P" },
  };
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
    background: "space",
    pieces: [
      { artworkId: first.id, u: -0.5, v: 0.2 },
      { artworkId: second.id, u: 0.5, v: 0.8 },
    ],
  });
  await store.remove(first.id);

  expect(await store.loadPlaza()).toEqual({
    background: "space",
    pieces: [{ artworkId: second.id, u: 0.5, v: 0.8 }],
  });
});

test("works saved by version 1 open as drawings", async () => {
  const { files, store } = setup();
  await files.write("works/old/paper.txt", "OLD");
  await files.write("works/old/thumb.txt", "thumb:OLD");
  await files.write(
    "works/old/meta.json",
    JSON.stringify({
      version: 1,
      id: "old",
      createdAt: 5,
      updatedAt: 6,
      shape: "cookie",
    }),
  );
  expect(await store.list()).toEqual([
    {
      id: "old",
      createdAt: 5,
      updatedAt: 6,
      kind: "drawing",
      shape: "cookie",
      thumbnail: "thumb:OLD",
    },
  ]);
  expect((await store.load("old"))?.content).toEqual({
    kind: "drawing",
    shape: "cookie",
    paper: "OLD",
  });

  // Saving it again keeps its identity and its creation time.
  const again = await store.save(work("NEW", "old", "cookie"));
  expect(again.id).toBe("old");
  expect(again.createdAt).toBe(5);
  expect(
    JSON.parse((await files.read("works/old/meta.json")) ?? "{}"),
  ).toMatchObject({ version: 2, kind: "drawing" });
});

test("a draft saved by version 1 opens as a drawing", async () => {
  const { files, store } = setup();
  await files.write(
    "draft.json",
    JSON.stringify({
      version: 1,
      artworkId: "old",
      shape: "balloon",
      paper: "P",
    }),
  );
  expect(await store.loadDraft()).toEqual({
    artworkId: "old",
    content: { kind: "drawing", shape: "balloon", paper: "P" },
  });
});

test("a colouring and a space work round-trip", async () => {
  const { store } = setup();
  const coloring = {
    kind: "coloring" as const,
    model: "rabbit" as const,
    paint: "PAINT",
  };
  const space = {
    kind: "space" as const,
    strokes: [
      { color: "#ff5d7a", width: 0.05, points: [0, 0, 0, 0.5, 0.25, -1] },
    ],
  };
  const first = await store.save({
    id: null,
    content: coloring,
    thumbnail: "t1",
  });
  const second = await store.save({
    id: null,
    content: space,
    thumbnail: "t2",
  });
  expect(first).toMatchObject({ kind: "coloring", model: "rabbit" });
  expect(second.kind).toBe("space");
  expect((await store.load(first.id))?.content).toEqual(coloring);
  expect((await store.load(second.id))?.content).toEqual(space);
  expect((await store.list()).map((w) => w.kind)).toEqual([
    "space",
    "coloring",
  ]);

  await store.saveDraft({ artworkId: first.id, content: coloring });
  expect(await store.loadDraft()).toEqual({
    artworkId: first.id,
    content: coloring,
  });
  await store.saveDraft({ artworkId: null, content: space });
  expect(await store.loadDraft()).toEqual({ artworkId: null, content: space });
});

test("a space work with damaged strokes does not open", async () => {
  const { files, store } = setup();
  const meta = await store.save({
    id: null,
    content: {
      kind: "space",
      strokes: [{ color: "#fff", width: 0.1, points: [0, 0, 0] }],
    },
    thumbnail: "t",
  });
  await files.write(
    `works/${meta.id}/strokes.json`,
    JSON.stringify({
      strokes: [{ color: "#fff", width: 0.1, points: [0, 0] }],
    }),
  );
  expect(await store.load(meta.id)).toBeNull();
});

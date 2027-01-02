import { expect, test } from "vitest";
import { ALBUM_LIMIT, createAlbumStore } from "./album";
import { createMemoryFileStore } from "./artworkStore";

function setup() {
  const files = createMemoryFileStore();
  let time = 1000;
  let count = 0;
  const album = createAlbumStore(files, {
    now: () => {
      time += 1;
      return time;
    },
    newId: () => {
      count += 1;
      return `item${count}`;
    },
  });
  return { files, album };
}
const photo = (name: string) => ({
  kind: "photo" as const,
  media: `data:image/jpeg;base64,${name}`,
  thumbnail: `data:image/jpeg;base64,small${name}`,
});

test("kept photos and videos are listed newest first and can be opened", async () => {
  const { album } = setup();
  const first = await album.add(photo("A"));
  const second = await album.add({
    kind: "video",
    media: "data:video/mp4;base64,V",
    thumbnail: "",
  });
  expect(await album.list()).toEqual([second, first]);
  expect(second).toMatchObject({ kind: "video", thumbnail: "" });
  expect(await album.load(first.id)).toBe("data:image/jpeg;base64,A");
  expect(await album.load(second.id)).toBe("data:video/mp4;base64,V");
});

test("a removed entry is gone from the list and cannot be opened", async () => {
  const { album } = setup();
  const kept = await album.add(photo("A"));
  const removed = await album.add(photo("B"));
  await album.remove(removed.id);
  expect(await album.list()).toEqual([kept]);
  expect(await album.load(removed.id)).toBeNull();
});

test("media of the wrong type is refused", async () => {
  const { album } = setup();
  await expect(
    album.add({ kind: "photo", media: "data:text/html,x", thumbnail: "" }),
  ).rejects.toThrow();
  await expect(album.add({ ...photo("A"), kind: "video" })).rejects.toThrow();
  expect(await album.list()).toEqual([]);
});

test("a thumbnail that is not an image is dropped", async () => {
  const { album } = setup();
  const item = await album.add({ ...photo("A"), thumbnail: "javascript:1" });
  expect(item.thumbnail).toBe("");
});

test("entries that are half written or unreadable are left out", async () => {
  const { files, album } = setup();
  const good = await album.add(photo("A"));
  await files.write("album/half/media.txt", "data:image/jpeg;base64,H");
  await files.write("album/broken/meta.json", "{not json");
  await files.write(
    "album/future/meta.json",
    JSON.stringify({ version: 99, id: "future", kind: "photo", createdAt: 1 }),
  );
  expect(await album.list()).toEqual([good]);
  expect(await album.load("half")).toBeNull();
  expect(await album.load("broken")).toBeNull();
});

test("the oldest entries go when the album is full", async () => {
  const { album } = setup();
  const first = await album.add(photo("first"));
  for (let index = 0; index < ALBUM_LIMIT; index += 1) {
    await album.add(photo(String(index)));
  }
  const items = await album.list();
  expect(items).toHaveLength(ALBUM_LIMIT);
  expect(items.some((item) => item.id === first.id)).toBe(false);
  expect(await album.load(first.id)).toBeNull();
});

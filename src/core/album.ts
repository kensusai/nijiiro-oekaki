import type { FileStore } from "./artworkStore";

/** What the album keeps: a photo or a short video taken in this app. */
export type AlbumKind = "photo" | "video";

/**
 * One entry of the album as the list shows it. `thumbnail` is a small image data URL, or ""
 * when none could be made (some videos).
 */
export type AlbumItem = {
  id: string;
  kind: AlbumKind;
  createdAt: number;
  thumbnail: string;
};

/**
 * Copies of the photos and videos taken in this app, kept in the app's own storage so they
 * can be looked at without the device's photos app (docs/adr/0011).
 */
export type AlbumStore = {
  /** Newest first. Entries that cannot be read are left out. */
  list: () => Promise<AlbumItem[]>;
  /** Keeps a photo or video (`media` is a data URL). The oldest go when the album is full. */
  add: (entry: {
    kind: AlbumKind;
    media: string;
    thumbnail: string;
  }) => Promise<AlbumItem>;
  /** @returns the photo or video as a data URL, or null when it is gone or unreadable. */
  load: (id: string) => Promise<string | null>;
  remove: (id: string) => Promise<void>;
};

/** How many entries the album keeps. Older ones are dropped; the photos app still has them. */
export const ALBUM_LIMIT = 200;

type Clock = { now: () => number; newId: () => string };

const defaultClock: Clock = {
  now: () => Date.now(),
  newId: () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
};

const ALBUM = "album";
const FORMAT_VERSION = 1;
const MEDIA_PREFIX: Record<AlbumKind, string> = {
  photo: "data:image/",
  video: "data:video/",
};

const isKind = (value: unknown): value is AlbumKind =>
  value === "photo" || value === "video";

/** Reads stored JSON defensively: anything unexpected is treated as "not there". */
function parseItem(text: string | null): AlbumItem | null {
  if (text === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { version, id, kind, createdAt, thumbnail } = data as Record<
    string,
    unknown
  >;
  if (
    version !== FORMAT_VERSION ||
    typeof id !== "string" ||
    !isKind(kind) ||
    typeof createdAt !== "number" ||
    typeof thumbnail !== "string" ||
    // Only an image may be shown as a thumbnail.
    (thumbnail !== "" && !thumbnail.startsWith("data:image/"))
  ) {
    return null;
  }
  return { id, kind, createdAt, thumbnail };
}

export function createAlbumStore(
  files: FileStore,
  clock: Clock = defaultClock,
): AlbumStore {
  const metaPath = (id: string) => `${ALBUM}/${id}/meta.json`;
  const mediaPath = (id: string) => `${ALBUM}/${id}/media.txt`;

  const list = async () => {
    const ids = await files.list(ALBUM);
    const items = await Promise.all(
      ids.map(async (id) => {
        const item = parseItem(await files.read(metaPath(id)));
        // A folder whose meta names another id was not written by this store.
        return item?.id === id ? item : null;
      }),
    );
    return items
      .filter((item) => item !== null)
      .sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
  };

  return {
    list,
    add: async ({ kind, media, thumbnail }) => {
      if (!media.startsWith(MEDIA_PREFIX[kind])) {
        throw new Error(`The album cannot keep this as a ${kind}`);
      }
      const item: AlbumItem = {
        id: clock.newId(),
        kind,
        createdAt: clock.now(),
        thumbnail: thumbnail.startsWith("data:image/") ? thumbnail : "",
      };
      // The meta file is written last: an entry without it does not exist (docs/adr/0011).
      await files.write(mediaPath(item.id), media);
      await files.write(
        metaPath(item.id),
        JSON.stringify({ version: FORMAT_VERSION, ...item }),
      );
      const overflow = (await list()).slice(ALBUM_LIMIT);
      await Promise.all(
        overflow.map((old) => files.remove(`${ALBUM}/${old.id}`)),
      );
      return item;
    },
    load: async (id) => {
      const item = parseItem(await files.read(metaPath(id)));
      if (!item) return null;
      const media = await files.read(mediaPath(id));
      return media?.startsWith(MEDIA_PREFIX[item.kind]) ? media : null;
    },
    remove: (id) => files.remove(`${ALBUM}/${id}`),
  };
}

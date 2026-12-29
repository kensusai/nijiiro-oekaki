import {
  keepExisting,
  type Plaza,
  parsePlaza,
  removePiece,
  serializePlaza,
} from "./plaza";
import { parseSettings, type Settings, serializeSettings } from "./settings";
import type { SolidShape } from "./solid/solid";
import { SAVE_FORMAT_VERSION } from "./version";

/**
 * Text files in the app's private storage. Implemented per platform in src/platform.
 * Paths use "/" and are relative to the app's data folder.
 */
export type FileStore = {
  /** @returns null when the file does not exist. */
  read: (path: string) => Promise<string | null>;
  /** Creates parent folders as needed and replaces any existing file. */
  write: (path: string, text: string) => Promise<void>;
  /** Removes a file or a folder with everything in it. Missing paths are not an error. */
  remove: (path: string) => Promise<void>;
  /** @returns names directly inside a folder; empty when the folder does not exist. */
  list: (folder: string) => Promise<string[]>;
};

export type ArtworkMeta = {
  id: string;
  createdAt: number;
  updatedAt: number;
  shape: SolidShape;
};

/** What the gallery shows for one saved work. `thumbnail` is an image data URL. */
export type ArtworkSummary = ArtworkMeta & { thumbnail: string };

/** A drawing in progress. `paper` is an image data URL; `artworkId` is set when editing a saved work. */
export type Draft = {
  artworkId: string | null;
  shape: SolidShape;
  paper: string;
};

export type ArtworkStore = {
  /** Saved works, most recently changed first. */
  list: () => Promise<ArtworkSummary[]>;
  /** @returns the work's drawing as an image data URL, or null when the work is gone. */
  loadPaper: (
    id: string,
  ) => Promise<{ meta: ArtworkMeta; paper: string } | null>;
  /** Saves a new work, or replaces the drawing of an existing one when `id` is given. */
  save: (work: {
    id: string | null;
    shape: SolidShape;
    paper: string;
    thumbnail: string;
  }) => Promise<ArtworkMeta>;
  remove: (id: string) => Promise<void>;
  loadDraft: () => Promise<Draft | null>;
  /** Pass null to forget the draft. */
  saveDraft: (draft: Draft | null) => Promise<void>;
  /** The plaza, without solids whose work has been deleted. */
  loadPlaza: () => Promise<Plaza>;
  savePlaza: (plaza: Plaza) => Promise<void>;
  loadSettings: () => Promise<Settings>;
  saveSettings: (settings: Settings) => Promise<void>;
};

type Clock = { now: () => number; newId: () => string };

const defaultClock: Clock = {
  now: () => Date.now(),
  newId: () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
};

const WORKS = "works";
const DRAFT = "draft.json";
const PLAZA = "plaza.json";
const SETTINGS = "settings.json";

function isShape(value: unknown): value is SolidShape {
  return value === "balloon" || value === "cookie";
}

/** Reads stored JSON defensively: anything unexpected is treated as "not there". */
function parseMeta(text: string | null): ArtworkMeta | null {
  if (text === null) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) return null;
    const { version, id, createdAt, updatedAt, shape } = data as Record<
      string,
      unknown
    >;
    if (version !== SAVE_FORMAT_VERSION) return null;
    if (
      typeof id !== "string" ||
      typeof createdAt !== "number" ||
      typeof updatedAt !== "number"
    ) {
      return null;
    }
    if (!isShape(shape)) return null;
    return { id, createdAt, updatedAt, shape };
  } catch {
    return null;
  }
}

function parseDraft(text: string | null): Draft | null {
  if (text === null) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) return null;
    const { version, artworkId, shape, paper } = data as Record<
      string,
      unknown
    >;
    if (
      version !== SAVE_FORMAT_VERSION ||
      typeof paper !== "string" ||
      !isShape(shape)
    )
      return null;
    if (artworkId !== null && typeof artworkId !== "string") return null;
    return { artworkId, shape, paper };
  } catch {
    return null;
  }
}

/** The save format is described in docs/adr/0004-artwork-save-format.md. */
export function createArtworkStore(
  files: FileStore,
  clock: Clock = defaultClock,
): ArtworkStore {
  const folder = (id: string) => `${WORKS}/${id}`;
  const readMeta = async (id: string) => {
    const meta = parseMeta(await files.read(`${folder(id)}/meta.json`));
    // The folder name is the identity; a meta file copied from elsewhere must not redirect it.
    return meta && meta.id === id ? meta : null;
  };

  return {
    list: async () => {
      const ids = await files.list(WORKS);
      const summaries = await Promise.all(
        ids.map(async (id): Promise<ArtworkSummary | null> => {
          const meta = await readMeta(id);
          const thumbnail = meta
            ? await files.read(`${folder(id)}/thumb.txt`)
            : null;
          return meta && thumbnail !== null ? { ...meta, thumbnail } : null;
        }),
      );
      return summaries
        .filter((summary): summary is ArtworkSummary => summary !== null)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },

    loadPaper: async (id) => {
      const meta = await readMeta(id);
      const paper = meta ? await files.read(`${folder(id)}/paper.txt`) : null;
      return meta && paper !== null ? { meta, paper } : null;
    },

    save: async ({ id, shape, paper, thumbnail }) => {
      const existing = id === null ? null : await readMeta(id);
      const now = clock.now();
      const meta: ArtworkMeta = {
        id: existing?.id ?? clock.newId(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        shape,
      };
      await files.write(`${folder(meta.id)}/paper.txt`, paper);
      await files.write(`${folder(meta.id)}/thumb.txt`, thumbnail);
      // Meta goes last: a work without it is ignored, so a half-written save never shows up.
      await files.write(
        `${folder(meta.id)}/meta.json`,
        JSON.stringify({ version: SAVE_FORMAT_VERSION, ...meta }),
      );
      return meta;
    },

    remove: async (id) => {
      await files.remove(folder(id));
      // A deleted work must not keep standing in the plaza.
      const plaza = parsePlaza(await files.read(PLAZA));
      const without = removePiece(plaza, id);
      if (without.pieces.length !== plaza.pieces.length) {
        await files.write(PLAZA, serializePlaza(without));
      }
    },

    loadDraft: async () => parseDraft(await files.read(DRAFT)),

    saveDraft: async (draft) => {
      if (draft === null) {
        await files.remove(DRAFT);
        return;
      }
      await files.write(
        DRAFT,
        JSON.stringify({ version: SAVE_FORMAT_VERSION, ...draft }),
      );
    },

    loadPlaza: async () =>
      keepExisting(
        parsePlaza(await files.read(PLAZA)),
        await files.list(WORKS),
      ),

    savePlaza: (plaza) => files.write(PLAZA, serializePlaza(plaza)),

    loadSettings: async () => parseSettings(await files.read(SETTINGS)),

    saveSettings: (settings) =>
      files.write(SETTINGS, serializeSettings(settings)),
  };
}

/** A FileStore that lives in memory. For tests and as a last-resort fallback. */
export function createMemoryFileStore(): FileStore {
  const entries = new Map<string, string>();
  return {
    read: async (path) => entries.get(path) ?? null,
    write: async (path, text) => {
      entries.set(path, text);
    },
    remove: async (path) => {
      for (const key of [...entries.keys()]) {
        if (key === path || key.startsWith(`${path}/`)) entries.delete(key);
      }
    },
    list: async (folder) => {
      const names = new Set<string>();
      for (const key of entries.keys()) {
        if (key.startsWith(`${folder}/`)) {
          names.add(key.slice(folder.length + 1).split("/")[0] as string);
        }
      }
      return [...names];
    },
  };
}

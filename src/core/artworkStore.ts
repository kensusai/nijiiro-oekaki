import { isModelId, type ModelId } from "./models/modelIds";
import {
  keepExisting,
  type Plaza,
  parsePlaza,
  removePiece,
  serializePlaza,
} from "./plaza";
import { parseSettings, type Settings, serializeSettings } from "./settings";
import type { SolidShape } from "./solid/solid";
import { parseStrokes, type SpaceStroke } from "./space/strokes";
import { ARTWORK_FORMAT_VERSION } from "./version";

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

type Stamp = { id: string; createdAt: number; updatedAt: number };

/**
 * What a work is made of. A drawing becomes a solid of the chosen shape; a colouring is a
 * ready-made solid with a painted skin; a space work is a set of lines in 3D.
 * `paper` and `paint` are image data URLs.
 */
export type ArtworkContent =
  | { kind: "drawing"; shape: SolidShape; paper: string }
  | { kind: "coloring"; model: ModelId; paint: string }
  | { kind: "space"; strokes: SpaceStroke[] };

export type ArtworkKind = ArtworkContent["kind"];

export type ArtworkMeta = Stamp &
  (
    | { kind: "drawing"; shape: SolidShape }
    | { kind: "coloring"; model: ModelId }
    | { kind: "space" }
  );

/** What the gallery shows for one saved work. `thumbnail` is an image data URL. */
export type ArtworkSummary = ArtworkMeta & { thumbnail: string };

/** A work in progress. `artworkId` is set when editing a saved work. */
export type Draft = {
  artworkId: string | null;
  content: ArtworkContent;
};

export type ArtworkStore = {
  /** Saved works, most recently changed first. Works of a kind this version does not know are left out. */
  list: () => Promise<ArtworkSummary[]>;
  /** @returns the work with its content, or null when the work is gone or unreadable. */
  load: (
    id: string,
  ) => Promise<{ meta: ArtworkMeta; content: ArtworkContent } | null>;
  /** Saves a new work, or replaces the content of an existing one when `id` is given. */
  save: (work: {
    id: string | null;
    content: ArtworkContent;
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

const asRecord = (text: string): Record<string, unknown> | null => {
  try {
    const data: unknown = JSON.parse(text);
    return typeof data === "object" && data !== null
      ? (data as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/** Version 1 files have no kind: every work was a drawing then. */
const kindOf = (data: Record<string, unknown>): unknown =>
  data.version === 1
    ? "drawing"
    : data.version === ARTWORK_FORMAT_VERSION
      ? data.kind
      : null;

/** Reads stored JSON defensively: anything unexpected is treated as "not there". */
function parseMeta(text: string | null): ArtworkMeta | null {
  const data = text === null ? null : asRecord(text);
  if (!data) return null;
  const { id, createdAt, updatedAt } = data;
  if (
    typeof id !== "string" ||
    typeof createdAt !== "number" ||
    typeof updatedAt !== "number"
  ) {
    return null;
  }
  const stamp = { id, createdAt, updatedAt };
  switch (kindOf(data)) {
    case "drawing":
      return isShape(data.shape)
        ? { ...stamp, kind: "drawing", shape: data.shape }
        : null;
    case "coloring":
      return isModelId(data.model)
        ? { ...stamp, kind: "coloring", model: data.model }
        : null;
    case "space":
      return { ...stamp, kind: "space" };
    default:
      return null;
  }
}

function parseDraft(text: string | null): Draft | null {
  const data = text === null ? null : asRecord(text);
  if (!data) return null;
  const { artworkId } = data;
  if (artworkId !== null && typeof artworkId !== "string") return null;
  let content: ArtworkContent | null = null;
  switch (kindOf(data)) {
    case "drawing":
      if (isShape(data.shape) && typeof data.paper === "string") {
        content = { kind: "drawing", shape: data.shape, paper: data.paper };
      }
      break;
    case "coloring":
      if (isModelId(data.model) && typeof data.paint === "string") {
        content = { kind: "coloring", model: data.model, paint: data.paint };
      }
      break;
    case "space": {
      const strokes = parseStrokes(data.strokes);
      if (strokes) content = { kind: "space", strokes };
      break;
    }
  }
  return content ? { artworkId, content } : null;
}

/** The part of the content that goes into meta.json; the rest is the body file. */
const metaFields = (content: ArtworkContent) =>
  content.kind === "drawing"
    ? ({ kind: "drawing", shape: content.shape } as const)
    : content.kind === "coloring"
      ? ({ kind: "coloring", model: content.model } as const)
      : ({ kind: "space" } as const);

const bodyFile = (content: ArtworkContent): { name: string; text: string } =>
  content.kind === "drawing"
    ? { name: "paper.txt", text: content.paper }
    : content.kind === "coloring"
      ? { name: "paint.txt", text: content.paint }
      : {
          name: "strokes.json",
          text: JSON.stringify({ strokes: content.strokes }),
        };

/** The save format is described in docs/adr/0004 and docs/adr/0010. */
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

    load: async (id) => {
      const meta = await readMeta(id);
      if (!meta) return null;
      if (meta.kind === "drawing") {
        const paper = await files.read(`${folder(id)}/paper.txt`);
        return paper === null
          ? null
          : { meta, content: { kind: "drawing", shape: meta.shape, paper } };
      }
      if (meta.kind === "coloring") {
        const paint = await files.read(`${folder(id)}/paint.txt`);
        return paint === null
          ? null
          : { meta, content: { kind: "coloring", model: meta.model, paint } };
      }
      const text = await files.read(`${folder(id)}/strokes.json`);
      const strokes = parseStrokes(
        text === null ? null : asRecord(text)?.strokes,
      );
      return strokes ? { meta, content: { kind: "space", strokes } } : null;
    },

    save: async ({ id, content, thumbnail }) => {
      const existing = id === null ? null : await readMeta(id);
      const now = clock.now();
      const meta: ArtworkMeta = {
        id: existing?.id ?? clock.newId(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        ...metaFields(content),
      };
      const body = bodyFile(content);
      await files.write(`${folder(meta.id)}/${body.name}`, body.text);
      await files.write(`${folder(meta.id)}/thumb.txt`, thumbnail);
      // Meta goes last: a work without it is ignored, so a half-written save never shows up.
      await files.write(
        `${folder(meta.id)}/meta.json`,
        JSON.stringify({ version: ARTWORK_FORMAT_VERSION, ...meta }),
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
        JSON.stringify({
          version: ARTWORK_FORMAT_VERSION,
          artworkId: draft.artworkId,
          ...draft.content,
        }),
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

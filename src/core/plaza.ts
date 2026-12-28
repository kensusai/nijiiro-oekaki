import { SAVE_FORMAT_VERSION } from "./version";

/** How many solids the plaza holds at most. */
export const PLAZA_CAPACITY = 8;

/**
 * One solid standing in the plaza. A work stands there at most once.
 * `u` runs left (-1) to right (1); `v` runs from the front (0) to the back (1). The stage maps
 * these to the floor it can show, so a layout survives turning the device.
 */
export type PlazaPiece = { artworkId: string; u: number; v: number };

/** The grounds the plaza can show, in the order the background button steps through them. */
export const PLAZA_BACKGROUNDS = [
  "rainbow",
  "meadow",
  "forest",
  "water",
  "space",
] as const;

export type PlazaBackground = (typeof PLAZA_BACKGROUNDS)[number];

export type Plaza = { pieces: PlazaPiece[]; background: PlazaBackground };

export const EMPTY_PLAZA: Plaza = { pieces: [], background: "rainbow" };

/** Spots tried for a newly placed solid, front row first. */
const SPOTS: readonly (readonly [number, number])[] = [
  [0, 0.2],
  [-0.6, 0.35],
  [0.6, 0.35],
  [0, 0.7],
  [-0.65, 0.85],
  [0.65, 0.85],
  [-0.3, 0.55],
  [0.3, 0.55],
];

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

export function isPlaced(plaza: Plaza, artworkId: string): boolean {
  return plaza.pieces.some((piece) => piece.artworkId === artworkId);
}

export function isFull(plaza: Plaza): boolean {
  return plaza.pieces.length >= PLAZA_CAPACITY;
}

/**
 * Puts a work into the plaza at the free spot farthest from the solids already there.
 * @returns the same plaza when it is full or the work is already placed.
 */
export function placePiece(plaza: Plaza, artworkId: string): Plaza {
  if (isFull(plaza) || isPlaced(plaza, artworkId)) return plaza;
  let best = SPOTS[0] as readonly [number, number];
  let bestRoom = -1;
  for (const spot of SPOTS) {
    let room = Number.POSITIVE_INFINITY;
    for (const piece of plaza.pieces) {
      // v spans half the range of u, so weigh it double to compare like with like.
      room = Math.min(
        room,
        Math.hypot(piece.u - spot[0], (piece.v - spot[1]) * 2),
      );
    }
    if (room > bestRoom) {
      best = spot;
      bestRoom = room;
    }
  }
  return {
    ...plaza,
    pieces: [...plaza.pieces, { artworkId, u: best[0], v: best[1] }],
  };
}

/** Moves a placed solid; positions outside the floor are pulled back onto it. */
export function movePiece(
  plaza: Plaza,
  artworkId: string,
  u: number,
  v: number,
): Plaza {
  return {
    ...plaza,
    pieces: plaza.pieces.map((piece) =>
      piece.artworkId === artworkId
        ? { artworkId, u: clamp(u, -1, 1), v: clamp(v, 0, 1) }
        : piece,
    ),
  };
}

export function removePiece(plaza: Plaza, artworkId: string): Plaza {
  return {
    ...plaza,
    pieces: plaza.pieces.filter((piece) => piece.artworkId !== artworkId),
  };
}

/** Drops solids whose work no longer exists. */
export function keepExisting(
  plaza: Plaza,
  existingIds: readonly string[],
): Plaza {
  const existing = new Set(existingIds);
  return {
    ...plaza,
    pieces: plaza.pieces.filter((piece) => existing.has(piece.artworkId)),
  };
}

/** The background that follows the current one; after the last comes the first again. */
export function nextBackground(plaza: Plaza): Plaza {
  const at = PLAZA_BACKGROUNDS.indexOf(plaza.background);
  return {
    ...plaza,
    background: PLAZA_BACKGROUNDS[
      (at + 1) % PLAZA_BACKGROUNDS.length
    ] as PlazaBackground,
  };
}

export function serializePlaza(plaza: Plaza): string {
  return JSON.stringify({ version: SAVE_FORMAT_VERSION, ...plaza });
}

/** Reads a stored plaza defensively: anything unexpected is left out rather than trusted. */
export function parsePlaza(text: string | null): Plaza {
  if (text === null) return EMPTY_PLAZA;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null) return EMPTY_PLAZA;
    const { version, pieces, background } = data as Record<string, unknown>;
    if (version !== SAVE_FORMAT_VERSION || !Array.isArray(pieces)) {
      return EMPTY_PLAZA;
    }
    const seen = new Set<string>();
    const kept: PlazaPiece[] = [];
    for (const entry of pieces as unknown[]) {
      if (kept.length >= PLAZA_CAPACITY) break;
      if (typeof entry !== "object" || entry === null) continue;
      const { artworkId, u, v } = entry as Record<string, unknown>;
      if (typeof artworkId !== "string" || seen.has(artworkId)) continue;
      if (typeof u !== "number" || typeof v !== "number") continue;
      if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
      seen.add(artworkId);
      kept.push({ artworkId, u: clamp(u, -1, 1), v: clamp(v, 0, 1) });
    }
    // Files written before backgrounds existed have none; they keep the first one.
    const known = PLAZA_BACKGROUNDS.find((each) => each === background);
    return { pieces: kept, background: known ?? EMPTY_PLAZA.background };
  } catch {
    return EMPTY_PLAZA;
  }
}

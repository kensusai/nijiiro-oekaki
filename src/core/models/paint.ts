import {
  type LathePart,
  profileLengths,
  TILE_MARGIN,
  type Tile,
} from "./lathe";

/** Side of a colouring model's texture, in pixels. */
export const PAINT_SIZE = 1024;

export type PixelRect = { x: number; y: number; width: number; height: number };

/** A tile in texture pixels. */
export function tileRect(tile: Tile, size = PAINT_SIZE): PixelRect {
  return {
    x: tile.x * size,
    y: tile.y * size,
    width: tile.width * size,
    height: tile.height * size,
  };
}

/** The part of a tile the part's surface actually uses (the tile without its margin). */
export function skinRect(tile: Tile, size = PAINT_SIZE): PixelRect {
  const rect = tileRect(tile, size);
  return {
    x: rect.x + rect.width * TILE_MARGIN,
    y: rect.y + rect.height * TILE_MARGIN,
    width: rect.width * (1 - 2 * TILE_MARGIN),
    height: rect.height * (1 - 2 * TILE_MARGIN),
  };
}

/**
 * How big a round pen tip looks on a part's skin. The skin is stretched differently around
 * the part and along it, and more near the ends where the part narrows, so a round tip is
 * an ellipse in texture pixels.
 * @param fromBottom Where along the profile the pen is: 0 at the bottom, 1 at the top.
 * @param tipWidth Width of the pen tip in the model's units.
 */
export function tipRadii(
  part: LathePart,
  fromBottom: number,
  tipWidth: number,
  size = PAINT_SIZE,
): { rx: number; ry: number } {
  const skin = skinRect(part.tile, size);
  const { profile, scale } = part;
  const sideways = (scale[0] + scale[2]) / 2;
  const lengths = profileLengths(profile);

  // Radius of the part where the pen is.
  let radius = 0;
  for (let k = 1; k < profile.length; k++) {
    const from = lengths[k - 1] as number;
    const to = lengths[k] as number;
    if (fromBottom <= to || k === profile.length - 1) {
      const t = to > from ? (fromBottom - from) / (to - from) : 0;
      const r0 = (profile[k - 1] as readonly [number, number])[0];
      const r1 = (profile[k] as readonly [number, number])[0];
      radius = (r0 + (r1 - r0) * Math.min(1, Math.max(0, t))) * sideways;
      break;
    }
  }
  let along = 0;
  for (let k = 1; k < profile.length; k++) {
    const [r0, y0] = profile[k - 1] as readonly [number, number];
    const [r1, y1] = profile[k] as readonly [number, number];
    along += Math.hypot((r1 - r0) * sideways, (y1 - y0) * scale[1]);
  }

  const around = Math.PI * 2 * radius;
  const half = tipWidth / 2;
  return {
    // Near an end the whole way around is shorter than the tip: the tip covers all of it.
    rx: Math.max(
      1,
      Math.min(
        skin.width / 2,
        around > 0 ? (half / around) * skin.width : skin.width / 2,
      ),
    ),
    ry: Math.max(1, along > 0 ? (half / along) * skin.height : 1),
  };
}

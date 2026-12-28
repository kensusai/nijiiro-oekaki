import { buildField } from "./field";
import { type FlatMesh, traceOutline } from "./outline";

/** "balloon" puffs up like a balloon; "cookie" is a flat biscuit with rounded edges. */
export type SolidShape = "balloon" | "cookie";

/** Plain arrays so this module needs no 3D library. Y is up, +Z faces the viewer. */
export type SolidMesh = {
  /** x,y,z triples. The drawing is centred and its longer side spans SOLID_EXTENT units. */
  positions: Float32Array;
  /** u,v pairs into the paper image (v = 0 at the bottom of the paper). */
  uvs: Float32Array;
  /** Vertex index triples, counter-clockwise when seen from outside. */
  indices: Uint32Array;
  /** The first this-many indices form the side facing the viewer; the rest form the back. */
  frontIndexCount: number;
  /** One value per vertex: 0 on the outline rising to 1 a short way inside. For edge shading. */
  edgeFade: Float32Array;
};

export const SOLID_EXTENT = 2;

/** Grid cells per paper side. 128 keeps the mesh under ~70k triangles. */
const GRID_CELLS = 128;
/** Paper size the pixel distances below are tuned for. Other sizes scale in proportion. */
const REFERENCE_PAPER_SIZE = 1024;
/** How tall a balloon gets relative to a perfect half-sphere. */
const BALLOON_PUFF = 0.72;
/** Past this distance from the outline (reference pixels) a balloon stops getting taller. */
const BALLOON_MAX_RADIUS = 260;
/** Half thickness of a cookie at its rounded edge, in reference pixels. */
const COOKIE_HALF_THICKNESS = 30;
/** Width of the rounded edge of a cookie, in reference pixels. */
const COOKIE_EDGE_ROUNDING = 34;
/** Distance from the outline over which `edgeFade` rises from 0 to 1, in reference pixels. */
const EDGE_FADE_WIDTH = 46;
/** Extra height in the middle of a cookie, as a fraction of its thickness. */
const COOKIE_DOME = 0.35;

/**
 * Builds a closed 3D mesh from what is drawn on the paper.
 * @returns null when nothing (or only specks) is drawn.
 */
export function buildSolid(
  rgba: Uint8ClampedArray,
  size: number,
  shape: SolidShape,
): SolidMesh | null {
  const flat = traceOutline(buildField(rgba, size, GRID_CELLS));
  if (!flat) return null;
  return shape === "balloon"
    ? lift(flat, size, balloonHeight, balloonHeight)
    : lift(flat, size, cookieHeight, cookieHeight);
}

type Frame = { centerX: number; centerY: number; scale: number };

function frameOf(flat: FlatMesh): Frame {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let v = 0; v < flat.points.length; v += 2) {
    const x = flat.points[v] as number;
    const y = flat.points[v + 1] as number;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return {
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    scale: SOLID_EXTENT / Math.max(maxX - minX, maxY - minY, 1),
  };
}

function writeVertex(
  out: { positions: Float32Array; uvs: Float32Array },
  index: number,
  x: number,
  y: number,
  z: number,
  frame: Frame,
  size: number,
): void {
  out.positions[index * 3] = (x - frame.centerX) * frame.scale;
  out.positions[index * 3 + 1] = -(y - frame.centerY) * frame.scale;
  out.positions[index * 3 + 2] = z * frame.scale;
  out.uvs[index * 2] = x / size;
  out.uvs[index * 2 + 1] = 1 - y / size;
}

/** Height of a balloon surface at a given distance from the outline: a squashed circle arc. */
export function balloonHeight(rimDistance: number, blobRadius: number): number {
  const radius = Math.min(blobRadius, BALLOON_MAX_RADIUS);
  const d = Math.min(rimDistance, radius);
  return BALLOON_PUFF * Math.sqrt(d * (2 * radius - d));
}

/** Height of a cookie surface: a rounded edge, then nearly flat with a gentle baked dome. */
export function cookieHeight(rimDistance: number, blobRadius: number): number {
  const edge = Math.min(1, rimDistance / COOKIE_EDGE_ROUNDING);
  const rounded = Math.sqrt(1 - (1 - edge) ** 2);
  const dome = COOKIE_DOME * Math.min(1, rimDistance / Math.max(blobRadius, 1));
  return COOKIE_HALF_THICKNESS * (rounded + dome);
}

/**
 * Lifts the flat mesh into a closed solid: `frontHeight` shapes the side facing the viewer and
 * `backHeight` the other side. Both are 0 on the outline, where the two halves share vertices.
 */
function lift(
  flat: FlatMesh,
  size: number,
  frontHeight: (rimDistance: number, blobRadius: number) => number,
  backHeight: (rimDistance: number, blobRadius: number) => number,
): SolidMesh {
  const count = flat.points.length / 2;
  const backOf = new Uint32Array(count);
  let total = count;
  for (let v = 0; v < count; v++) {
    backOf[v] = flat.onRim[v] ? v : total++;
  }
  const out = {
    positions: new Float32Array(total * 3),
    uvs: new Float32Array(total * 2),
  };
  const edgeFade = new Float32Array(total);
  const frame = frameOf(flat);
  const unit = size / REFERENCE_PAPER_SIZE;
  for (let v = 0; v < count; v++) {
    const x = flat.points[v * 2] as number;
    const y = flat.points[v * 2 + 1] as number;
    if (flat.onRim[v]) {
      writeVertex(out, v, x, y, 0, frame, size);
      continue;
    }
    // The height profiles are tuned in reference pixels, so they look the same at any paper size.
    const distance = (flat.rimDistance[v] as number) / unit;
    const radius = (flat.blobRadius[flat.blobOf[v] as number] as number) / unit;
    const front = frontHeight(distance, radius) * unit;
    const back = backHeight(distance, radius) * unit;
    writeVertex(out, v, x, y, front, frame, size);
    writeVertex(out, backOf[v] as number, x, y, -back, frame, size);
    // Thin shapes fade over a shorter distance, so a single stroke is not all "edge".
    const fade = Math.min(
      1,
      distance / Math.min(EDGE_FADE_WIDTH, radius * 0.6),
    );
    edgeFade[v] = fade;
    edgeFade[backOf[v] as number] = fade;
  }

  // Front triangles first, then back, so a renderer can give the two sides different looks.
  const half = flat.triangles.length;
  const indices = new Uint32Array(half * 2);
  for (let t = 0; t < half; t += 3) {
    const a = flat.triangles[t] as number;
    const b = flat.triangles[t + 1] as number;
    const c = flat.triangles[t + 2] as number;
    // Clockwise on the y-down paper is clockwise in y-up space too; reverse for the front.
    indices[t] = a;
    indices[t + 1] = c;
    indices[t + 2] = b;
    indices[half + t] = backOf[a] as number;
    indices[half + t + 1] = backOf[b] as number;
    indices[half + t + 2] = backOf[c] as number;
  }
  return { ...out, indices, frontIndexCount: half, edgeFade };
}

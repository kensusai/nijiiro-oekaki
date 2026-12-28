import { buildField } from "./field";
import { type FlatMesh, traceOutline } from "./outline";

/** "balloon" puffs up like a balloon; "cookie" gets a flat thickness like a cookie. */
export type SolidShape = "balloon" | "cookie";

/** Plain arrays so this module needs no 3D library. Y is up, +Z faces the viewer. */
export type SolidMesh = {
  /** x,y,z triples. The drawing is centred and its longer side spans SOLID_EXTENT units. */
  positions: Float32Array;
  /** u,v pairs into the paper image (v = 0 at the bottom of the paper). */
  uvs: Float32Array;
  /** Vertex index triples, counter-clockwise when seen from outside. */
  indices: Uint32Array;
};

export const SOLID_EXTENT = 2;

/** Grid cells per paper side. 128 keeps the mesh under ~70k triangles. */
const GRID_CELLS = 128;
/** How tall a balloon gets relative to a perfect half-sphere. */
const BALLOON_PUFF = 0.72;
/** Past this distance from the outline (paper pixels) a balloon stops getting taller. */
const BALLOON_MAX_RADIUS = 260;
/** Half thickness of a cookie, in paper pixels. */
const COOKIE_HALF_THICKNESS = 34;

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
  return shape === "balloon" ? inflate(flat, size) : extrude(flat, size);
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

function inflate(flat: FlatMesh, size: number): SolidMesh {
  const count = flat.points.length / 2;
  // Rim vertices are shared by the front and back so the two halves seal.
  const backOf = new Uint32Array(count);
  let total = count;
  for (let v = 0; v < count; v++) {
    backOf[v] = flat.onRim[v] ? v : total++;
  }
  const out = {
    positions: new Float32Array(total * 3),
    uvs: new Float32Array(total * 2),
  };
  const frame = frameOf(flat);
  for (let v = 0; v < count; v++) {
    const x = flat.points[v * 2] as number;
    const y = flat.points[v * 2 + 1] as number;
    const height = flat.onRim[v]
      ? 0
      : balloonHeight(
          flat.rimDistance[v] as number,
          flat.blobRadius[flat.blobOf[v] as number] as number,
        );
    writeVertex(out, v, x, y, height, frame, size);
    if (!flat.onRim[v])
      writeVertex(out, backOf[v] as number, x, y, -height, frame, size);
  }

  const indices = new Uint32Array(flat.triangles.length * 2);
  let at = 0;
  for (let t = 0; t < flat.triangles.length; t += 3) {
    const a = flat.triangles[t] as number;
    const b = flat.triangles[t + 1] as number;
    const c = flat.triangles[t + 2] as number;
    // Clockwise on the y-down paper is clockwise in y-up space too; reverse for the front.
    indices[at++] = a;
    indices[at++] = c;
    indices[at++] = b;
    indices[at++] = backOf[a] as number;
    indices[at++] = backOf[b] as number;
    indices[at++] = backOf[c] as number;
  }
  return { ...out, indices };
}

function extrude(flat: FlatMesh, size: number): SolidMesh {
  const count = flat.points.length / 2;
  const segments = flat.rimSegments.length / 2;
  // Walls get their own vertices so the edge between face and wall stays crisp.
  const total = count * 2 + segments * 4;
  const out = {
    positions: new Float32Array(total * 3),
    uvs: new Float32Array(total * 2),
  };
  const frame = frameOf(flat);
  const half = COOKIE_HALF_THICKNESS;
  for (let v = 0; v < count; v++) {
    const x = flat.points[v * 2] as number;
    const y = flat.points[v * 2 + 1] as number;
    writeVertex(out, v, x, y, half, frame, size);
    writeVertex(out, count + v, x, y, -half, frame, size);
  }

  const indices = new Uint32Array(flat.triangles.length * 2 + segments * 6);
  let at = 0;
  for (let t = 0; t < flat.triangles.length; t += 3) {
    const a = flat.triangles[t] as number;
    const b = flat.triangles[t + 1] as number;
    const c = flat.triangles[t + 2] as number;
    indices[at++] = a;
    indices[at++] = c;
    indices[at++] = b;
    indices[at++] = count + a;
    indices[at++] = count + b;
    indices[at++] = count + c;
  }
  let wall = count * 2;
  for (let s = 0; s < flat.rimSegments.length; s += 2) {
    const p = flat.rimSegments[s] as number;
    const q = flat.rimSegments[s + 1] as number;
    const px = flat.points[p * 2] as number;
    const py = flat.points[p * 2 + 1] as number;
    const qx = flat.points[q * 2] as number;
    const qy = flat.points[q * 2 + 1] as number;
    writeVertex(out, wall, px, py, half, frame, size);
    writeVertex(out, wall + 1, qx, qy, half, frame, size);
    writeVertex(out, wall + 2, qx, qy, -half, frame, size);
    writeVertex(out, wall + 3, px, py, -half, frame, size);
    indices[at++] = wall;
    indices[at++] = wall + 1;
    indices[at++] = wall + 2;
    indices[at++] = wall;
    indices[at++] = wall + 2;
    indices[at++] = wall + 3;
    wall += 4;
  }
  return { ...out, indices };
}

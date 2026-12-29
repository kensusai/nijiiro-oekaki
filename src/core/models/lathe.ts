/**
 * A part of a colouring model: a profile spun around the upright (y) axis, then squashed,
 * turned and moved into place. Spheres, eggs, cylinders and cones are all profiles.
 */
export type LathePart = {
  /** Stable name of the part within its model. */
  id: string;
  /**
   * The outline from bottom to top as [radius, height] pairs. Repeat a point to make a hard
   * edge there (the rim of a cylinder, for example).
   */
  profile: readonly (readonly [number, number])[];
  /** Stretch along x, y and z after spinning. */
  scale: readonly [number, number, number];
  /** Turn around x, then y, then z, in radians. */
  rotation: readonly [number, number, number];
  position: readonly [number, number, number];
  /**
   * Where the part's skin sits on the model's square texture, as fractions of its side
   * (x and y from the top-left corner). Around the part runs left to right, bottom to top
   * of the profile runs bottom to top.
   */
  tile: Tile;
  /** The colour the part starts with. White when left out. */
  base?: string;
};

export type Tile = { x: number; y: number; width: number; height: number };

export type PartMesh = {
  /** x, y, z per vertex, in the model's space. */
  positions: Float32Array;
  normals: Float32Array;
  /** u, v per vertex on the model's texture; v is 0 at the bottom of the image. */
  uvs: Float32Array;
  indices: Uint16Array;
};

/** Steps around the axis. Enough to look round on a phone. */
export const LATHE_SEGMENTS = 32;

/** Part of each tile's edge left unused, so neighbouring tiles never bleed into a part. */
export const TILE_MARGIN = 0.06;

/** A profile for an egg or ball: `steps` points along a half circle of radius 1. */
export function ballProfile(steps = 12): [number, number][] {
  const points: [number, number][] = [];
  for (let k = 0; k <= steps; k++) {
    const angle = -Math.PI / 2 + (Math.PI * k) / steps;
    // Exactly zero at the poles, so the ends close.
    const radius = k === 0 || k === steps ? 0 : Math.cos(angle);
    points.push([radius, Math.sin(angle)]);
  }
  return points;
}

/** Length along the profile up to each point, as a fraction of the whole (0 to 1). */
export function profileLengths(
  profile: readonly (readonly [number, number])[],
): number[] {
  const lengths = [0];
  for (let k = 1; k < profile.length; k++) {
    const [r0, y0] = profile[k - 1] as readonly [number, number];
    const [r1, y1] = profile[k] as readonly [number, number];
    lengths.push((lengths[k - 1] as number) + Math.hypot(r1 - r0, y1 - y0));
  }
  const total = lengths[lengths.length - 1] as number;
  return lengths.map((length) => (total > 0 ? length / total : 0));
}

/** Rotates a vector around x, then y, then z. */
function turn(
  [x, y, z]: readonly [number, number, number],
  [ax, ay, az]: readonly [number, number, number],
): [number, number, number] {
  let [px, py, pz] = [x, y, z];
  [py, pz] = [
    py * Math.cos(ax) - pz * Math.sin(ax),
    py * Math.sin(ax) + pz * Math.cos(ax),
  ];
  [px, pz] = [
    px * Math.cos(ay) + pz * Math.sin(ay),
    -px * Math.sin(ay) + pz * Math.cos(ay),
  ];
  [px, py] = [
    px * Math.cos(az) - py * Math.sin(az),
    px * Math.sin(az) + py * Math.cos(az),
  ];
  return [px, py, pz];
}

/** Builds the triangles of a part, with texture coordinates inside the part's tile. */
export function buildPart(part: LathePart): PartMesh {
  const { profile, scale, rotation, position, tile } = part;
  const rows = profile.length;
  const columns = LATHE_SEGMENTS + 1;
  const lengths = profileLengths(profile);
  const positions = new Float32Array(rows * columns * 3);
  const normals = new Float32Array(rows * columns * 3);
  const uvs = new Float32Array(rows * columns * 2);

  const same = (a: number, b: number) => {
    const p = profile[a];
    const q = profile[b];
    return !!p && !!q && p[0] === q[0] && p[1] === q[1];
  };
  /** Direction of the profile around a point; a repeated point keeps each side's own. */
  const tangentAt = (row: number): [number, number] => {
    let from = Math.max(0, row - 1);
    let to = Math.min(rows - 1, row + 1);
    if (same(row, row + 1)) to = row;
    if (same(row, row - 1)) from = row;
    const [r0, y0] = profile[from] as readonly [number, number];
    const [r1, y1] = profile[to] as readonly [number, number];
    const length = Math.hypot(r1 - r0, y1 - y0) || 1;
    return [(r1 - r0) / length, (y1 - y0) / length];
  };

  const inner = {
    x: tile.x + tile.width * TILE_MARGIN,
    y: tile.y + tile.height * TILE_MARGIN,
    width: tile.width * (1 - 2 * TILE_MARGIN),
    height: tile.height * (1 - 2 * TILE_MARGIN),
  };

  for (let row = 0; row < rows; row++) {
    const [radius, height] = profile[row] as readonly [number, number];
    const [tr, ty] = tangentAt(row);
    for (let column = 0; column < columns; column++) {
      const around = column / LATHE_SEGMENTS;
      const angle = around * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const vertex = row * columns + column;

      const placed = turn(
        [radius * cos * scale[0], height * scale[1], radius * sin * scale[2]],
        rotation,
      );
      positions[vertex * 3] = placed[0] + position[0];
      positions[vertex * 3 + 1] = placed[1] + position[1];
      positions[vertex * 3 + 2] = placed[2] + position[2];

      // The outward normal of the spun profile, corrected for the squash.
      const nx = (ty * cos) / scale[0];
      const ny = -tr / scale[1];
      const nz = (ty * sin) / scale[2];
      const length = Math.hypot(nx, ny, nz) || 1;
      const normal = turn([nx / length, ny / length, nz / length], rotation);
      normals[vertex * 3] = normal[0];
      normals[vertex * 3 + 1] = normal[1];
      normals[vertex * 3 + 2] = normal[2];

      uvs[vertex * 2] = inner.x + around * inner.width;
      // Tiles are measured from the top of the image; texture v runs from the bottom.
      uvs[vertex * 2 + 1] =
        1 - (inner.y + (1 - (lengths[row] as number)) * inner.height);
    }
  }

  const indices: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    if (same(row, row + 1)) continue;
    for (let column = 0; column < LATHE_SEGMENTS; column++) {
      const a = row * columns + column;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return { positions, normals, uvs, indices: new Uint16Array(indices) };
}

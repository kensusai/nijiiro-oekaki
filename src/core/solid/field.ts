/**
 * Turns the paper's alpha channel into a coarse grid of "how much is drawn here" values.
 * Everything downstream (outline, mesh) works on this grid, so cost does not depend on the
 * paper resolution.
 */

/** Alpha above this counts as drawn. Low, so soft pen edges still count. */
const ALPHA_THRESHOLD = 32;
/** Blobs smaller than this many grid nodes are dropped as accidental specks. */
const MIN_BLOB_NODES = 4;
/** Gaps in an outline up to about twice this many nodes wide are bridged when filling it in. */
const GAP_BRIDGE_NODES = 3;

export type Field = {
  /** Nodes per side. The outermost ring is always outside the drawing. */
  nodes: number;
  /** Distance between neighbouring nodes, in paper pixels. */
  cell: number;
  /** Coverage per node, 0..1. A node is inside the shape when its value is >= ISO. */
  values: Float32Array;
  /** Blob id per node (0-based), or -1 for outside nodes. */
  labels: Int32Array;
  blobCount: number;
};

export const ISO = 0.5;

/** Paper-pixel coordinate of node index `k` along one axis. */
export function nodeCoordinate(field: Field, k: number): number {
  return (k - 1) * field.cell;
}

/**
 * @param rgba   Paper pixels, 4 bytes each, row by row.
 * @param size   Paper side length in pixels.
 * @param cells  Grid cells per paper side. More cells give a smoother outline and a heavier mesh.
 */
export function buildField(
  rgba: Uint8ClampedArray,
  size: number,
  cells: number,
): Field {
  const cell = size / cells;
  const nodes = cells + 3;
  const values = new Float32Array(nodes * nodes);

  // Summed-area table of drawn pixels, for constant-time window averages.
  const stride = size + 1;
  const sums = new Uint32Array(stride * stride);
  for (let y = 0; y < size; y++) {
    let row = 0;
    for (let x = 0; x < size; x++) {
      if ((rgba[(y * size + x) * 4 + 3] ?? 0) > ALPHA_THRESHOLD) row += 1;
      sums[(y + 1) * stride + x + 1] = (sums[y * stride + x + 1] ?? 0) + row;
    }
  }
  const drawnIn = (x0: number, y0: number, x1: number, y1: number): number =>
    (sums[y1 * stride + x1] ?? 0) -
    (sums[y0 * stride + x1] ?? 0) -
    (sums[y1 * stride + x0] ?? 0) +
    (sums[y0 * stride + x0] ?? 0);
  const clamp = (value: number) =>
    Math.min(size, Math.max(0, Math.round(value)));

  for (let j = 1; j < nodes - 1; j++) {
    for (let i = 1; i < nodes - 1; i++) {
      const cx = (i - 1) * cell;
      const cy = (j - 1) * cell;
      const x0 = clamp(cx - cell);
      const x1 = clamp(cx + cell);
      const y0 = clamp(cy - cell);
      const y1 = clamp(cy + cell);
      // Divide by the full window so shapes cut by the paper edge still close there.
      values[j * nodes + i] = drawnIn(x0, y0, x1, y1) / (4 * cell * cell);
    }
  }

  fillEnclosedAreas(values, nodes);
  const { labels, blobCount } = labelBlobs(values, nodes);
  return { nodes, cell, values, labels, blobCount };
}

/**
 * An outline drawn without colouring it in still becomes a solid shape, and a small gap in the
 * outline does not stop that: the outline is thickened to bridge gaps, the enclosed area is
 * found, and that area is shrunk back so it ends where the real strokes are.
 */
function fillEnclosedAreas(values: Float32Array, nodes: number): void {
  const drawn = new Uint8Array(nodes * nodes);
  for (let at = 0; at < values.length; at++) {
    drawn[at] = (values[at] ?? 0) >= ISO ? 1 : 0;
  }
  const thickened = grow(drawn, nodes, GAP_BRIDGE_NODES, 1);

  // Flood from a corner (always outside); whatever the flood cannot reach is enclosed.
  const enclosed = new Uint8Array(nodes * nodes).fill(1);
  const queue = new Int32Array(nodes * nodes);
  let head = 0;
  let tail = 0;
  enclosed[0] = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const at = queue[head++] as number;
    const x = at % nodes;
    const y = (at - x) / nodes;
    const visit = (nx: number, ny: number) => {
      if (nx < 0 || ny < 0 || nx >= nodes || ny >= nodes) return;
      const next = ny * nodes + nx;
      if (!enclosed[next] || thickened[next]) return;
      enclosed[next] = 0;
      queue[tail++] = next;
    };
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }

  // The outermost ring is outside by definition. Without this, thickening that reaches the
  // grid border would leave the border marked as enclosed and the shape would never close.
  for (let k = 0; k < nodes; k++) {
    enclosed[k] = 0;
    enclosed[(nodes - 1) * nodes + k] = 0;
    enclosed[k * nodes] = 0;
    enclosed[k * nodes + nodes - 1] = 0;
  }
  const shrunk = grow(enclosed, nodes, GAP_BRIDGE_NODES, 0);
  for (let at = 0; at < values.length; at++) {
    if (shrunk[at] && !drawn[at]) values[at] = 1;
  }
}

/**
 * Spreads cells equal to `value` outward by `radius` nodes (a square neighbourhood):
 * value 1 thickens the shape, value 0 shrinks it.
 */
function grow(
  source: Uint8Array,
  nodes: number,
  radius: number,
  value: 0 | 1,
): Uint8Array {
  const pass = (
    input: Uint8Array,
    step: number,
    lineOf: (at: number) => number,
  ): Uint8Array => {
    const output = new Uint8Array(input);
    for (let at = 0; at < input.length; at++) {
      if (input[at] !== value) continue;
      for (let k = -radius; k <= radius; k++) {
        const to = at + k * step;
        if (to >= 0 && to < input.length && lineOf(to) === lineOf(at))
          output[to] = value;
      }
    }
    return output;
  };
  const acrossRows = pass(source, 1, (at) => Math.floor(at / nodes));
  return pass(acrossRows, nodes, (at) => at % nodes);
}

function labelBlobs(
  values: Float32Array,
  nodes: number,
): { labels: Int32Array; blobCount: number } {
  const labels = new Int32Array(nodes * nodes).fill(-1);
  const queue = new Int32Array(nodes * nodes);
  let blobCount = 0;
  for (let start = 0; start < values.length; start++) {
    if ((values[start] ?? 0) < ISO || labels[start] !== -1) continue;
    let head = 0;
    let tail = 0;
    labels[start] = blobCount;
    queue[tail++] = start;
    while (head < tail) {
      const at = queue[head++] as number;
      const x = at % nodes;
      const y = (at - x) / nodes;
      // Diagonal neighbours count: the outline tracer joins diagonal nodes too.
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= nodes || ny >= nodes) continue;
          const next = ny * nodes + nx;
          if ((values[next] ?? 0) < ISO || labels[next] !== -1) continue;
          labels[next] = blobCount;
          queue[tail++] = next;
        }
      }
    }
    if (tail < MIN_BLOB_NODES) {
      for (let k = 0; k < tail; k++) {
        const at = queue[k] as number;
        values[at] = 0;
        labels[at] = -1;
      }
    } else {
      blobCount += 1;
    }
  }
  return { labels, blobCount };
}

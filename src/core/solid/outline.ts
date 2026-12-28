import { type Field, ISO, nodeCoordinate } from "./field";

/** A flat triangulation of everything drawn, with a smooth (sub-cell) outline. */
export type FlatMesh = {
  /** x,y pairs in paper pixels. */
  points: Float32Array;
  /** 1 for vertices that sit on the outline. */
  onRim: Uint8Array;
  /** Blob id per vertex. */
  blobOf: Int32Array;
  /** Vertex index triples. On screen (y down) they run clockwise. */
  triangles: Uint32Array;
  /** Vertex index pairs along the outline. Walking a pair, the shape is on the right on screen. */
  rimSegments: Uint32Array;
  /** Distance from each vertex to the outline, in paper pixels. 0 on the rim. */
  rimDistance: Float32Array;
  /** Largest rimDistance within each blob. */
  blobRadius: Float32Array;
};

/**
 * Marching squares with filled cells: fully-inside cells become two triangles, cells cut by the
 * outline become a polygon whose cut points are interpolated along the cell edges.
 */
export function traceOutline(field: Field): FlatMesh | null {
  const { nodes, values, labels } = field;
  const points: number[] = [];
  const onRim: number[] = [];
  const blobOf: number[] = [];
  const triangles: number[] = [];
  const rimSegments: number[] = [];

  const nodeVertex = new Int32Array(nodes * nodes).fill(-1);
  // Cut points are shared between the two cells that touch an edge.
  const cutRight = new Int32Array(nodes * nodes).fill(-1);
  const cutDown = new Int32Array(nodes * nodes).fill(-1);
  /** For each node, the nearest cut point found so far (vertex index), or -1. */
  const nearestCut = new Int32Array(nodes * nodes).fill(-1);

  const inside = (node: number) => (values[node] ?? 0) >= ISO;

  const vertexAtNode = (node: number): number => {
    const known = nodeVertex[node] as number;
    if (known !== -1) return known;
    const x = node % nodes;
    const y = (node - x) / nodes;
    const index = points.length / 2;
    points.push(nodeCoordinate(field, x), nodeCoordinate(field, y));
    onRim.push(0);
    blobOf.push(labels[node] as number);
    nodeVertex[node] = index;
    return index;
  };

  const vertexAtCut = (a: number, b: number): number => {
    const first = Math.min(a, b);
    const second = Math.max(a, b);
    const table = second - first === 1 ? cutRight : cutDown;
    const known = table[first] as number;
    if (known !== -1) return known;
    const va = values[first] ?? 0;
    const vb = values[second] ?? 0;
    // Keep the cut off the nodes themselves: a cut that lands on a node makes zero-area triangles.
    const t = Math.min(0.9, Math.max(0.1, (ISO - va) / (vb - va)));
    const ax = first % nodes;
    const ay = (first - ax) / nodes;
    const bx = second % nodes;
    const by = (second - bx) / nodes;
    const index = points.length / 2;
    points.push(
      nodeCoordinate(field, ax + (bx - ax) * t),
      nodeCoordinate(field, ay + (by - ay) * t),
    );
    onRim.push(1);
    const insideNode = inside(first) ? first : second;
    blobOf.push(labels[insideNode] as number);
    table[first] = index;
    nearestCut[insideNode] = index;
    return index;
  };

  const polygon: number[] = [];
  const isCut: boolean[] = [];
  for (let y = 0; y < nodes - 1; y++) {
    for (let x = 0; x < nodes - 1; x++) {
      const corners = [
        y * nodes + x,
        y * nodes + x + 1,
        (y + 1) * nodes + x + 1,
        (y + 1) * nodes + x,
      ] as const;
      polygon.length = 0;
      isCut.length = 0;
      for (let k = 0; k < 4; k++) {
        const here = corners[k] as number;
        const next = corners[(k + 1) % 4] as number;
        if (inside(here)) {
          polygon.push(vertexAtNode(here));
          isCut.push(false);
        }
        if (inside(here) !== inside(next)) {
          polygon.push(vertexAtCut(here, next));
          isCut.push(true);
        }
      }
      if (polygon.length < 3) continue;
      // Every vertex lies on the cell border in order, so the polygon is convex: fan it.
      for (let k = 1; k < polygon.length - 1; k++) {
        triangles.push(
          polygon[0] as number,
          polygon[k] as number,
          polygon[k + 1] as number,
        );
      }
      for (let k = 0; k < polygon.length; k++) {
        const after = (k + 1) % polygon.length;
        if (isCut[k] && isCut[after]) {
          rimSegments.push(polygon[k] as number, polygon[after] as number);
        }
      }
    }
  }

  if (triangles.length === 0) return null;

  const pointArray = new Float32Array(points);
  const rimDistance = measureRimDistance(
    field,
    pointArray,
    nodeVertex,
    nearestCut,
  );
  const blobRadius = new Float32Array(field.blobCount);
  for (let v = 0; v < rimDistance.length; v++) {
    const blob = blobOf[v] as number;
    blobRadius[blob] = Math.max(blobRadius[blob] ?? 0, rimDistance[v] ?? 0);
  }

  return {
    points: pointArray,
    onRim: new Uint8Array(onRim),
    blobOf: new Int32Array(blobOf),
    triangles: new Uint32Array(triangles),
    rimSegments: new Uint32Array(rimSegments),
    rimDistance,
    blobRadius,
  };
}

/**
 * Distance from every inside node to the outline. Each node remembers its nearest cut point and
 * neighbours pass theirs along, sweeping forward and backward until the answers settle.
 */
function measureRimDistance(
  field: Field,
  points: Float32Array,
  nodeVertex: Int32Array,
  nearestCut: Int32Array,
): Float32Array {
  const { nodes } = field;
  const distanceTo = (node: number, cut: number): number => {
    const x = nodeCoordinate(field, node % nodes);
    const y = nodeCoordinate(field, Math.floor(node / nodes));
    return Math.hypot(
      (points[cut * 2] ?? 0) - x,
      (points[cut * 2 + 1] ?? 0) - y,
    );
  };
  // Nodes next to several cuts start with whichever was created last; pick the closest instead.
  const adopt = (node: number, from: number) => {
    const candidate = nearestCut[from] as number;
    if (candidate === -1) return;
    const current = nearestCut[node] as number;
    if (
      current === -1 ||
      distanceTo(node, candidate) < distanceTo(node, current)
    ) {
      nearestCut[node] = candidate;
    }
  };
  const offsets = [
    -nodes - 1,
    -nodes,
    -nodes + 1,
    -1,
    1,
    nodes - 1,
    nodes,
    nodes + 1,
  ];
  for (let pass = 0; pass < 2; pass++) {
    for (let node = 0; node < nodeVertex.length; node++) {
      if (nodeVertex[node] === -1) continue;
      for (const offset of offsets) {
        const from = node + offset;
        if (from >= 0 && from < nodeVertex.length && nodeVertex[from] !== -1)
          adopt(node, from);
      }
    }
    for (let node = nodeVertex.length - 1; node >= 0; node--) {
      if (nodeVertex[node] === -1) continue;
      for (const offset of offsets) {
        const from = node + offset;
        if (from >= 0 && from < nodeVertex.length && nodeVertex[from] !== -1)
          adopt(node, from);
      }
    }
  }

  const rimDistance = new Float32Array(points.length / 2);
  for (let node = 0; node < nodeVertex.length; node++) {
    const vertex = nodeVertex[node] as number;
    if (vertex === -1) continue;
    const cut = nearestCut[node] as number;
    rimDistance[vertex] = cut === -1 ? field.cell : distanceTo(node, cut);
  }
  return rimDistance;
}

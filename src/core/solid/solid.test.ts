import { expect, test } from "vitest";
import { buildSolid, SOLID_EXTENT, type SolidMesh } from "./solid";

const SIZE = 256;

/** Paints an RGBA paper where `drawn(x, y)` says whether a pixel is drawn. */
function paper(drawn: (x: number, y: number) => boolean): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (drawn(x, y)) rgba[(y * SIZE + x) * 4 + 3] = 255;
    }
  }
  return rgba;
}

const disc = (cx: number, cy: number, r: number) => (x: number, y: number) =>
  Math.hypot(x - cx, y - cy) <= r;

const key = (mesh: SolidMesh, v: number) =>
  [0, 1, 2]
    .map((k) => (mesh.positions[v * 3 + k] as number).toFixed(4))
    .join(",");

/** True when every edge is used once in each direction: a closed surface with no holes. */
function isWatertight(mesh: SolidMesh): boolean {
  const edges = new Map<string, number>();
  for (let t = 0; t < mesh.indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const from = key(mesh, mesh.indices[t + k] as number);
      const to = key(mesh, mesh.indices[t + ((k + 1) % 3)] as number);
      edges.set(`${from}>${to}`, (edges.get(`${from}>${to}`) ?? 0) + 1);
    }
  }
  for (const [edge, count] of edges) {
    const [from, to] = edge.split(">");
    if (count !== 1 || edges.get(`${to}>${from}`) !== 1) return false;
  }
  return true;
}

/** Signed volume is positive when triangles face outward. */
function signedVolume(mesh: SolidMesh): number {
  let volume = 0;
  const p = mesh.positions;
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = (mesh.indices[t] as number) * 3;
    const b = (mesh.indices[t + 1] as number) * 3;
    const c = (mesh.indices[t + 2] as number) * 3;
    volume +=
      ((p[a] as number) *
        ((p[b + 1] as number) * (p[c + 2] as number) -
          (p[b + 2] as number) * (p[c + 1] as number)) -
        (p[a + 1] as number) *
          ((p[b] as number) * (p[c + 2] as number) -
            (p[b + 2] as number) * (p[c] as number)) +
        (p[a + 2] as number) *
          ((p[b] as number) * (p[c + 1] as number) -
            (p[b + 1] as number) * (p[c] as number))) /
      6;
  }
  return volume;
}

function extent(
  mesh: SolidMesh,
  axis: 0 | 1 | 2,
): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (let v = axis; v < mesh.positions.length; v += 3) {
    min = Math.min(min, mesh.positions[v] as number);
    max = Math.max(max, mesh.positions[v] as number);
  }
  return { min, max };
}

test("an empty paper gives no solid", () => {
  expect(
    buildSolid(
      paper(() => false),
      SIZE,
      "balloon",
    ),
  ).toBeNull();
});

test("a tiny speck gives no solid", () => {
  expect(buildSolid(paper(disc(100, 100, 1)), SIZE, "balloon")).toBeNull();
});

test.each(["balloon", "cookie"] as const)(
  "a disc becomes a closed, outward-facing %s",
  (shape) => {
    const mesh = buildSolid(paper(disc(128, 128, 80)), SIZE, shape);
    expect(mesh).not.toBeNull();
    if (!mesh) return;
    expect(isWatertight(mesh)).toBe(true);
    expect(signedVolume(mesh)).toBeGreaterThan(0);
    const x = extent(mesh, 0);
    expect(x.max - x.min).toBeCloseTo(SOLID_EXTENT, 1);
    for (const uv of mesh.uvs) {
      expect(uv).toBeGreaterThanOrEqual(0);
      expect(uv).toBeLessThanOrEqual(1);
    }
  },
);

test("a balloon is tallest in the middle, flat at the rim and the same front and back", () => {
  const mesh = buildSolid(paper(disc(128, 128, 80)), SIZE, "balloon");
  if (!mesh) throw new Error("expected a mesh");
  const z = extent(mesh, 2);
  expect(z.max).toBeGreaterThan(0.5);
  expect(z.min).toBeCloseTo(-z.max, 5);
  let tallest = 0;
  for (let v = 0; v < mesh.positions.length; v += 3) {
    if (
      (mesh.positions[v + 2] as number) >
      (mesh.positions[tallest + 2] as number)
    )
      tallest = v;
  }
  expect(
    Math.hypot(
      mesh.positions[tallest] as number,
      mesh.positions[tallest + 1] as number,
    ),
  ).toBeLessThan(0.2);
});

test("a cookie is thin, rounded at the edge and nearly flat on top", () => {
  const cookie = buildSolid(paper(disc(128, 128, 80)), SIZE, "cookie");
  const balloon = buildSolid(paper(disc(128, 128, 80)), SIZE, "balloon");
  if (!cookie || !balloon) throw new Error("expected a mesh");
  const top = extent(cookie, 2).max;
  expect(top).toBeLessThan(extent(balloon, 2).max / 2);
  // Away from the edge the top barely changes height.
  let lowestInterior = Number.POSITIVE_INFINITY;
  for (let v = 0; v < cookie.positions.length; v += 3) {
    const z = cookie.positions[v + 2] as number;
    const fromCenter = Math.hypot(
      cookie.positions[v] as number,
      cookie.positions[v + 1] as number,
    );
    if (z > 0 && fromCenter < 0.4) lowestInterior = Math.min(lowestInterior, z);
  }
  expect(lowestInterior).toBeGreaterThan(top * 0.75);
});

test("the front triangles come first and face the viewer", () => {
  const mesh = buildSolid(paper(disc(128, 128, 80)), SIZE, "cookie");
  if (!mesh) throw new Error("expected a mesh");
  expect(mesh.frontIndexCount).toBe(mesh.indices.length / 2);
  for (let t = 0; t < mesh.indices.length; t++) {
    const z = mesh.positions[(mesh.indices[t] as number) * 3 + 2] as number;
    if (t < mesh.frontIndexCount) expect(z).toBeGreaterThanOrEqual(0);
    else expect(z).toBeLessThanOrEqual(0);
  }
});

test("edge fade is 0 on the outline and 1 in the middle", () => {
  const mesh = buildSolid(paper(disc(128, 128, 80)), SIZE, "cookie");
  if (!mesh) throw new Error("expected a mesh");
  expect(mesh.edgeFade.length).toBe(mesh.positions.length / 3);
  let middle = 0;
  for (let v = 0; v < mesh.edgeFade.length; v++) {
    const z = mesh.positions[v * 3 + 2] as number;
    if (z === 0) expect(mesh.edgeFade[v]).toBe(0);
    const fromCenter = Math.hypot(
      mesh.positions[v * 3] as number,
      mesh.positions[v * 3 + 1] as number,
    );
    if (fromCenter < 0.1) middle = Math.max(middle, mesh.edgeFade[v] as number);
  }
  expect(middle).toBe(1);
});

test("an outline that is not coloured in is filled", () => {
  const ring = (x: number, y: number) => {
    const d = Math.hypot(x - 128, y - 128);
    return d <= 80 && d >= 68;
  };
  const mesh = buildSolid(paper(ring), SIZE, "balloon");
  if (!mesh) throw new Error("expected a mesh");
  const z = extent(mesh, 2);
  // A thin tube would stay low; a filled disc rises like the solid disc does.
  expect(z.max).toBeGreaterThan(0.5);
  expect(isWatertight(mesh)).toBe(true);
});

test("an outline with a small gap is still filled, and a wide-open one is not", () => {
  const arc = (openDegrees: number) => (x: number, y: number) => {
    const d = Math.hypot(x - 128, y - 128);
    const angle = Math.abs((Math.atan2(y - 128, x - 128) * 180) / Math.PI);
    return d <= 80 && d >= 68 && angle > openDegrees / 2;
  };
  const height = (openDegrees: number) => {
    const mesh = buildSolid(paper(arc(openDegrees)), SIZE, "balloon");
    if (!mesh) throw new Error("expected a mesh");
    expect(isWatertight(mesh)).toBe(true);
    return extent(mesh, 2).max;
  };
  expect(height(6)).toBeGreaterThan(0.5);
  expect(height(120)).toBeLessThan(0.3);
});

test("two separate shapes stay closed and a shape cut by the paper edge still closes", () => {
  const two = (x: number, y: number) =>
    disc(70, 128, 40)(x, y) || disc(190, 128, 40)(x, y);
  for (const drawn of [two, disc(0, 128, 60)]) {
    for (const shape of ["balloon", "cookie"] as const) {
      const mesh = buildSolid(paper(drawn), SIZE, shape);
      if (!mesh) throw new Error("expected a mesh");
      expect(isWatertight(mesh)).toBe(true);
      expect(signedVolume(mesh)).toBeGreaterThan(0);
    }
  }
});

test("a full-size paper is converted quickly", () => {
  const size = 1024;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x - 512, y - 512) <= 400)
        rgba[(y * size + x) * 4 + 3] = 255;
    }
  }
  const start = performance.now();
  const mesh = buildSolid(rgba, size, "balloon");
  const elapsed = performance.now() - start;
  expect(mesh).not.toBeNull();
  // The requirement is 3 s on the phone; a laptop should be far below that.
  expect(elapsed).toBeLessThan(500);
});

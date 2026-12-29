import { describe, expect, it } from "vitest";
import { ballProfile, buildPart, profileLengths, TILE_MARGIN } from "./lathe";
import { isModelId, MODEL_IDS } from "./modelIds";
import { availableModels } from "./models";

describe("lathe", () => {
  it("measures the way along a profile from 0 to 1", () => {
    expect(
      profileLengths([
        [0, 0],
        [1, 0],
        [1, 3],
      ]),
    ).toEqual([0, 0.25, 1]);
  });

  it("builds a ball whose points lie on its surface, with outward normals", () => {
    const mesh = buildPart({
      id: "ball",
      profile: ballProfile(),
      scale: [2, 2, 2],
      rotation: [0, 0, 0],
      position: [1, 0, 0],
      tile: { x: 0, y: 0, width: 1, height: 1 },
    });
    for (let v = 0; v < mesh.positions.length / 3; v++) {
      const x = (mesh.positions[v * 3] as number) - 1;
      const y = mesh.positions[v * 3 + 1] as number;
      const z = mesh.positions[v * 3 + 2] as number;
      expect(Math.hypot(x, y, z)).toBeCloseTo(2, 4);
      const dot =
        (x * (mesh.normals[v * 3] as number) +
          y * (mesh.normals[v * 3 + 1] as number) +
          z * (mesh.normals[v * 3 + 2] as number)) /
        2;
      // Normals come from neighbouring profile points, so they are close, not exact.
      expect(dot).toBeGreaterThan(0.98);
    }
    expect(mesh.indices.length % 3).toBe(0);
    expect(Math.max(...mesh.indices)).toBeLessThan(mesh.positions.length / 3);
  });

  it("keeps a part's skin inside its tile, clear of the edges", () => {
    const tile = { x: 0.5, y: 0.25, width: 0.5, height: 0.25 };
    const mesh = buildPart({
      id: "part",
      profile: ballProfile(),
      scale: [1, 1, 1],
      rotation: [0, 0, 0],
      position: [0, 0, 0],
      tile,
    });
    for (let v = 0; v < mesh.uvs.length / 2; v++) {
      const u = mesh.uvs[v * 2] as number;
      const fromTop = 1 - (mesh.uvs[v * 2 + 1] as number);
      expect(u).toBeGreaterThanOrEqual(
        tile.x + tile.width * TILE_MARGIN - 1e-6,
      );
      expect(u).toBeLessThanOrEqual(
        tile.x + tile.width * (1 - TILE_MARGIN) + 1e-6,
      );
      expect(fromTop).toBeGreaterThanOrEqual(
        tile.y + tile.height * TILE_MARGIN - 1e-6,
      );
      expect(fromTop).toBeLessThanOrEqual(
        tile.y + tile.height * (1 - TILE_MARGIN) + 1e-6,
      );
    }
  });
});

describe("models", () => {
  it("has a model for every id", () => {
    expect(availableModels().map((model) => model.id)).toEqual([...MODEL_IDS]);
  });

  // Saved colourings depend on which part has which tile (docs/adr/0010). If this fails
  // after a release, do not update the snapshot: add a new model id instead.
  it("keeps every part on the tile it had", () => {
    expect(
      availableModels().map((model) => ({
        id: model.id,
        parts: model.parts.map((part) => [
          part.id,
          part.tile.x,
          part.tile.y,
          part.tile.width,
          part.tile.height,
        ]),
      })),
    ).toMatchSnapshot();
  });

  for (const model of availableModels()) {
    it(`${model.id}: has a known id and uniquely named parts`, () => {
      expect(isModelId(model.id)).toBe(true);
      const ids = model.parts.map((part) => part.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it(`${model.id}: tiles stay on the texture and do not overlap`, () => {
      const tiles = model.parts.map((part) => part.tile);
      for (const tile of tiles) {
        expect(tile.x).toBeGreaterThanOrEqual(0);
        expect(tile.y).toBeGreaterThanOrEqual(0);
        expect(tile.x + tile.width).toBeLessThanOrEqual(1);
        expect(tile.y + tile.height).toBeLessThanOrEqual(1);
      }
      for (let a = 0; a < tiles.length; a++) {
        for (let b = a + 1; b < tiles.length; b++) {
          const p = tiles[a];
          const q = tiles[b];
          if (!p || !q) continue;
          const apart =
            p.x + p.width <= q.x + 1e-9 ||
            q.x + q.width <= p.x + 1e-9 ||
            p.y + p.height <= q.y + 1e-9 ||
            q.y + q.height <= p.y + 1e-9;
          expect(apart).toBe(true);
        }
      }
    });
  }
});

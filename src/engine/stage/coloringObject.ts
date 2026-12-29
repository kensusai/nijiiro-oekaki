import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  SRGBColorSpace,
  type WebGLRenderer,
} from "three";
import { buildPart } from "../../core/models/lathe";
import type { ModelDefinition } from "../../core/models/models";
import { tileRect } from "../../core/models/paint";

export type ColoringObject = {
  /** Add this to a scene. Each child mesh is one part; `userData.part` is its index. */
  root: Group;
  /** Call after the paint canvas changed, so the model shows it. */
  refresh: () => void;
  /** Frees GPU resources. The paint canvas is the caller's. */
  release: () => void;
};

/** Paints a model's skin as it is before the child touches it: white, with a few parts coloured. */
export function paintBase(
  ink: CanvasRenderingContext2D,
  model: ModelDefinition,
): void {
  const size = ink.canvas.width;
  ink.fillStyle = "#ffffff";
  ink.fillRect(0, 0, size, size);
  for (const part of model.parts) {
    if (!part.base) continue;
    const tile = tileRect(part.tile, size);
    ink.fillStyle = part.base;
    ink.fillRect(tile.x, tile.y, tile.width, tile.height);
  }
}

/**
 * Makes the 3D object of a colouring model. Every part shares one texture, which shows the
 * given canvas; each part's skin is its own tile of it.
 */
export function buildColoringObject(
  renderer: WebGLRenderer,
  model: ModelDefinition,
  paint: HTMLCanvasElement,
): ColoringObject {
  const texture = new CanvasTexture(paint);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // Tiles of different parts sit side by side; smaller copies of the texture would mix them.
  texture.generateMipmaps = false;
  const material = new MeshPhysicalMaterial({
    map: texture,
    roughness: 0.42,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
  });

  const root = new Group();
  const geometries: BufferGeometry[] = [];
  model.parts.forEach((part, index) => {
    const mesh = buildPart(part);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(mesh.positions, 3));
    geometry.setAttribute("normal", new BufferAttribute(mesh.normals, 3));
    geometry.setAttribute("uv", new BufferAttribute(mesh.uvs, 2));
    geometry.setIndex(new BufferAttribute(mesh.indices, 1));
    geometries.push(geometry);
    const object = new Mesh(geometry, material);
    object.userData.part = index;
    object.castShadow = true;
    root.add(object);
  });

  return {
    root,
    refresh: () => {
      texture.needsUpdate = true;
    },
    release: () => {
      for (const geometry of geometries) geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

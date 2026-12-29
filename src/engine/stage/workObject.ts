import type { Object3D, WebGLRenderer } from "three";
import type { ArtworkContent } from "../../core/artworkStore";
import type { ModelDefinition } from "../../core/models/models";
import { buildSolid, type SolidShape } from "../../core/solid/solid";
import type { SpaceStroke } from "../../core/space/strokes";
import { buildColoringObject } from "./coloringObject";
import { createSolidKit } from "./solidObject";
import { buildSpaceObject, releaseStrokeObject } from "./spaceObject";

/**
 * A work, ready to be shown in 3D. Every stage (the sculpt view, the plaza, the camera view)
 * takes works in this one form, so a new kind of work only has to be taught to this file.
 */
export type WorkSource =
  | {
      kind: "drawing";
      shape: SolidShape;
      /** The drawing; it is laid over the solid. */
      paper: HTMLCanvasElement;
    }
  | {
      kind: "coloring";
      model: ModelDefinition;
      /** The painted skin, the size of the model's texture. */
      paint: HTMLCanvasElement;
    }
  | { kind: "space"; strokes: readonly SpaceStroke[] };

/**
 * What the app needs from a work that is open in its own 3D screen (a colouring or a space
 * work), to save it or to show it in another stage.
 */
export type WorkHandle = {
  /** The work as it is saved, or null when there is nothing to save yet. */
  content: () => ArtworkContent | null;
  /** A small picture of the work as it looks now, as a PNG data URL. */
  thumbnail: () => string;
  /** The work for another stage to show, or null when there is nothing to show yet. */
  source: () => WorkSource | null;
};

export type WorkKit = {
  /**
   * Makes the 3D object for a work.
   * @param skinSize Side of the texture in pixels, for stages that show many works at once.
   * @returns null when the work has nothing to show (for example, an empty drawing).
   */
  build: (source: WorkSource, skinSize?: number) => Object3D | null;
  /** Frees the GPU resources of an object made by `build`. */
  release: (object: Object3D) => void;
  dispose: () => void;
};

/** Builds the 3D objects of works for one renderer. */
export function createWorkKit(renderer: WebGLRenderer): WorkKit {
  const solids = createSolidKit(renderer);
  const releases = new WeakMap<Object3D, () => void>();

  return {
    build: (source, skinSize) => {
      if (source.kind === "coloring") {
        const object = buildColoringObject(
          renderer,
          source.model,
          source.paint,
        );
        releases.set(object.root, object.release);
        return object.root;
      }
      if (source.kind === "space") {
        if (source.strokes.length === 0) return null;
        const object = buildSpaceObject(source.strokes);
        releases.set(object, () => releaseStrokeObject(object));
        return object;
      }
      const { paper, shape } = source;
      const pixels = paper
        .getContext("2d")
        ?.getImageData(0, 0, paper.width, paper.height, { colorSpace: "srgb" });
      const mesh = pixels ? buildSolid(pixels.data, paper.width, shape) : null;
      if (!mesh) return null;
      const solid = solids.build(
        mesh,
        paper,
        shape === "cookie" ? "baked" : "glossy",
        skinSize,
      );
      releases.set(solid, () => solids.release(solid));
      return solid;
    },
    release: (object) => {
      releases.get(object)?.();
      releases.delete(object);
    },
    dispose: () => solids.dispose(),
  };
}

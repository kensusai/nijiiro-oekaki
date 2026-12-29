import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { ModelDefinition } from "../../core/models/models";
import { PAINT_SIZE } from "../../core/models/paint";
import { buildColoringObject } from "./coloringObject";

/**
 * Draws a small picture of each model, uncoloured, for the picker.
 * One renderer makes them all and is thrown away, so the picker needs no 3D canvas of its own.
 * @returns PNG data URLs with a transparent background, in the order of `models`.
 */
export function renderModelPreviews(
  models: readonly ModelDefinition[],
  size = 256,
): string[] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(size, size, false);

  const scene = new Scene();
  scene.add(
    new HemisphereLight(new Color("#ffffff"), new Color("#b9a8ff"), 1.5),
  );
  scene.add(new AmbientLight(new Color("#ffffff"), 0.35));
  const sun = new DirectionalLight(new Color("#ffffff"), 2);
  sun.position.set(2.5, 6, 4);
  scene.add(sun);
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.5, 5.6);
  camera.lookAt(0, 0, 0);

  const blank = document.createElement("canvas");
  blank.width = PAINT_SIZE;
  blank.height = PAINT_SIZE;
  const ink = blank.getContext("2d");
  if (ink) {
    ink.fillStyle = "#ffffff";
    ink.fillRect(0, 0, PAINT_SIZE, PAINT_SIZE);
  }

  const pictures = models.map((model) => {
    const object = buildColoringObject(renderer, model, blank);
    // Turned a little, so the picture shows the model has depth.
    object.root.rotation.set(0.12, -0.55, 0);
    scene.add(object.root);
    renderer.render(scene, camera);
    const picture = canvas.toDataURL("image/png");
    scene.remove(object.root);
    object.release();
    return picture;
  });

  renderer.dispose();
  renderer.forceContextLoss();
  return pictures;
}

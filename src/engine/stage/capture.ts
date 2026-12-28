import type { Camera, Scene, WebGLRenderer } from "three";

/** Colours of the vertical gradient put behind a captured scene, top first. */
export type CaptureBackdrop = readonly [string, string];

/**
 * Takes a picture of the scene as a PNG data URL. The 3D canvas is transparent (the page shows
 * through), so a picture needs a backdrop of its own.
 */
export function captureScene(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  backdrop: CaptureBackdrop,
): string {
  // Render now: the drawing buffer is only readable until the browser shows the frame.
  renderer.render(scene, camera);
  const source = renderer.domElement;
  const picture = document.createElement("canvas");
  picture.width = source.width;
  picture.height = source.height;
  const context = picture.getContext("2d");
  if (!context) return "";
  const fill = context.createLinearGradient(0, 0, 0, picture.height);
  fill.addColorStop(0, backdrop[0]);
  fill.addColorStop(1, backdrop[1]);
  context.fillStyle = fill;
  context.fillRect(0, 0, picture.width, picture.height);
  context.drawImage(source, 0, 0);
  return picture.toDataURL("image/png");
}

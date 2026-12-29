import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  WebGLRenderer,
} from "three";
import {
  angleDelta,
  movePlacement,
  PLACEMENT_START,
  type Placement,
  pinchPlacement,
} from "../../core/overlay";
import type { SolidMesh } from "../../core/solid/solid";
import { type CaptureBehind, captureSceneOver } from "./capture";
import { poseReaction, type Reaction, startReaction } from "./reactions";
import {
  createSolidKit,
  type SolidFinish,
  type SolidObject,
} from "./solidObject";

export type { CaptureBehind };

export type CameraStageOptions = {
  /** Called about once per second with the measured frames per second. */
  onFps?: (fps: number) => void;
  /** Called when the child taps the solid and it starts to react. */
  onSolidTap?: () => void;
};

export type CameraStage = {
  /** Shows a solid in the middle of the screen, replacing the current one. */
  setSolid: (
    mesh: SolidMesh,
    paper: HTMLCanvasElement,
    finish: SolidFinish,
  ) => void;
  /** Takes a picture of the solid over the given picture (a frame of the camera). */
  capture: (behind: CaptureBehind) => string;
  /** Stops rendering and releases GPU resources. */
  dispose: () => void;
};

const MAX_PIXEL_RATIO = 2;
const FIELD_OF_VIEW = 40;
const CAMERA_DISTANCE = 8;
/** The solid leans a little towards the viewer, so its thickness shows from the start. */
const TILT = 0.18;
const POP_SECONDS = 0.45;
const TAP_MAX_MS = 280;
const TAP_MAX_MOVE = 12;

/**
 * A solid with nothing around it, to lay over the camera picture: no floor, no backdrop.
 * One finger moves the solid; two fingers resize it and turn it around its upright axis.
 * The canvas is transparent; the page puts the camera picture behind it.
 */
export function createCameraStage(
  canvas: HTMLCanvasElement,
  options: CameraStageOptions = {},
): CameraStage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 50);
  camera.position.set(0, 0, CAMERA_DISTANCE);
  camera.lookAt(0, 0, 0);

  scene.add(
    new HemisphereLight(new Color("#ffffff"), new Color("#c9c2e8"), 1.6),
  );
  scene.add(new AmbientLight(new Color("#ffffff"), 0.4));
  const sun = new DirectionalLight(new Color("#ffffff"), 2);
  sun.position.set(2.5, 6, 5);
  scene.add(sun);

  const pivot = new Group();
  scene.add(pivot);
  // Tap reactions move this inner group, so they never fight the fingers moving `pivot`.
  const actor = new Group();
  pivot.add(actor);

  const kit = createSolidKit(renderer);
  let solid: SolidObject | null = null;
  let placement: Placement = PLACEMENT_START;
  let popStart = 0;
  /** Half the height and width of what the camera sees at the solid's distance. */
  let halfHeight = 1;
  let halfWidth = 1;

  const disposeSolid = () => {
    if (!solid) return;
    actor.remove(solid);
    kit.release(solid);
    solid = null;
  };

  const setSolid: CameraStage["setSolid"] = (mesh, paper, finish) => {
    disposeSolid();
    solid = kit.build(mesh, paper, finish);
    actor.add(solid);
    placement = PLACEMENT_START;
    popStart = performance.now();
  };

  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Pull back on narrow (portrait) screens so the solid opens at a similar size on screen.
    camera.position.z = CAMERA_DISTANCE / Math.min(1, camera.aspect * 1.5);
    camera.updateProjectionMatrix();
    halfHeight = Math.tan((FIELD_OF_VIEW * Math.PI) / 360) * camera.position.z;
    halfWidth = halfHeight * camera.aspect;
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const pointers = new Map<number, { x: number; y: number }>();
  const twoFingers = (): { distance: number; angle: number } | null => {
    const [a, b] = [...pointers.values()];
    if (!a || !b) return null;
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    };
  };
  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();
  let press: { x: number; y: number; at: number } | null = null;
  let reaction: Reaction | null = null;
  let reactionCount = 0;

  const tapAt = (clientX: number, clientY: number) => {
    if (!solid || reaction) return;
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointerNdc, camera);
    if (raycaster.intersectObject(solid).length === 0) return;
    reaction = startReaction(reactionCount, performance.now());
    reactionCount += 1;
    options.onSolidTap?.();
  };

  const onPointerDown = (event: PointerEvent) => {
    press =
      pointers.size === 0
        ? { x: event.clientX, y: event.clientY, at: performance.now() }
        : null;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = twoFingers();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      placement = movePlacement(
        placement,
        ((event.clientX - last.x) / rect.width) * 2,
        (-(event.clientY - last.y) / rect.height) * 2,
      );
    } else if (pointers.size === 2 && before && before.distance > 0) {
      const after = twoFingers();
      if (!after) return;
      // Fingers turning clockwise on the screen turn the solid the same way seen from above.
      placement = pinchPlacement(
        placement,
        after.distance / before.distance,
        -angleDelta(before.angle, after.angle),
      );
    }
  };
  const onPointerEnd = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (!press || event.type !== "pointerup") {
      press = null;
      return;
    }
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    const quick = performance.now() - press.at <= TAP_MAX_MS;
    press = null;
    if (quick && moved <= TAP_MAX_MOVE) tapAt(event.clientX, event.clientY);
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);

  const pose = (now: number) => {
    pivot.position.set(placement.x * halfWidth, placement.y * halfHeight, 0);
    pivot.rotation.set(TILT, placement.turn, 0);
    // Overshoot slightly, then settle, so the solid "pops" into the room.
    const t = Math.min(1, (now - popStart) / (POP_SECONDS * 1000));
    const pop = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
    pivot.scale.setScalar(placement.scale * Math.max(0.01, pop));
    if (!poseReaction(actor, reaction, now)) reaction = null;
  };

  let frames = 0;
  let windowStart = performance.now();
  renderer.setAnimationLoop((now) => {
    pose(now);
    renderer.render(scene, camera);
    frames += 1;
    if (now - windowStart >= 1000) {
      options.onFps?.(Math.round((frames * 1000) / (now - windowStart)));
      frames = 0;
      windowStart = now;
    }
  });

  return {
    setSolid,
    capture: (behind) => captureSceneOver(renderer, scene, camera, behind),
    dispose: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      disposeSolid();
      kit.dispose();
      renderer.dispose();
    },
  };
}

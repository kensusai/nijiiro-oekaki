import {
  AmbientLight,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  WebGLRenderer,
} from "three";
import { createHistory } from "../../core/history";
import type { LathePart } from "../../core/models/lathe";
import type { ModelDefinition } from "../../core/models/models";
import {
  PAINT_SIZE,
  skinRect,
  tileRect,
  tipRadii,
} from "../../core/models/paint";
import { type CaptureBackdrop, captureScene } from "./capture";
import {
  buildColoringObject,
  type ColoringObject,
  paintBase,
} from "./coloringObject";

/** "fill" colours a whole part with a tap; "pen" draws on the surface. */
export type ColoringTool = "fill" | "pen";

export type ColoringStageOptions = {
  /** Called when the paint changed or undo/redo became possible or impossible. */
  onChange?: (state: { canUndo: boolean; canRedo: boolean }) => void;
  /** Called when a part was filled or a pen line was started, for sound. */
  onPaint?: (tool: ColoringTool) => void;
  /** Called about once per second with the measured frames per second. */
  onFps?: (fps: number) => void;
};

export type ColoringStage = {
  /**
   * Shows a model to colour, replacing the current one.
   * @param paint A saved skin to continue from (an image the size of the texture), or null
   *   to start as the model comes: white, with its face.
   */
  setModel: (model: ModelDefinition, paint: CanvasImageSource | null) => void;
  setTool: (tool: ColoringTool) => void;
  setColor: (hex: string) => void;
  /** Width of the pen tip, in the model's units (the models are about 2 units tall). */
  setPenWidth: (width: number) => void;
  undo: () => void;
  redo: () => void;
  /** The skin as painted so far. Save it; do not draw on it. */
  getPaint: () => HTMLCanvasElement;
  capture: (backdrop: CaptureBackdrop) => string;
  /** A small square picture of the model as it looks now, with a clear background. */
  thumbnail: (size: number) => string;
  /** Stops or restarts drawing frames; stop while the screen is hidden. */
  setRunning: (running: boolean) => void;
  dispose: () => void;
};

const MAX_PIXEL_RATIO = 2;
const CAMERA_DISTANCE = 6.5;
const ROTATE_SPEED = 0.01;
const MAX_TILT = 1.1;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.2;
const FLOOR_Y = -1.12;
const TAP_MAX_MS = 320;
const TAP_MAX_MOVE = 12;
const UNDO_STEPS = 30;
/** How far below the model the camera aims on a tall screen, in the model's units. */
const TALL_SCREEN_DROP = 0.7;
/** Screens narrower than this (width over height) have the controls under the model. */
const TALL_SCREEN = 0.8;
/** Each undo step keeps a copy of the whole skin; this bounds what they may use together. */
const UNDO_BYTES = 96 * 1024 * 1024;

type Hit = { part: number; x: number; y: number; fromBottom: number };

/**
 * A ready-made model the child colours. Touching the model paints (with the pen) or fills a
 * part (with a tap); dragging beside the model turns it; two fingers turn and resize it.
 */
export function createColoringStage(
  canvas: HTMLCanvasElement,
  options: ColoringStageOptions = {},
): ColoringStage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0.6, CAMERA_DISTANCE);
  camera.lookAt(0, 0, 0);

  scene.add(
    new HemisphereLight(new Color("#ffffff"), new Color("#b9a8ff"), 1.5),
  );
  scene.add(new AmbientLight(new Color("#ffffff"), 0.35));
  const sun = new DirectionalLight(new Color("#ffffff"), 2);
  sun.position.set(2.5, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 14;
  sun.shadow.camera.left = -3;
  sun.shadow.camera.right = 3;
  sun.shadow.camera.top = 3;
  sun.shadow.camera.bottom = -3;
  sun.shadow.radius = 6;
  scene.add(sun);

  const floorGeometry = new CircleGeometry(2.4, 48);
  const floorMaterial = new ShadowMaterial({
    color: new Color("#5a3fc0"),
    opacity: 0.22,
  });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  scene.add(floor);

  const pivot = new Group();
  scene.add(pivot);

  // The skin of the model. Everything the child paints lands here.
  const paint = document.createElement("canvas");
  paint.width = PAINT_SIZE;
  paint.height = PAINT_SIZE;
  const ink = paint.getContext("2d", { willReadFrequently: true });

  let model: ModelDefinition | null = null;
  let object: ColoringObject | null = null;
  let tool: ColoringTool = "fill";
  let color = "#ff5d7a";
  let penWidth = 0.12;
  let zoom = 1;
  let aimDrop = 0;

  const history = createHistory<{ before: ImageData; after: ImageData }>({
    maxEntries: UNDO_STEPS,
    maxBytes: UNDO_BYTES,
    sizeOf: (step) => step.before.data.length + step.after.data.length,
  });
  const snapshot = () =>
    ink?.getImageData(0, 0, PAINT_SIZE, PAINT_SIZE, { colorSpace: "srgb" }) ??
    null;
  const notify = () =>
    options.onChange?.({
      canUndo: history.canUndo(),
      canRedo: history.canRedo(),
    });
  /** The skin as it was when the current pen line or fill began. */
  let before: ImageData | null = null;
  const commit = () => {
    const after = snapshot();
    if (before && after) history.push({ before, after });
    before = null;
    notify();
  };

  const setModel: ColoringStage["setModel"] = (next, saved) => {
    if (object) {
      pivot.remove(object.root);
      object.release();
    }
    model = next;
    if (ink) {
      paintBase(ink, next);
      if (saved) ink.drawImage(saved, 0, 0, PAINT_SIZE, PAINT_SIZE);
    }
    object = buildColoringObject(renderer, next, paint);
    pivot.add(object.root);
    pivot.rotation.set(0, 0, 0);
    zoom = 1;
  };

  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = CAMERA_DISTANCE / Math.min(1, camera.aspect * 1.5);
    // The controls cover the lower part of a tall screen: aim lower, so the model shows
    // higher up.
    aimDrop = camera.aspect < TALL_SCREEN ? TALL_SCREEN_DROP : 0;
    camera.lookAt(0, -aimDrop, 0);
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();
  /** The spot on the model's skin under a screen point, if the point is on the model. */
  const hitAt = (clientX: number, clientY: number): Hit | null => {
    if (!object || !model) return null;
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointerNdc, camera);
    const hit = raycaster.intersectObject(object.root)[0];
    const index: unknown = hit?.object.userData.part;
    const part = typeof index === "number" ? model.parts[index] : undefined;
    if (!hit?.uv || typeof index !== "number" || !part) return null;
    const skin = skinRect(part.tile);
    const y = (1 - hit.uv.y) * PAINT_SIZE;
    return {
      part: index,
      x: hit.uv.x * PAINT_SIZE,
      y,
      fromBottom: 1 - (y - skin.y) / skin.height,
    };
  };

  /** One touch of the pen tip. The tip also shows on the other side of the skin's seam. */
  const stamp = (part: LathePart, x: number, y: number, fromBottom: number) => {
    if (!ink) return;
    const skin = skinRect(part.tile);
    const { rx, ry } = tipRadii(part, fromBottom, penWidth);
    for (const shift of [0, skin.width, -skin.width]) {
      ink.beginPath();
      ink.ellipse(x + shift, y, rx, ry, 0, 0, Math.PI * 2);
      ink.fill();
    }
  };

  /** Draws from one skin point to the next on the same part, the short way around. */
  const stroke = (part: LathePart, from: Hit | null, to: Hit) => {
    if (!ink) return;
    const tile = tileRect(part.tile);
    const skin = skinRect(part.tile);
    ink.save();
    ink.beginPath();
    ink.rect(tile.x, tile.y, tile.width, tile.height);
    ink.clip();
    ink.fillStyle = color;
    if (!from) {
      stamp(part, to.x, to.y, to.fromBottom);
    } else {
      let dx = to.x - from.x;
      if (dx > skin.width / 2) dx -= skin.width;
      if (dx < -skin.width / 2) dx += skin.width;
      const dy = to.y - from.y;
      const { rx, ry } = tipRadii(part, to.fromBottom, penWidth);
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(dx, dy) / Math.max(1, Math.min(rx, ry) / 2)),
      );
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        stamp(
          part,
          from.x + dx * t,
          from.y + dy * t,
          from.fromBottom + (to.fromBottom - from.fromBottom) * t,
        );
      }
    }
    ink.restore();
    object?.refresh();
  };

  const fill = (part: LathePart) => {
    if (!ink) return;
    const tile = tileRect(part.tile);
    ink.fillStyle = color;
    ink.fillRect(tile.x, tile.y, tile.width, tile.height);
    object?.refresh();
  };

  type Gesture =
    { kind: "pen"; last: Hit | null } | { kind: "turn" } | { kind: "pinch" };
  const pointers = new Map<number, { x: number; y: number }>();
  let gesture: Gesture | null = null;
  let press: { x: number; y: number; at: number; hit: Hit | null } | null =
    null;
  const pinchDistance = (): number => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const turnBy = (dx: number, dy: number) => {
    pivot.rotation.y += dx * ROTATE_SPEED;
    pivot.rotation.x = Math.min(
      MAX_TILT,
      Math.max(-MAX_TILT, pivot.rotation.x + dy * ROTATE_SPEED),
    );
  };

  const onPointerDown = (event: PointerEvent) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size >= 2) {
      // A second finger means "turn", never "paint": finish any pen line as it is.
      if (gesture?.kind === "pen") commit();
      gesture = { kind: "pinch" };
      press = null;
      return;
    }
    const hit = hitAt(event.clientX, event.clientY);
    press = { x: event.clientX, y: event.clientY, at: performance.now(), hit };
    const part = hit && model ? model.parts[hit.part] : undefined;
    if (tool === "pen" && hit && part) {
      before = snapshot();
      stroke(part, null, hit);
      options.onPaint?.("pen");
      gesture = { kind: "pen", last: hit };
    } else {
      gesture = { kind: "turn" };
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const distanceBefore = pinchDistance();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!gesture) return;
    if (gesture.kind === "pinch") {
      if (pointers.size < 2) return;
      // Each finger contributes half of the turn, so two fingers moving together turn once.
      turnBy((event.clientX - last.x) / 2, (event.clientY - last.y) / 2);
      if (distanceBefore > 0) {
        zoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, (zoom * pinchDistance()) / distanceBefore),
        );
      }
    } else if (gesture.kind === "turn") {
      turnBy(event.clientX - last.x, event.clientY - last.y);
    } else {
      const hit = hitAt(event.clientX, event.clientY);
      const part = hit && model ? model.parts[hit.part] : undefined;
      if (!hit || !part) {
        // Off the model: lift the pen, and put it down again where it comes back on.
        gesture.last = null;
        return;
      }
      // Crossing onto another part starts fresh there; skins of parts do not connect.
      stroke(part, gesture.last?.part === hit.part ? gesture.last : null, hit);
      gesture.last = hit;
    }
  };

  const onPointerEnd = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    const ended = gesture;
    const pressed = press;
    if (pointers.size === 0) {
      gesture = null;
      press = null;
    }
    if (ended?.kind === "pen") {
      commit();
      return;
    }
    if (ended?.kind !== "turn" || !pressed || event.type !== "pointerup")
      return;
    const moved = Math.hypot(
      event.clientX - pressed.x,
      event.clientY - pressed.y,
    );
    const quick = performance.now() - pressed.at <= TAP_MAX_MS;
    const part =
      pressed.hit && model ? model.parts[pressed.hit.part] : undefined;
    if (tool === "fill" && quick && moved <= TAP_MAX_MOVE && part) {
      before = snapshot();
      fill(part);
      options.onPaint?.("fill");
      commit();
    }
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);

  const restore = (image: ImageData | undefined) => {
    if (!image || !ink) return;
    ink.putImageData(image, 0, 0);
    object?.refresh();
    notify();
  };

  let frames = 0;
  let windowStart = performance.now();
  const frame = (now: number) => {
    pivot.scale.setScalar(zoom);
    pivot.position.y = Math.sin(now / 900) * 0.03;
    renderer.render(scene, camera);
    frames += 1;
    if (now - windowStart >= 1000) {
      options.onFps?.(Math.round((frames * 1000) / (now - windowStart)));
      frames = 0;
      windowStart = now;
    }
  };
  renderer.setAnimationLoop(frame);

  const thumbnail: ColoringStage["thumbnail"] = (size) => {
    // The model in the middle of the picture: without the drop that makes room for controls.
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    camera.lookAt(0, -aimDrop, 0);
    const picture = document.createElement("canvas");
    picture.width = size;
    picture.height = size;
    // The middle square of the view, where the model is.
    const side = Math.min(canvas.width, canvas.height);
    picture
      .getContext("2d")
      ?.drawImage(
        canvas,
        (canvas.width - side) / 2,
        (canvas.height - side) / 2,
        side,
        side,
        0,
        0,
        size,
        size,
      );
    return picture.toDataURL("image/png");
  };

  return {
    setModel,
    setTool: (next) => {
      tool = next;
    },
    setColor: (hex) => {
      color = hex;
    },
    setPenWidth: (width) => {
      penWidth = width;
    },
    undo: () => restore(history.undo()?.before),
    redo: () => restore(history.redo()?.after),
    getPaint: () => paint,
    capture: (backdrop) => captureScene(renderer, scene, camera, backdrop),
    thumbnail,
    setRunning: (running) => renderer.setAnimationLoop(running ? frame : null),
    dispose: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      if (object) {
        pivot.remove(object.root);
        object.release();
      }
      floorGeometry.dispose();
      floorMaterial.dispose();
      renderer.dispose();
    },
  };
}

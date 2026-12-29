import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { createHistory } from "../../core/history";
import {
  extendLine,
  isSpaceFull,
  pointOnBoard,
  SPACE_HALF,
} from "../../core/space/board";
import type { SpaceStroke } from "../../core/space/strokes";
import { type CaptureBackdrop, captureScene } from "./capture";
import { buildStrokeObject, releaseStrokeObject } from "./spaceObject";

export type SpaceState = {
  canUndo: boolean;
  canRedo: boolean;
  /** True when nothing is drawn. */
  empty: boolean;
  /** True when the work holds as much as it may; the pen then stops drawing. */
  full: boolean;
};

export type SpaceStageOptions = {
  /** Called when the lines changed or undo/redo became possible or impossible. */
  onChange?: (state: SpaceState) => void;
  /** Called when a line is started, for sound. */
  onDraw?: () => void;
  /** Called about once per second with the measured frames per second. */
  onFps?: (fps: number) => void;
};

export type SpaceStage = {
  /** Shows these lines, replacing what is there, and forgets the undo history. */
  setStrokes: (strokes: readonly SpaceStroke[]) => void;
  /** The lines drawn so far. Do not change them. */
  getStrokes: () => readonly SpaceStroke[];
  setColor: (hex: string) => void;
  /** Thickness of the line, in the space's units (the box is 2 across). */
  setWidth: (width: number) => void;
  undo: () => void;
  redo: () => void;
  /** Removes every line. It can be undone. */
  clear: () => void;
  /** Turns the space an eighth of the way round, for children who cannot use two fingers. */
  turn: () => void;
  capture: (backdrop: CaptureBackdrop) => string;
  /** A small square picture of the lines as they look now, with a clear background. */
  thumbnail: (size: number) => string;
  /** Stops or restarts drawing frames; stop while the screen is hidden. */
  setRunning: (running: boolean) => void;
  dispose: () => void;
};

const MAX_PIXEL_RATIO = 2;
const CAMERA_DISTANCE = 6.2;
const ROTATE_SPEED = 0.01;
const MAX_TILT = 1.2;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2;
const TURN_STEP = Math.PI / 4;
/** How fast a button turn catches up with its target, per second. */
const TURN_EASE = 9;
const UNDO_STEPS = 60;
/** How far below the box's middle the camera sits on a tall screen, in the space's units. */
const TALL_SCREEN_DROP = 0.75;
/** Screens narrower than this (width over height) have the controls under the box. */
const TALL_SCREEN = 0.8;

/**
 * A box of empty space the child draws lines in. One finger draws on a see-through sheet
 * through the middle of the box that faces the viewer; two fingers (or the turn button) turn
 * the box, and the sheet with it, so the next lines go in another direction.
 */
export function createSpaceStage(
  canvas: HTMLCanvasElement,
  options: SpaceStageOptions = {},
): SpaceStage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 0, CAMERA_DISTANCE);
  camera.lookAt(0, 0, 0);

  scene.add(
    new HemisphereLight(new Color("#ffffff"), new Color("#b9a8ff"), 1.5),
  );
  scene.add(new AmbientLight(new Color("#ffffff"), 0.4));
  const sun = new DirectionalLight(new Color("#ffffff"), 2);
  sun.position.set(2.5, 6, 4);
  scene.add(sun);

  // Everything that turns together: the frame of the box and the lines.
  const pivot = new Group();
  pivot.rotation.set(0.3, -0.5, 0);
  scene.add(pivot);
  let targetTurn = pivot.rotation.y;

  const side = SPACE_HALF * 2;
  const boxGeometry = new BoxGeometry(side, side, side);
  const frameGeometry = new EdgesGeometry(boxGeometry);
  const frameMaterial = new LineBasicMaterial({
    color: new Color("#ffffff"),
    transparent: true,
    opacity: 0.85,
  });
  const frame3d = new LineSegments(frameGeometry, frameMaterial);
  pivot.add(frame3d);
  const floorGeometry = new PlaneGeometry(side, side);
  const floorMaterial = new MeshBasicMaterial({
    color: new Color("#ffffff"),
    transparent: true,
    opacity: 0.28,
    side: DoubleSide,
    depthWrite: false,
  });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -SPACE_HALF;
  pivot.add(floor);

  // The sheet the finger draws on; shown faintly while a line is being drawn.
  const sheetMaterial = new MeshBasicMaterial({
    color: new Color("#ffffff"),
    transparent: true,
    opacity: 0.16,
    side: DoubleSide,
    depthWrite: false,
  });
  const sheet = new Mesh(floorGeometry, sheetMaterial);
  sheet.visible = false;
  scene.add(sheet);

  const lines = new Group();
  pivot.add(lines);

  let strokes: SpaceStroke[] = [];
  let color = "#ff5d7a";
  let width = 0.08;
  let zoom = 1;
  type Step = { before: SpaceStroke[]; after: SpaceStroke[] };
  // Steps share their lines with each other, so their size does not need counting.
  const newHistory = () =>
    createHistory<Step>({
      maxEntries: UNDO_STEPS,
      maxBytes: Number.MAX_SAFE_INTEGER,
      sizeOf: () => 0,
    });
  let history = newHistory();

  const notify = () =>
    options.onChange?.({
      canUndo: history.canUndo(),
      canRedo: history.canRedo(),
      empty: strokes.length === 0,
      full: isSpaceFull(strokes),
    });

  /** Rebuilds every line. Used when the whole set changes, not while drawing. */
  const show = (next: SpaceStroke[]) => {
    for (const child of [...lines.children]) {
      lines.remove(child);
      releaseStrokeObject(child as Group);
    }
    strokes = next;
    for (const stroke of strokes) lines.add(buildStrokeObject(stroke));
    notify();
  };
  /** Replaces the lines as one step that can be undone. */
  const change = (next: SpaceStroke[]) => {
    history.push({ before: strokes, after: next });
    show(next);
  };

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = CAMERA_DISTANCE / Math.min(1, camera.aspect * 1.25);
    // The controls cover the lower part of a tall screen: look from lower down, so the box
    // shows higher up. The view stays level, so the drawing sheet stays upright.
    camera.position.y = camera.aspect < TALL_SCREEN ? -TALL_SCREEN_DROP : 0;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();
  const origin = new Vector3();
  const direction = new Vector3();
  const facing = new Vector3();
  /** The point of the box under a screen point, on the sheet that faces the viewer. */
  const pointAt = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointerNdc, camera);
    // Work in the box's own space, so the point stays put when the box is turned.
    pivot.updateMatrixWorld();
    origin.copy(raycaster.ray.origin);
    pivot.worldToLocal(origin);
    direction.copy(raycaster.ray.origin).add(raycaster.ray.direction);
    pivot.worldToLocal(direction).sub(origin);
    camera.getWorldDirection(facing);
    facing.add(pivot.getWorldPosition(new Vector3()));
    pivot.worldToLocal(facing).normalize();
    return pointOnBoard(
      [origin.x, origin.y, origin.z],
      [direction.x, direction.y, direction.z],
      [facing.x, facing.y, facing.z],
    );
  };

  type Gesture =
    | { kind: "draw"; stroke: SpaceStroke; object: Group; dirty: boolean }
    | { kind: "turn" };
  const pointers = new Map<number, { x: number; y: number }>();
  let gesture: Gesture | null = null;
  const pinchDistance = (): number => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const finishLine = () => {
    if (gesture?.kind !== "draw") return;
    const { stroke, object } = gesture;
    lines.remove(object);
    releaseStrokeObject(object);
    sheet.visible = false;
    gesture = null;
    change([...strokes, stroke]);
  };

  const onPointerDown = (event: PointerEvent) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size >= 2) {
      // A second finger means "turn": the line drawn so far is kept as it is.
      finishLine();
      gesture = { kind: "turn" };
      return;
    }
    const point = pointAt(event.clientX, event.clientY);
    if (!point || isSpaceFull(strokes, 1)) return;
    const stroke: SpaceStroke = { color, width, points: [...point] };
    const object = buildStrokeObject(stroke);
    lines.add(object);
    sheet.visible = true;
    gesture = { kind: "draw", stroke, object, dirty: false };
    options.onDraw?.();
  };

  const onPointerMove = (event: PointerEvent) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = pinchDistance();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture?.kind === "turn" && pointers.size >= 2) {
      // Each finger contributes half, so two fingers moving together turn once.
      pivot.rotation.y += ((event.clientX - last.x) / 2) * ROTATE_SPEED;
      targetTurn = pivot.rotation.y;
      pivot.rotation.x = Math.min(
        MAX_TILT,
        Math.max(
          -MAX_TILT,
          pivot.rotation.x + ((event.clientY - last.y) / 2) * ROTATE_SPEED,
        ),
      );
      if (before > 0) {
        zoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, (zoom * pinchDistance()) / before),
        );
      }
    } else if (gesture?.kind === "draw") {
      const { stroke } = gesture;
      if (isSpaceFull(strokes, stroke.points.length / 3)) return;
      const point = pointAt(event.clientX, event.clientY);
      if (point && extendLine(stroke.points, point)) gesture.dirty = true;
    }
  };

  const onPointerEnd = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (gesture?.kind === "draw") finishLine();
    else if (pointers.size === 0) gesture = null;
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);

  let previous = performance.now();
  let frames = 0;
  let windowStart = previous;
  const frame = (now: number) => {
    const delta = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (gesture?.kind !== "turn") {
      pivot.rotation.y +=
        (targetTurn - pivot.rotation.y) * Math.min(1, TURN_EASE * delta);
    }
    pivot.scale.setScalar(zoom);
    sheet.scale.setScalar(zoom);
    // The line being drawn is rebuilt at most once a frame, however fast the finger moves.
    if (gesture?.kind === "draw" && gesture.dirty) {
      lines.remove(gesture.object);
      releaseStrokeObject(gesture.object);
      gesture.object = buildStrokeObject(gesture.stroke);
      lines.add(gesture.object);
      gesture.dirty = false;
    }
    renderer.render(scene, camera);
    frames += 1;
    if (now - windowStart >= 1000) {
      options.onFps?.(Math.round((frames * 1000) / (now - windowStart)));
      frames = 0;
      windowStart = now;
    }
  };
  renderer.setAnimationLoop(frame);

  const thumbnail: SpaceStage["thumbnail"] = (size) => {
    // Just the lines, in the middle of the picture: no sheet, no box, no drop for the controls.
    sheet.visible = false;
    frame3d.visible = false;
    floor.visible = false;
    const drop = camera.position.y;
    camera.position.y = 0;
    renderer.render(scene, camera);
    camera.position.y = drop;
    frame3d.visible = true;
    floor.visible = true;
    const picture = document.createElement("canvas");
    picture.width = size;
    picture.height = size;
    const square = Math.min(canvas.width, canvas.height);
    picture
      .getContext("2d")
      ?.drawImage(
        canvas,
        (canvas.width - square) / 2,
        (canvas.height - square) / 2,
        square,
        square,
        0,
        0,
        size,
        size,
      );
    return picture.toDataURL("image/png");
  };

  return {
    setStrokes: (next) => {
      // A fresh history: undo must not bring back another work's lines.
      history = newHistory();
      show([...next]);
    },
    getStrokes: () => strokes,
    setColor: (hex) => {
      color = hex;
    },
    setWidth: (next) => {
      width = next;
    },
    undo: () => {
      const step = history.undo();
      if (step) show(step.before);
    },
    redo: () => {
      const step = history.redo();
      if (step) show(step.after);
    },
    clear: () => {
      if (strokes.length > 0) change([]);
    },
    turn: () => {
      targetTurn += TURN_STEP;
    },
    capture: (backdrop) => captureScene(renderer, scene, camera, backdrop),
    thumbnail,
    setRunning: (running) => {
      previous = performance.now();
      renderer.setAnimationLoop(running ? frame : null);
    },
    dispose: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      for (const child of [...lines.children]) {
        releaseStrokeObject(child as Group);
      }
      boxGeometry.dispose();
      frameGeometry.dispose();
      frameMaterial.dispose();
      floorGeometry.dispose();
      floorMaterial.dispose();
      sheetMaterial.dispose();
      renderer.dispose();
    },
  };
}

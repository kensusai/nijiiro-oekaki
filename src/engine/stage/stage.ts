import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  RingGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from "three";
import type { SolidMesh } from "../../core/solid/solid";
import {
  type CaptureBackdrop,
  captureScene,
  type FrameRecorder,
  startRecording,
} from "./capture";
import { poseReaction, type Reaction, startReaction } from "./reactions";
import {
  createSolidKit,
  type SolidFinish,
  type SolidObject,
} from "./solidObject";

export type { SolidFinish };

export type StageOptions = {
  /** Called about once per second with the measured frames per second. */
  onFps?: (fps: number) => void;
  /** Called when the child taps the solid and it starts to react. */
  onSolidTap?: () => void;
};

export type Stage = {
  /**
   * Shows a solid, replacing the current one.
   * @param paper The drawing; it is laid over the solid. Undrawn areas take the finish's base colour.
   */
  setSolid: (
    mesh: SolidMesh,
    paper: HTMLCanvasElement,
    finish: SolidFinish,
  ) => void;
  /** Takes a picture of the scene as a PNG data URL, over a backdrop of the given colours. */
  capture: (backdrop: CaptureBackdrop) => string;
  /**
   * Records a video of the solid turning slowly to one side and the other, over a backdrop of
   * the given colours.
   * Touches are ignored meanwhile.
   * @param onProgress Called every frame with 0 to 1.
   * @returns the video, or null when this device cannot record or nothing is shown.
   */
  recordSway: (
    backdrop: CaptureBackdrop,
    onProgress: (progress: number) => void,
  ) => Promise<Blob | null>;
  /** Stops rendering and releases GPU resources. */
  dispose: () => void;
};

/** Device pixel ratios above this cost fill rate without a visible gain on phones. */
const MAX_PIXEL_RATIO = 2;
const ROTATE_SPEED = 0.01;
const AUTO_SPIN = 0.4;
const CAMERA_DISTANCE = 6;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2;
const FLOAT_HEIGHT = 0.6;
/** How far below the solid the camera aims on a wide screen, in world units. */
const WIDE_AIM_DROP = 0.55;
const FLOOR_Y = -0.9;
/** Seconds the solid takes to pop in after it is set. */
const POP_SECONDS = 0.45;
/** Length of a recorded video, and how far the solid turns to each side in it (radians). */
const TURN_SECONDS = 4;
const SWAY_ANGLE = 0.7;
/** A touch shorter and steadier than this is a tap, not a drag. */
const TAP_MAX_MS = 280;
const TAP_MAX_MOVE = 12;
const PEDESTAL_RADIUS = 2.1;
const SPARKLE_COUNT = 70;
const SPARKLE_RADIUS = 4.5;
const SPARKLE_TOP = 4.5;
const SPARKLE_RISE = 0.18;
const SPARKLE_COLORS = [
  "#ffffff",
  "#ffd1e8",
  "#cfe9ff",
  "#fff3b0",
  "#d9ccff",
  "#c8f7df",
];
/**
 * The 3D space a solid floats in: floor, shadow, light. One finger rotates, two fingers zoom.
 * The canvas is transparent so the page background shows through.
 */
export function createStage(
  canvas: HTMLCanvasElement,
  options: StageOptions = {},
): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = true;

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 50);
  camera.position.set(0, 1.4, CAMERA_DISTANCE);
  camera.lookAt(0, FLOAT_HEIGHT, 0);

  scene.add(
    new HemisphereLight(new Color("#ffffff"), new Color("#b9a8ff"), 1.5),
  );
  scene.add(new AmbientLight(new Color("#ffffff"), 0.35));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.2);
  sun.position.set(2.5, 6, 3.5);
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

  // A round glass pedestal with a rainbow rim; the solid's shadow falls on it.
  const pedestalGeometry = new CircleGeometry(PEDESTAL_RADIUS, 64);
  const pedestalMaterial = new MeshBasicMaterial({
    color: new Color("#ffffff"),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const pedestal = new Mesh(pedestalGeometry, pedestalMaterial);
  pedestal.rotation.x = -Math.PI / 2;
  pedestal.position.y = FLOOR_Y;
  scene.add(pedestal);

  const shadowMaterial = new ShadowMaterial({
    color: new Color("#5a3fc0"),
    opacity: 0.26,
  });
  const shadowCatcher = new Mesh(pedestalGeometry, shadowMaterial);
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = FLOOR_Y + 0.005;
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  const rimGeometry = new RingGeometry(
    PEDESTAL_RADIUS - 0.06,
    PEDESTAL_RADIUS + 0.12,
    96,
    1,
  );
  const rimPositions = rimGeometry.getAttribute("position");
  const rimColors = new Float32Array(rimPositions.count * 3);
  const hue = new Color();
  for (let v = 0; v < rimPositions.count; v++) {
    const angle = Math.atan2(rimPositions.getY(v), rimPositions.getX(v));
    hue.setHSL((angle / (Math.PI * 2) + 1) % 1, 0.95, 0.72);
    rimColors[v * 3] = hue.r;
    rimColors[v * 3 + 1] = hue.g;
    rimColors[v * 3 + 2] = hue.b;
  }
  rimGeometry.setAttribute("color", new BufferAttribute(rimColors, 3));
  const rimMaterial = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  const rim = new Mesh(rimGeometry, rimMaterial);
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = FLOOR_Y + 0.01;
  scene.add(rim);

  // Soft sparkles drifting upward around the solid.
  const sparkleTexture = new CanvasTexture(drawSparkle());
  sparkleTexture.colorSpace = SRGBColorSpace;
  const sparklePositions = new Float32Array(SPARKLE_COUNT * 3);
  const sparkleColors = new Float32Array(SPARKLE_COUNT * 3);
  for (let k = 0; k < SPARKLE_COUNT; k++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.6 + Math.random() * (SPARKLE_RADIUS - 1.6);
    sparklePositions[k * 3] = Math.cos(angle) * radius;
    sparklePositions[k * 3 + 1] =
      FLOOR_Y + Math.random() * (SPARKLE_TOP - FLOOR_Y);
    sparklePositions[k * 3 + 2] = Math.sin(angle) * radius - 1;
    hue.set(SPARKLE_COLORS[k % SPARKLE_COLORS.length] as string);
    sparkleColors[k * 3] = hue.r;
    sparkleColors[k * 3 + 1] = hue.g;
    sparkleColors[k * 3 + 2] = hue.b;
  }
  const sparkleGeometry = new BufferGeometry();
  const sparklePositionAttribute = new BufferAttribute(sparklePositions, 3);
  sparkleGeometry.setAttribute("position", sparklePositionAttribute);
  sparkleGeometry.setAttribute("color", new BufferAttribute(sparkleColors, 3));
  const sparkleMaterial = new PointsMaterial({
    map: sparkleTexture,
    size: 0.34,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });
  const sparkles = new Points(sparkleGeometry, sparkleMaterial);
  scene.add(sparkles);

  const pivot = new Group();
  pivot.position.y = FLOAT_HEIGHT;
  scene.add(pivot);
  // Tap reactions move this inner group, so they never fight the finger's rotation of `pivot`.
  const actor = new Group();
  pivot.add(actor);

  const kit = createSolidKit(renderer);
  let solid: SolidObject | null = null;
  let zoom = 1;
  let popStart = 0;

  const disposeSolid = () => {
    if (!solid) return;
    actor.remove(solid);
    kit.release(solid);
    solid = null;
  };

  const setSolid = (
    mesh: SolidMesh,
    paper: HTMLCanvasElement,
    finish: SolidFinish,
  ) => {
    disposeSolid();

    solid = kit.build(mesh, paper, finish);
    actor.add(solid);
    pivot.rotation.set(0, 0, 0);
    popStart = performance.now();
  };

  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Pull the camera back on narrow (portrait) screens so the solid stays in frame.
    camera.position.z = CAMERA_DISTANCE / Math.min(1, camera.aspect * 1.5);
    // On a wide, short screen the controls sit under the solid; aim lower so it shows higher up.
    camera.lookAt(
      0,
      camera.aspect > 1.3 ? FLOAT_HEIGHT - WIDE_AIM_DROP : FLOAT_HEIGHT,
      0,
    );
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  // One finger rotates; two fingers zoom by the change in distance between them.
  const pointers = new Map<number, { x: number; y: number }>();
  const pinchDistance = (): number => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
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
    if (turn) return;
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
    const before = pinchDistance();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      pivot.rotation.y += (event.clientX - last.x) * ROTATE_SPEED;
      pivot.rotation.x += (event.clientY - last.y) * ROTATE_SPEED;
    } else if (pointers.size === 2 && before > 0) {
      zoom = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, (zoom * pinchDistance()) / before),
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

  let turn: {
    start: number;
    recorder: FrameRecorder;
    onProgress: (progress: number) => void;
    resolve: (video: Blob | null) => void;
  } | null = null;
  const recordSway: Stage["recordSway"] = (backdrop, onProgress) =>
    new Promise((resolve) => {
      const recorder = solid && !turn ? startRecording(canvas, backdrop) : null;
      if (!recorder) {
        resolve(null);
        return;
      }
      pointers.clear();
      reaction = null;
      turn = { start: performance.now(), recorder, onProgress, resolve };
    });

  let previous = performance.now();
  let frames = 0;
  let windowStart = previous;
  renderer.setAnimationLoop((now) => {
    const delta = (now - previous) / 1000;
    previous = now;
    let turnProgress = 0;
    if (turn) {
      // A slow look to one side, then the other, facing front at both ends so the video loops.
      turnProgress = Math.min(1, (now - turn.start) / (TURN_SECONDS * 1000));
      pivot.rotation.set(
        0,
        Math.sin(turnProgress * Math.PI * 2) * SWAY_ANGLE,
        0,
      );
    } else if (pointers.size === 0) {
      pivot.rotation.y += AUTO_SPIN * delta;
    }
    pivot.position.y = FLOAT_HEIGHT + Math.sin(now / 700) * 0.08;
    rim.rotation.z += 0.25 * delta;
    for (let k = 0; k < SPARKLE_COUNT; k++) {
      const y =
        (sparklePositions[k * 3 + 1] as number) +
        SPARKLE_RISE * delta * (1 + (k % 3));
      sparklePositions[k * 3 + 1] = y > SPARKLE_TOP ? FLOOR_Y : y;
    }
    sparklePositionAttribute.needsUpdate = true;

    // Overshoot slightly, then settle, so the solid "pops" out of the paper.
    const t = Math.min(1, (now - popStart) / (POP_SECONDS * 1000));
    const pop = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
    pivot.scale.setScalar(zoom * Math.max(0.01, pop));

    if (!poseReaction(actor, reaction, now)) reaction = null;

    renderer.render(scene, camera);
    if (turn) {
      turn.recorder.addFrame();
      turn.onProgress(turnProgress);
      if (turnProgress >= 1) {
        const finished = turn;
        turn = null;
        finished.recorder
          .finish()
          .then(finished.resolve, () => finished.resolve(null));
      }
    }

    frames += 1;
    if (now - windowStart >= 1000) {
      options.onFps?.(Math.round((frames * 1000) / (now - windowStart)));
      frames = 0;
      windowStart = now;
    }
  });

  return {
    setSolid,
    capture: (backdrop) => captureScene(renderer, scene, camera, backdrop),
    recordSway,
    dispose: () => {
      renderer.setAnimationLoop(null);
      turn?.resolve(null);
      turn = null;
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      disposeSolid();
      pedestalGeometry.dispose();
      pedestalMaterial.dispose();
      shadowMaterial.dispose();
      rimGeometry.dispose();
      rimMaterial.dispose();
      sparkleGeometry.dispose();
      sparkleMaterial.dispose();
      sparkleTexture.dispose();
      kit.dispose();
      renderer.dispose();
    },
  };
}

/** A soft four-point twinkle on a transparent square. */
function drawSparkle(): HTMLCanvasElement {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const half = size / 2;
  const glow = context.createRadialGradient(half, half, 0, half, half, half);
  glow.addColorStop(0, "rgba(255,255,255,1)");
  glow.addColorStop(0.25, "rgba(255,255,255,0.55)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#ffffff";
  context.beginPath();
  for (let k = 0; k < 8; k++) {
    const angle = (k * Math.PI) / 4;
    const reach = k % 2 === 0 ? half * 0.95 : half * 0.16;
    context.lineTo(
      half + Math.cos(angle) * reach,
      half + Math.sin(angle) * reach,
    );
  }
  context.closePath();
  context.fill();
  return canvas;
}

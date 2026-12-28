import {
  AmbientLight,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
} from "three";

export type StageOptions = {
  /** Called about once per second with the measured frames per second. */
  onFps?: (fps: number) => void;
};

export type Stage = {
  /** Stops rendering and releases GPU resources. */
  dispose: () => void;
};

/** Device pixel ratios above this cost fill rate without a visible gain on phones. */
const MAX_PIXEL_RATIO = 2;
const ROTATE_SPEED = 0.01;
const AUTO_SPIN = 0.4;
const CAMERA_DISTANCE = 6;

/**
 * Minimal 3D stage: one object floating over a floor with a shadow, rotatable by dragging.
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
  camera.lookAt(0, 0.6, 0);

  scene.add(
    new HemisphereLight(new Color("#ffffff"), new Color("#b9a8ff"), 1.6),
  );
  scene.add(new AmbientLight(new Color("#ffffff"), 0.3));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.4);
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

  const floorGeometry = new PlaneGeometry(40, 40);
  const floorMaterial = new ShadowMaterial({
    color: new Color("#3c288c"),
    opacity: 0.28,
  });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.9;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new GridHelper(
    40,
    40,
    new Color("#7c6cff"),
    new Color("#7c6cff"),
  );
  grid.position.y = -0.9;
  for (const material of [grid.material].flat()) {
    material.transparent = true;
    material.opacity = 0.3;
  }
  scene.add(grid);

  // Placeholder body until the drawing-to-mesh pipeline exists (plan phase 2).
  const bodyGeometry = new IcosahedronGeometry(1, 5);
  const bodyMaterial = new MeshStandardMaterial({
    color: new Color("#ff9a3c"),
    roughness: 0.32,
    metalness: 0.05,
  });
  const body = new Mesh(bodyGeometry, bodyMaterial);
  body.scale.set(1.35, 0.95, 0.6);
  body.castShadow = true;
  const pivot = new Group();
  pivot.position.y = 0.6;
  pivot.add(body);
  scene.add(pivot);

  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Pull the camera back on narrow (portrait) screens so the object stays in frame.
    camera.position.z = CAMERA_DISTANCE / Math.min(1, camera.aspect * 1.5);
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const onPointerDown = (event: PointerEvent) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!dragging) return;
    pivot.rotation.y += (event.clientX - lastX) * ROTATE_SPEED;
    pivot.rotation.x += (event.clientY - lastY) * ROTATE_SPEED;
    lastX = event.clientX;
    lastY = event.clientY;
  };
  const onPointerUp = () => {
    dragging = false;
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  let previous = performance.now();
  let frames = 0;
  let windowStart = previous;
  renderer.setAnimationLoop((now) => {
    const delta = (now - previous) / 1000;
    previous = now;
    if (!dragging) pivot.rotation.y += AUTO_SPIN * delta;
    pivot.position.y = 0.6 + Math.sin(now / 700) * 0.08;
    renderer.render(scene, camera);

    frames += 1;
    if (now - windowStart >= 1000) {
      options.onFps?.(Math.round((frames * 1000) / (now - windowStart)));
      frames = 0;
      windowStart = now;
    }
  });

  return {
    dispose: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      floorGeometry.dispose();
      floorMaterial.dispose();
      grid.dispose();
      bodyGeometry.dispose();
      bodyMaterial.dispose();
      renderer.dispose();
    },
  };
}

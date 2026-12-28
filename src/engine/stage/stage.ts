import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import type { SolidMesh } from "../../core/solid/solid";

export type StageOptions = {
  /** Called about once per second with the measured frames per second. */
  onFps?: (fps: number) => void;
};

export type Stage = {
  /**
   * Shows a solid, replacing the current one.
   * @param paper The drawing; it is wrapped around the solid. Transparent areas show as white.
   */
  setSolid: (mesh: SolidMesh, paper: HTMLCanvasElement) => void;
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
const FLOOR_Y = -0.9;
/** Seconds the solid takes to pop in after it is set. */
const POP_SECONDS = 0.45;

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

  const floorGeometry = new PlaneGeometry(40, 40);
  const floorMaterial = new ShadowMaterial({
    color: new Color("#3c288c"),
    opacity: 0.28,
  });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new GridHelper(
    40,
    40,
    new Color("#7c6cff"),
    new Color("#7c6cff"),
  );
  grid.position.y = FLOOR_Y;
  for (const material of [grid.material].flat()) {
    material.transparent = true;
    material.opacity = 0.3;
  }
  scene.add(grid);

  const pivot = new Group();
  pivot.position.y = FLOAT_HEIGHT;
  scene.add(pivot);

  let solid: Mesh<BufferGeometry, MeshPhysicalMaterial> | null = null;
  let zoom = 1;
  let popStart = 0;

  const disposeSolid = () => {
    if (!solid) return;
    pivot.remove(solid);
    solid.geometry.dispose();
    solid.material.map?.dispose();
    solid.material.dispose();
    solid = null;
  };

  const setSolid = (mesh: SolidMesh, paper: HTMLCanvasElement) => {
    disposeSolid();

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(mesh.positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(mesh.uvs, 2));
    geometry.setIndex(new BufferAttribute(mesh.indices, 1));
    geometry.computeVertexNormals();

    // Undrawn paper is transparent; lay it on white so enclosed blank areas look like paper.
    const skin = document.createElement("canvas");
    skin.width = paper.width;
    skin.height = paper.height;
    const context = skin.getContext("2d");
    if (context) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, skin.width, skin.height);
      context.drawImage(paper, 0, 0);
    }
    const texture = new CanvasTexture(skin);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const material = new MeshPhysicalMaterial({
      map: texture,
      roughness: 0.38,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
    });
    solid = new Mesh(geometry, material);
    solid.castShadow = true;
    pivot.add(solid);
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
  const onPointerDown = (event: PointerEvent) => {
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
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);

  let previous = performance.now();
  let frames = 0;
  let windowStart = previous;
  renderer.setAnimationLoop((now) => {
    const delta = (now - previous) / 1000;
    previous = now;
    if (pointers.size === 0) pivot.rotation.y += AUTO_SPIN * delta;
    pivot.position.y = FLOAT_HEIGHT + Math.sin(now / 700) * 0.08;

    // Overshoot slightly, then settle, so the solid "pops" out of the paper.
    const t = Math.min(1, (now - popStart) / (POP_SECONDS * 1000));
    const pop = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
    pivot.scale.setScalar(zoom * Math.max(0.01, pop));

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
    dispose: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      disposeSolid();
      floorGeometry.dispose();
      floorMaterial.dispose();
      grid.dispose();
      renderer.dispose();
    },
  };
}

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
  MeshPhysicalMaterial,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from "three";
import type { SolidMesh } from "../../core/solid/solid";

export type StageOptions = {
  /** Called about once per second with the measured frames per second. */
  onFps?: (fps: number) => void;
  /** Called when the child taps the solid and it starts to react. */
  onSolidTap?: () => void;
};

/** "glossy" looks like a shiny balloon; "baked" looks like a biscuit with the drawing as icing. */
export type SolidFinish = "glossy" | "baked";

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
/** A touch shorter and steadier than this is a tap, not a drag. */
const TAP_MAX_MS = 280;
const TAP_MAX_MOVE = 12;
/** What a tapped solid can do, and for how long (seconds). */
const REACTIONS = [
  { kind: "hop", seconds: 0.55 },
  { kind: "wobble", seconds: 0.75 },
  { kind: "spin", seconds: 0.65 },
] as const;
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
/** Biscuit dough colours: the base, lighter and darker patches, the baked edge, the underside. */
const BISCUIT_BASE = "#d49a52";
const BISCUIT_LIGHT = "#e9bd7a";
const BISCUIT_DARK = "#a9682c";
const BISCUIT_EDGE = "#a8672e";
const BISCUIT_BACK = "#b9793a";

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

  const crumbTexture = new CanvasTexture(drawCrumbs());
  crumbTexture.wrapS = RepeatWrapping;
  crumbTexture.wrapT = RepeatWrapping;
  crumbTexture.repeat.set(5, 5);

  const pivot = new Group();
  pivot.position.y = FLOAT_HEIGHT;
  scene.add(pivot);
  // Tap reactions move this inner group, so they never fight the finger's rotation of `pivot`.
  const actor = new Group();
  pivot.add(actor);

  let solid: Mesh<BufferGeometry, MeshPhysicalMaterial[]> | null = null;
  let zoom = 1;
  let popStart = 0;

  const disposeSolid = () => {
    if (!solid) return;
    actor.remove(solid);
    solid.geometry.dispose();
    for (const material of solid.material) {
      material.map?.dispose();
      material.dispose();
    }
    solid = null;
  };

  const setSolid = (
    mesh: SolidMesh,
    paper: HTMLCanvasElement,
    finish: SolidFinish,
  ) => {
    disposeSolid();

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(mesh.positions, 3));
    geometry.setAttribute("uv", new BufferAttribute(mesh.uvs, 2));
    geometry.setIndex(new BufferAttribute(mesh.indices, 1));
    geometry.addGroup(0, mesh.frontIndexCount, 0);
    geometry.addGroup(
      mesh.frontIndexCount,
      mesh.indices.length - mesh.frontIndexCount,
      1,
    );
    geometry.computeVertexNormals();
    if (finish === "baked") {
      // Bake the edges darker: tint each vertex from the edge colour to no tint.
      const edge = new Color(BISCUIT_EDGE);
      const tint = new Float32Array(mesh.edgeFade.length * 3);
      for (let v = 0; v < mesh.edgeFade.length; v++) {
        const fade = mesh.edgeFade[v] as number;
        const ease = fade * fade * (3 - 2 * fade);
        tint[v * 3] = edge.r + (1 - edge.r) * ease;
        tint[v * 3 + 1] = edge.g + (1 - edge.g) * ease;
        tint[v * 3 + 2] = edge.b + (1 - edge.b) * ease;
      }
      geometry.setAttribute("color", new BufferAttribute(tint, 3));
    }

    // Undrawn paper is transparent; lay the drawing on the finish's base colour.
    const skin = document.createElement("canvas");
    skin.width = paper.width;
    skin.height = paper.height;
    const context = skin.getContext("2d");
    if (context) {
      if (finish === "baked") {
        paintDough(context, skin.width);
      } else {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, skin.width, skin.height);
      }
      context.drawImage(paper, 0, 0);
    }
    const texture = new CanvasTexture(skin);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const front =
      finish === "baked"
        ? new MeshPhysicalMaterial({
            map: texture,
            roughness: 0.9,
            bumpMap: crumbTexture,
            bumpScale: 1.6,
            vertexColors: true,
          })
        : new MeshPhysicalMaterial({
            map: texture,
            roughness: 0.38,
            clearcoat: 0.6,
            clearcoatRoughness: 0.25,
          });
    // A biscuit's underside is plain; a balloon shows the drawing on both sides.
    const back =
      finish === "baked"
        ? new MeshPhysicalMaterial({
            color: new Color(BISCUIT_BACK),
            roughness: 0.95,
            bumpMap: crumbTexture,
            bumpScale: 1.6,
            vertexColors: true,
          })
        : front.clone();

    solid = new Mesh(geometry, [front, back]);
    solid.castShadow = true;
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
  let reaction: {
    kind: (typeof REACTIONS)[number]["kind"];
    seconds: number;
    start: number;
  } | null = null;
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
    // Cycle through the reactions so every tap feels different but none is skipped.
    const next = REACTIONS[
      reactionCount % REACTIONS.length
    ] as (typeof REACTIONS)[number];
    reactionCount += 1;
    reaction = { ...next, start: performance.now() };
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

  let previous = performance.now();
  let frames = 0;
  let windowStart = previous;
  renderer.setAnimationLoop((now) => {
    const delta = (now - previous) / 1000;
    previous = now;
    if (pointers.size === 0) pivot.rotation.y += AUTO_SPIN * delta;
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

    actor.position.set(0, 0, 0);
    actor.rotation.set(0, 0, 0);
    actor.scale.setScalar(1);
    if (reaction) {
      const p = (now - reaction.start) / (reaction.seconds * 1000);
      if (p >= 1) {
        reaction = null;
      } else if (reaction.kind === "hop") {
        // Up and down once, squashing a little at take-off and landing.
        const lift = Math.sin(Math.PI * p);
        actor.position.y = lift * 0.75;
        actor.scale.set(
          1 - 0.12 * (1 - lift),
          1 + 0.16 * (1 - lift) * Math.sin(Math.PI * p * 2),
          1,
        );
      } else if (reaction.kind === "wobble") {
        actor.rotation.z = Math.sin(p * Math.PI * 6) * 0.38 * (1 - p);
      } else {
        const eased = 1 - (1 - p) ** 3;
        actor.rotation.y = eased * Math.PI * 2;
      }
    }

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
      pedestalGeometry.dispose();
      pedestalMaterial.dispose();
      shadowMaterial.dispose();
      rimGeometry.dispose();
      rimMaterial.dispose();
      sparkleGeometry.dispose();
      sparkleMaterial.dispose();
      sparkleTexture.dispose();
      crumbTexture.dispose();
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

/**
 * Paints biscuit dough: a brown base with soft lighter and darker patches and small dark
 * specks, so undrawn areas read as baked dough in several shades of brown.
 */
function paintDough(context: CanvasRenderingContext2D, size: number): void {
  context.fillStyle = BISCUIT_BASE;
  context.fillRect(0, 0, size, size);
  for (let k = 0; k < 90; k++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = size * (0.04 + Math.random() * 0.1);
    const patch = context.createRadialGradient(x, y, 0, x, y, radius);
    const shade = k % 2 === 0 ? BISCUIT_LIGHT : BISCUIT_DARK;
    patch.addColorStop(0, `${shade}99`);
    patch.addColorStop(1, `${shade}00`);
    context.fillStyle = patch;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  context.fillStyle = `${BISCUIT_EDGE}b3`;
  for (let k = 0; k < 260; k++) {
    const dot = size * (0.002 + Math.random() * 0.004);
    context.beginPath();
    context.arc(
      Math.random() * size,
      Math.random() * size,
      dot,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
}

/** Fine grey speckles used as a bump map, so a biscuit surface looks crumbly rather than smooth. */
function drawCrumbs(): HTMLCanvasElement {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.fillStyle = "#808080";
  context.fillRect(0, 0, size, size);
  for (let k = 0; k < 900; k++) {
    const shade = 90 + Math.floor(Math.random() * 110);
    context.fillStyle = `rgb(${shade},${shade},${shade})`;
    const dot = 1 + Math.random() * 2.5;
    context.fillRect(Math.random() * size, Math.random() * size, dot, dot);
  }
  return canvas;
}

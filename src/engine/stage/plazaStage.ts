import {
  AmbientLight,
  Box3,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import {
  ACT_SECONDS,
  type GroupAct,
  groupActAt,
  poseAct,
  type RingRoom,
  ringOrder,
  ringRoom,
  waveOrder,
} from "../../core/troupe";
import {
  type CaptureBackdrop,
  type CaptureBehind,
  captureScene,
  captureSceneOver,
} from "./capture";
import { poseReaction, type Reaction, startReaction } from "./reactions";
import { createWorkKit, type WorkSource } from "./workObject";

export type { CaptureBehind, WorkSource };

export type PlazaStageOptions = {
  /** Called when the child lets go of a solid after moving it. See `PlazaPiece` for u and v. */
  onPieceMoved?: (id: string, u: number, v: number) => void;
  /** Called when the child taps a solid and it starts to react. */
  onPieceTap?: (id: string) => void;
  /** Called about once per second with the measured frames per second. */
  onFps?: (fps: number) => void;
};

export type PlazaStage = {
  /**
   * Stands a work on the floor. `u` and `v` are the floor position described at `PlazaPiece`.
   * @returns false when the work has nothing to show; nothing is added then.
   */
  addPiece: (piece: {
    id: string;
    source: WorkSource;
    u: number;
    v: number;
  }) => boolean;
  removePiece: (id: string) => void;
  /** Takes a picture of the scene as a PNG data URL, over a backdrop of the given colours. */
  capture: (backdrop: CaptureBackdrop) => string;
  /** Takes a picture of the scene over the given picture (a frame of the camera). */
  captureOver: (behind: CaptureBehind) => string;
  /**
   * Starts the next thing the solids do together (see `GroupAct`).
   * @returns the act, or null when nothing started: no solids, or an act is still going.
   */
  startGroupAct: () => GroupAct | null;
  /** Hides the glow that marks the floor, for when the camera picture is the backdrop. */
  setBare: (bare: boolean) => void;
  /** Stops rendering and releases GPU resources. */
  dispose: () => void;
};

/** Device pixel ratios above this cost fill rate without a visible gain on phones. */
const MAX_PIXEL_RATIO = 2;
/** Camera distance on a wide screen; narrow screens pull back so the floor stays wide enough. */
const CAMERA_DISTANCE = 6;
/** How far the camera looks down at the floor, in radians. */
const CAMERA_PITCH = 0.5;
/** The part of the screen the floor may use, in normalized device coordinates. */
const FLOOR_NEAR_NDC = -0.5;
const FLOOR_FAR_NDC = 0.36;
const FLOOR_SIDE_NDC = 0.62;
/** Wide screens would otherwise let solids drift very far apart. */
const MAX_HALF_WIDTH = 4.2;
/** A solid's larger side, in world units. Small drawings are enlarged up to MAX_MAGNIFY. */
const PIECE_SIZE = 1.1;
const MAX_MAGNIFY = 1.8;
/** Textures are smaller here than on the sculpt screen: up to eight solids share the GPU. */
const SKIN_SIZE = 512;
/** A touch this close to a solid on screen grabs it, even if it misses the shape itself. */
const GRAB_RADIUS_PX = 56;
/** A touch shorter and steadier than this is a tap, not a drag. */
const TAP_MAX_MS = 280;
const TAP_MAX_MOVE = 12;
const HELD_LIFT = 0.3;
const HELD_GROW = 0.12;
/** Seconds a solid takes to pop in. */
const POP_SECONDS = 0.45;
/** Left alone, a solid does something by itself after a pause of this long (milliseconds). */
const IDLE_PAUSE_MS = [3000, 9000] as const;
/** Left alone, the solids do something together after a pause of this long (milliseconds). */
const TROUPE_PAUSE_MS = [18000, 30000] as const;
/** The ribbon that joins the hands in the ring: one colour per pair of neighbours. */
const RIBBON_COLORS = [
  "#ff5d7a",
  "#ff9a3c",
  "#ffe14d",
  "#4fd98b",
  "#3ec5ff",
  "#7c6cff",
  "#ff8fd8",
  "#ff5d7a",
];
const RIBBON_RADIUS = 0.045;

const between = ([low, high]: readonly [number, number]) =>
  low + Math.random() * (high - low);

type Piece = {
  id: string;
  /** Stands on the floor at the piece's position. */
  root: Group;
  /** Tap reactions move this inner group. */
  actor: Group;
  solid: Object3D;
  u: number;
  v: number;
  /** World height of the solid, for finding its middle on screen. */
  height: number;
  popStart: number;
  /** Offsets the idle sway so the solids do not move in step. */
  phase: number;
  /** 0 resting, 1 fully picked up. */
  held: number;
  reaction: Reaction | null;
  /** When the solid next does something by itself, in the clock of `performance.now()`. */
  idleAt: number;
};

/** The solids doing something together. `slots` gives each its place in the act's order. */
type Troupe = {
  act: GroupAct;
  start: number;
  slots: Map<Piece, number>;
  ring: RingRoom;
};

/**
 * The plaza: several solids standing on one floor. A finger picks a solid up and slides it over
 * the floor; a tap makes it react. The canvas is transparent so the page background shows through.
 */
export function createPlazaStage(
  canvas: HTMLCanvasElement,
  options: PlazaStageOptions = {},
): PlazaStage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.shadowMap.enabled = true;
  const kit = createWorkKit(renderer);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 80);

  scene.add(
    new HemisphereLight(new Color("#ffffff"), new Color("#b9a8ff"), 1.5),
  );
  scene.add(new AmbientLight(new Color("#ffffff"), 0.35));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.2);
  sun.position.set(3, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 40;
  sun.shadow.camera.left = -9;
  sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 9;
  sun.shadow.camera.bottom = -9;
  sun.shadow.radius = 5;
  scene.add(sun);

  // The floor itself is invisible; it only catches shadows. A soft glow marks where it is.
  const floorGeometry = new PlaneGeometry(60, 60);
  const shadowMaterial = new ShadowMaterial({
    color: new Color("#5a3fc0"),
    opacity: 0.26,
  });
  const floor = new Mesh(floorGeometry, shadowMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const glowTexture = new CanvasTexture(drawGlow());
  glowTexture.colorSpace = SRGBColorSpace;
  const glowGeometry = new CircleGeometry(1, 64);
  const glowMaterial = new MeshBasicMaterial({
    map: glowTexture,
    transparent: true,
    depthWrite: false,
  });
  const glow = new Mesh(glowGeometry, glowMaterial);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -0.01;
  scene.add(glow);

  // Up to one ribbon per solid joins neighbours in the ring. Hidden until an act needs them.
  const ribbonGeometry = new CylinderGeometry(
    RIBBON_RADIUS,
    RIBBON_RADIUS,
    1,
    8,
  );
  const ribbons = RIBBON_COLORS.map((color) => {
    const ribbon = new Mesh(
      ribbonGeometry,
      new MeshBasicMaterial({ color: new Color(color), transparent: true }),
    );
    ribbon.visible = false;
    scene.add(ribbon);
    return ribbon;
  });
  const UP = new Vector3(0, 1, 0);
  const handA = new Vector3();
  const handB = new Vector3();
  const reach = new Vector3();

  const pieces = new Map<string, Piece>();
  let troupe: Troupe | null = null;
  let troupeCount = 0;
  let troupeAt = performance.now() + between(TROUPE_PAUSE_MS);
  const raycaster = new Raycaster();
  const floorPlane = new Plane(new Vector3(0, 1, 0), 0);
  const ndc = new Vector2();
  const hit = new Vector3();
  const projected = new Vector3();

  // The usable floor is a trapezoid: wider at the back, because the camera sees more there.
  const layout = { zNear: 1, zFar: -1, halfNear: 1, halfFar: 1 };

  /** @returns where a screen position meets the floor, or null when it points above the horizon. */
  const floorAt = (ndcX: number, ndcY: number): Vector3 | null => {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray.intersectPlane(floorPlane, hit);
  };

  const toWorld = (u: number, v: number) => ({
    x: u * (layout.halfNear + (layout.halfFar - layout.halfNear) * v),
    z: layout.zNear + (layout.zFar - layout.zNear) * v,
  });

  const toFloor = (x: number, z: number) => {
    const v = Math.min(
      1,
      Math.max(0, (z - layout.zNear) / (layout.zFar - layout.zNear)),
    );
    const half = layout.halfNear + (layout.halfFar - layout.halfNear) * v;
    return { u: Math.min(1, Math.max(-1, x / half)), v };
  };

  const settle = (piece: Piece) => {
    const { x, z } = toWorld(piece.u, piece.v);
    piece.root.position.x = x;
    piece.root.position.z = z;
  };

  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const distance = CAMERA_DISTANCE / Math.min(1, camera.aspect * 1.45);
    camera.position.set(
      0,
      Math.sin(CAMERA_PITCH) * distance,
      Math.cos(CAMERA_PITCH) * distance,
    );
    camera.lookAt(0, 0.5, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const near = floorAt(FLOOR_SIDE_NDC, FLOOR_NEAR_NDC);
    if (near) {
      layout.zNear = near.z;
      layout.halfNear = Math.min(MAX_HALF_WIDTH, Math.abs(near.x));
    }
    const far = floorAt(FLOOR_SIDE_NDC, FLOOR_FAR_NDC);
    if (far) {
      layout.zFar = far.z;
      layout.halfFar = Math.min(MAX_HALF_WIDTH, Math.abs(far.x));
    }
    glow.position.z = (layout.zNear + layout.zFar) / 2;
    glow.scale.set(
      layout.halfFar * 1.6,
      (layout.zNear - layout.zFar) * 0.85,
      1,
    );
    for (const piece of pieces.values()) settle(piece);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const addPiece: PlazaStage["addPiece"] = ({ id, source, u, v }) => {
    removePiece(id);
    const solid = kit.build(source, SKIN_SIZE);
    if (!solid) return false;
    const measured = new Box3().setFromObject(solid);
    const box = measured.isEmpty() ? null : measured;
    const width = box ? box.max.x - box.min.x : 1;
    const tall = box ? box.max.y - box.min.y : 1;
    const scale = Math.min(
      MAX_MAGNIFY,
      PIECE_SIZE / Math.max(width, tall, 0.01),
    );
    // Stand the drawn shape on the floor, centred over the piece's position.
    solid.scale.setScalar(scale);
    if (box) {
      solid.position.set(
        (-(box.min.x + box.max.x) / 2) * scale,
        -box.min.y * scale,
        (-(box.min.z + box.max.z) / 2) * scale,
      );
    }
    const actor = new Group();
    actor.add(solid);
    const root = new Group();
    root.add(actor);
    scene.add(root);
    const piece: Piece = {
      id,
      root,
      actor,
      solid,
      u,
      v,
      height: tall * scale,
      popStart: performance.now(),
      phase: Math.random() * Math.PI * 2,
      held: 0,
      reaction: null,
      idleAt: performance.now() + between(IDLE_PAUSE_MS),
    };
    settle(piece);
    pieces.set(id, piece);
    // A newcomer has no place in an act that is under way; everyone goes home.
    troupe = null;
    return true;
  };

  function removePiece(id: string) {
    const piece = pieces.get(id);
    if (!piece) return;
    if (grab?.piece === piece) grab = null;
    troupe = null;
    scene.remove(piece.root);
    kit.release(piece.solid);
    pieces.delete(id);
  }

  let grab: {
    piece: Piece;
    pointerId: number;
    /** From the floor point under the finger to the piece's position. */
    offsetX: number;
    offsetZ: number;
    startX: number;
    startY: number;
    at: number;
    moved: boolean;
  } | null = null;
  let reactionCount = 0;

  const startGroupAct = (now: number): GroupAct | null => {
    if (troupe || grab || pieces.size === 0) return null;
    const all = [...pieces.values()];
    const homes = all.map((piece) => toWorld(piece.u, piece.v));
    const centre = { x: 0, z: (layout.zNear + layout.zFar) / 2 };
    const act = groupActAt(troupeCount, all.length);
    troupeCount += 1;
    const order = act === "ring" ? ringOrder(homes, centre) : waveOrder(homes);
    const slots = new Map<Piece, number>();
    order.forEach((index, slot) => {
      slots.set(all[index] as Piece, slot);
    });
    // The ring stays clear of the edges of the floor.
    const roomX = ((layout.halfNear + layout.halfFar) / 2) * 0.8;
    const roomZ = ((layout.zNear - layout.zFar) / 2) * 0.8;
    troupe = {
      act,
      start: now,
      slots,
      ring: ringRoom(all.length, centre, roomX, roomZ),
    };
    for (const piece of all) piece.reaction = null;
    return act;
  };

  /** Lays the ribbons between neighbours in the ring; `joined` 0 hides them. */
  const layRibbons = (joined: number) => {
    const inOrder = troupe
      ? [...troupe.slots.entries()]
          .sort((a, b) => a[1] - b[1])
          .map(([piece]) => piece)
      : [];
    // Two solids hold one pair of hands; more close the ring.
    const pairs =
      joined <= 0 || inOrder.length < 2
        ? 0
        : inOrder.length === 2
          ? 1
          : inOrder.length;
    ribbons.forEach((ribbon, index) => {
      const a = inOrder[index];
      const b = inOrder[(index + 1) % Math.max(1, inOrder.length)];
      if (index >= pairs || !a || !b) {
        ribbon.visible = false;
        return;
      }
      const handHeight = Math.min(a.height, b.height) * 0.45;
      handA.copy(a.root.position).setY(a.root.position.y + handHeight);
      handB.copy(b.root.position).setY(b.root.position.y + handHeight);
      reach.subVectors(handB, handA);
      const length = reach.length();
      if (length < 0.001) {
        ribbon.visible = false;
        return;
      }
      ribbon.visible = true;
      ribbon.position.addVectors(handA, handB).multiplyScalar(0.5);
      ribbon.quaternion.setFromUnitVectors(UP, reach.divideScalar(length));
      ribbon.scale.set(1, length, 1);
      ribbon.material.opacity = joined;
    });
  };

  const toNdc = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
      y: -((event.clientY - rect.top) / rect.height) * 2 + 1,
      rect,
    };
  };

  /** The solid whose middle is nearest the touch on screen, if it is near enough to grab. */
  const pieceAt = (event: PointerEvent): Piece | null => {
    const { rect } = toNdc(event);
    let nearest: Piece | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const piece of pieces.values()) {
      const toScreen = (y: number) => {
        projected
          .set(piece.root.position.x, y, piece.root.position.z)
          .project(camera);
        return {
          x: rect.left + ((projected.x + 1) / 2) * rect.width,
          y: rect.top + ((1 - projected.y) / 2) * rect.height,
        };
      };
      const base = toScreen(0);
      const middle = toScreen(piece.height / 2);
      const reach = Math.max(GRAB_RADIUS_PX, Math.abs(base.y - middle.y) * 1.2);
      const distance = Math.hypot(
        event.clientX - middle.x,
        event.clientY - middle.y,
      );
      if (distance <= reach && distance < nearestDistance) {
        nearest = piece;
        nearestDistance = distance;
      }
    }
    return nearest;
  };

  const onPointerDown = (event: PointerEvent) => {
    if (grab) return;
    const piece = pieceAt(event);
    if (!piece) return;
    const { x, y } = toNdc(event);
    const under = floorAt(x, y);
    grab = {
      piece,
      pointerId: event.pointerId,
      offsetX: under ? piece.root.position.x - under.x : 0,
      offsetZ: under ? piece.root.position.z - under.z : 0,
      startX: event.clientX,
      startY: event.clientY,
      at: performance.now(),
      moved: false,
    };
    canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!grab || event.pointerId !== grab.pointerId) return;
    if (
      !grab.moved &&
      Math.hypot(event.clientX - grab.startX, event.clientY - grab.startY) <=
        TAP_MAX_MOVE
    ) {
      return;
    }
    grab.moved = true;
    // Picking a solid up ends what they were doing together; the others walk home.
    troupe = null;
    const { x, y } = toNdc(event);
    const under = floorAt(x, y);
    if (!under) return;
    const spot = toFloor(under.x + grab.offsetX, under.z + grab.offsetZ);
    grab.piece.u = spot.u;
    grab.piece.v = spot.v;
    settle(grab.piece);
  };
  const onPointerEnd = (event: PointerEvent) => {
    if (!grab || event.pointerId !== grab.pointerId) return;
    const { piece, moved, at } = grab;
    grab = null;
    if (moved) {
      options.onPieceMoved?.(piece.id, piece.u, piece.v);
    } else if (
      event.type === "pointerup" &&
      performance.now() - at <= TAP_MAX_MS &&
      !piece.reaction &&
      !troupe
    ) {
      piece.reaction = startReaction(reactionCount, performance.now());
      reactionCount += 1;
      options.onPieceTap?.(piece.id);
    }
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);

  let previous = performance.now();
  let frames = 0;
  let windowStart = previous;
  renderer.setAnimationLoop((now) => {
    const delta = Math.min(0.1, (now - previous) / 1000);
    previous = now;

    if (troupe && now - troupe.start >= ACT_SECONDS[troupe.act] * 1000) {
      troupe = null;
      troupeAt = now + between(TROUPE_PAUSE_MS);
    }
    // Left alone, the solids start something together now and then (REQ-072).
    if (!troupe && now >= troupeAt) {
      troupeAt = now + between(TROUPE_PAUSE_MS);
      if (pieces.size >= 2) startGroupAct(now);
    }
    let joined = 0;

    for (const piece of pieces.values()) {
      const lifted = grab?.piece === piece && grab.moved ? 1 : 0;
      piece.held += (lifted - piece.held) * Math.min(1, delta * 14);

      const slot = troupe?.slots.get(piece);
      const home = toWorld(piece.u, piece.v);
      const pose =
        troupe && slot !== undefined
          ? poseAct(
              troupe.act,
              (now - troupe.start) / 1000,
              slot,
              troupe.slots.size,
              home,
              troupe.ring,
            )
          : null;
      joined = Math.max(joined, pose?.joined ?? 0);
      // Solids glide to where they belong instead of jumping there when an act is cut short.
      const glide = Math.min(1, delta * 12);
      const targetX = pose?.x ?? home.x;
      const targetZ = pose?.z ?? home.z;
      const snap = grab?.piece === piece || piece.held > 0.01;
      piece.root.position.x +=
        (targetX - piece.root.position.x) * (snap ? 1 : glide);
      piece.root.position.z +=
        (targetZ - piece.root.position.z) * (snap ? 1 : glide);
      piece.root.position.y = piece.held * HELD_LIFT + (pose?.lift ?? 0);

      // Overshoot slightly, then settle, so the solid "pops" out of the box.
      const t = Math.min(1, (now - piece.popStart) / (POP_SECONDS * 1000));
      const pop = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
      piece.root.scale.setScalar(
        Math.max(0.01, pop) * (1 + piece.held * HELD_GROW),
      );

      // Left alone, a solid hops, wobbles or spins by itself now and then (REQ-072).
      if (now >= piece.idleAt) {
        piece.idleAt = now + between(IDLE_PAUSE_MS);
        if (!piece.reaction && !troupe && lifted === 0) {
          piece.reaction = startReaction(Math.floor(Math.random() * 3), now);
        }
      }

      if (!poseReaction(piece.actor, pose ? null : piece.reaction, now)) {
        piece.reaction = null;
        // At rest the solid sways a little, as if it were alive.
        piece.actor.rotation.y =
          Math.sin(now / 900 + piece.phase) * 0.16 + (pose?.turn ?? 0);
      }
    }
    layRibbons(joined);

    renderer.render(scene, camera);

    frames += 1;
    if (now - windowStart >= 1000) {
      options.onFps?.(Math.round((frames * 1000) / (now - windowStart)));
      frames = 0;
      windowStart = now;
    }
  });

  return {
    addPiece,
    capture: (backdrop) => captureScene(renderer, scene, camera, backdrop),
    captureOver: (behind) => captureSceneOver(renderer, scene, camera, behind),
    removePiece,
    startGroupAct: () => startGroupAct(performance.now()),
    setBare: (bare) => {
      glow.visible = !bare;
    },
    dispose: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      for (const id of [...pieces.keys()]) removePiece(id);
      floorGeometry.dispose();
      shadowMaterial.dispose();
      glowGeometry.dispose();
      glowMaterial.dispose();
      glowTexture.dispose();
      ribbonGeometry.dispose();
      for (const ribbon of ribbons) ribbon.material.dispose();
      kit.dispose();
      renderer.dispose();
    },
  };
}

/** A white disc that fades out towards its edge. */
function drawGlow(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const half = size / 2;
  const fade = context.createRadialGradient(half, half, 0, half, half, half);
  fade.addColorStop(0, "rgba(255,255,255,0.55)");
  fade.addColorStop(0.6, "rgba(255,255,255,0.3)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = fade;
  context.fillRect(0, 0, size, size);
  return canvas;
}

import { floodFill, hexToRgb, isBlank, type Rect } from "../../core/fill";
import { createHistory } from "../../core/history";
import { PAPER_SIZE } from "../../core/palette";
import {
  distance,
  type Point,
  smoothSegment,
  toPaperPoint,
} from "../../core/stroke";
import {
  rainbowHue,
  STAMPS,
  type StampId,
  stampLayerColor,
  type ToolId,
} from "../../core/tools";

export type DrawEngineOptions = {
  /** Called when the paper goes from empty to drawn-on or back. */
  onEmptyChange?: (empty: boolean) => void;
  /** Called when what undo / redo can do changes. */
  onHistoryChange?: (state: { canUndo: boolean; canRedo: boolean }) => void;
  /** Called whenever the picture changes, including undo and redo (not when a picture is loaded). */
  onChange?: () => void;
  /** Called once for each thing the child does, so the app can react (for example with a sound). */
  onAction?: (tool: ToolId) => void;
};

export type DrawEngine = {
  setTool: (tool: ToolId) => void;
  setColor: (hex: string) => void;
  /** Pen width in paper pixels. Stamps scale with it. */
  setWidth: (paperPixels: number) => void;
  setStamp: (stamp: StampId) => void;
  undo: () => void;
  redo: () => void;
  /** Erases everything. Can be undone. */
  clear: () => void;
  /**
   * Replaces the paper with a saved drawing, or with a blank paper when given null.
   * Undo history starts over.
   */
  load: (image: CanvasImageSource | null) => void;
  /** The paper as a PNG data URL. */
  toDataUrl: () => string;
  /** True when nothing is drawn. */
  isEmpty: () => boolean;
  /** The paper bitmap. Untouched areas are transparent. */
  getCanvas: () => HTMLCanvasElement;
  dispose: () => void;
};

/** One undoable change: the pixels of a rectangle before and after. */
type Patch = { x: number; y: number; before: ImageData; after: ImageData };

type ActiveStroke = {
  pointerId: number;
  /** The last two raw points; the curve is drawn one point behind the finger. */
  previous: Point;
  current: Point;
};

const MAX_UNDO_STEPS = 30;
/** Undo memory budget. A full-paper step (clear, big fill) costs about 8 MB. */
const MAX_UNDO_BYTES = 96 * 1024 * 1024;
const STAMP_SCALE = 5.5;
/** Each stamp lands tilted by up to this angle either way, so a row of them looks lively. */
const STAMP_TILT = 0.2;
const SPARKLE_GOLD = "#ffc928";

/**
 * Finger drawing on a fixed-size square paper. Pointer positions and the stroke in progress
 * live here, never in React state (docs/adr/0003).
 */
export function createDrawEngine(
  canvas: HTMLCanvasElement,
  options: DrawEngineOptions = {},
): DrawEngine {
  canvas.width = PAPER_SIZE;
  canvas.height = PAPER_SIZE;
  // Pixels are read back often (undo patches, bucket fill), so keep the bitmap on the CPU.
  const context = canvas.getContext("2d", { willReadFrequently: true });
  // A copy of the paper as it was before the action in progress, to cut "before" patches from.
  const settled = document.createElement("canvas");
  settled.width = PAPER_SIZE;
  settled.height = PAPER_SIZE;
  const settledContext = settled.getContext("2d", { willReadFrequently: true });
  if (!context || !settledContext) {
    throw new Error("2D canvas is not available on this device");
  }
  context.lineCap = "round";
  context.lineJoin = "round";

  const newHistory = () =>
    createHistory<Patch>({
      maxEntries: MAX_UNDO_STEPS,
      maxBytes: MAX_UNDO_BYTES,
      sizeOf: (patch) => patch.before.data.length + patch.after.data.length,
    });
  let history = newHistory();
  const stampLayers = new Map(
    STAMPS.map((stamp) => [
      stamp.id,
      stamp.layers.map((layer) => ({ layer, path: new Path2D(layer.path) })),
    ]),
  );

  let tool: ToolId = "pen";
  let color = "#000000";
  let width = 24;
  let stamp: StampId = "poop";
  let empty = true;
  let stroke: ActiveStroke | null = null;
  /** Length drawn with the rainbow pen so far; it carries on from stroke to stroke. */
  let rainbowTravel = 0;
  let sparkleTravel = 0;
  let glitterTravel = 0;
  let dirty: Rect | null = null;

  const touch = (at: Point, reach: number) => {
    const x0 = Math.max(0, Math.floor(at.x - reach));
    const y0 = Math.max(0, Math.floor(at.y - reach));
    const x1 = Math.min(PAPER_SIZE, Math.ceil(at.x + reach));
    const y1 = Math.min(PAPER_SIZE, Math.ceil(at.y + reach));
    if (!dirty) {
      dirty = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
      return;
    }
    const right = Math.max(dirty.x + dirty.width, x1);
    const bottom = Math.max(dirty.y + dirty.height, y1);
    dirty.x = Math.min(dirty.x, x0);
    dirty.y = Math.min(dirty.y, y0);
    dirty.width = right - dirty.x;
    dirty.height = bottom - dirty.y;
  };

  const refreshEmpty = () => {
    const blank = isBlank(
      context.getImageData(0, 0, PAPER_SIZE, PAPER_SIZE).data,
    );
    if (blank === empty) return;
    empty = blank;
    options.onEmptyChange?.(blank);
  };

  const notifyHistory = () => {
    options.onHistoryChange?.({
      canUndo: history.canUndo(),
      canRedo: history.canRedo(),
    });
  };

  /** Ends the action in progress: records what changed so it can be undone. */
  const commit = (performed: ToolId) => {
    const rect = dirty;
    dirty = null;
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const before = settledContext.getImageData(
      rect.x,
      rect.y,
      rect.width,
      rect.height,
    );
    const after = context.getImageData(rect.x, rect.y, rect.width, rect.height);
    settledContext.putImageData(after, rect.x, rect.y);
    history.push({ x: rect.x, y: rect.y, before, after });
    notifyHistory();
    refreshEmpty();
    options.onAction?.(performed);
    options.onChange?.();
  };

  const restore = (pixels: ImageData, x: number, y: number) => {
    context.putImageData(pixels, x, y);
    settledContext.putImageData(pixels, x, y);
    notifyHistory();
    refreshEmpty();
    options.onChange?.();
  };

  const pointOf = (event: PointerEvent): Point =>
    toPaperPoint(
      { x: event.clientX, y: event.clientY },
      canvas.getBoundingClientRect(),
      PAPER_SIZE,
    );

  const inkFor = (travelled: number): string =>
    tool === "rainbow" ? `hsl(${rainbowHue(travelled)} 95% 60%)` : color;

  const drawTwinkle = (at: Point, size: number, fill: string) => {
    context.fillStyle = fill;
    context.beginPath();
    for (let k = 0; k < 8; k++) {
      const angle = (k * Math.PI) / 4;
      const reach = k % 2 === 0 ? size : size * 0.3;
      context.lineTo(
        at.x + Math.cos(angle) * reach,
        at.y + Math.sin(angle) * reach,
      );
    }
    context.closePath();
    context.fill();
  };

  const drawDot = (at: Point) => {
    context.globalCompositeOperation =
      tool === "eraser" ? "destination-out" : "source-over";
    context.fillStyle = inkFor(rainbowTravel);
    context.beginPath();
    context.arc(at.x, at.y, width / 2, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = "source-over";
    touch(at, width / 2 + 2);
  };

  const extend = (next: Point) => {
    if (!stroke) return;
    const segment = smoothSegment(stroke.previous, stroke.current, next);
    const length = distance(segment.from, segment.to);
    context.globalCompositeOperation =
      tool === "eraser" ? "destination-out" : "source-over";
    context.strokeStyle = inkFor(rainbowTravel);
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(segment.from.x, segment.from.y);
    context.quadraticCurveTo(
      segment.control.x,
      segment.control.y,
      segment.to.x,
      segment.to.y,
    );
    context.stroke();
    context.globalCompositeOperation = "source-over";
    if (tool === "rainbow") rainbowTravel += length;
    if (tool === "sparkle") {
      sparkleTravel += length;
      glitterTravel += length;
      // Fine glitter grains across the line.
      const grainSpacing = Math.max(5, width * 0.22);
      while (glitterTravel >= grainSpacing) {
        glitterTravel -= grainSpacing;
        const angle = Math.random() * Math.PI * 2;
        const offset = Math.random() * width * 0.42;
        context.fillStyle =
          Math.random() < 0.6
            ? "rgba(255,255,255,0.9)"
            : "rgba(255,240,150,0.95)";
        context.beginPath();
        context.arc(
          segment.to.x + Math.cos(angle) * offset,
          segment.to.y + Math.sin(angle) * offset,
          Math.max(1.5, width * (0.05 + Math.random() * 0.06)),
          0,
          Math.PI * 2,
        );
        context.fill();
      }
      // Big gold stars on and beside the line. Gold shows on white paper, where white would not.
      const starSpacing = Math.max(24, width * 0.95);
      while (sparkleTravel >= starSpacing) {
        sparkleTravel -= starSpacing;
        const angle = Math.random() * Math.PI * 2;
        const offset = Math.random() * width * 0.9;
        const at = {
          x: segment.to.x + Math.cos(angle) * offset,
          y: segment.to.y + Math.sin(angle) * offset,
        };
        const size = Math.max(14, width * (0.8 + Math.random() * 0.6));
        const glow = context.createRadialGradient(
          at.x,
          at.y,
          0,
          at.x,
          at.y,
          size * 1.3,
        );
        glow.addColorStop(0, "rgba(255,214,64,0.6)");
        glow.addColorStop(1, "rgba(255,214,64,0)");
        context.fillStyle = glow;
        context.beginPath();
        context.arc(at.x, at.y, size * 1.3, 0, Math.PI * 2);
        context.fill();
        drawTwinkle(at, size, SPARKLE_GOLD);
        drawTwinkle(at, size * 0.5, "#ffffff");
      }
    }
    // Stars reach well past the line, so the changed area is wider than the stroke.
    const reach = Math.max(width * 3.2, 40);
    touch(segment.from, reach);
    touch(segment.control, reach);
    touch(segment.to, reach);
    stroke.previous = stroke.current;
    stroke.current = next;
  };

  const placeStamp = (at: Point) => {
    const layers = stampLayers.get(stamp);
    if (!layers) return;
    const size = width * STAMP_SCALE;
    context.save();
    context.translate(at.x, at.y);
    context.rotate((Math.random() * 2 - 1) * STAMP_TILT);
    context.scale(size / 100, size / 100);
    context.translate(-50, -50);
    for (const { layer, path } of layers) {
      context.fillStyle = stampLayerColor(layer, color);
      context.fill(path);
    }
    context.restore();
    // A tilted stamp reaches as far as the corner of its box.
    touch(at, (size / 2) * Math.SQRT2 + 2);
    commit("stamp");
  };

  const pourBucket = (at: Point) => {
    const pixels = context.getImageData(0, 0, PAPER_SIZE, PAPER_SIZE);
    const changed = floodFill(
      pixels.data,
      PAPER_SIZE,
      PAPER_SIZE,
      at.x,
      at.y,
      hexToRgb(color),
    );
    if (!changed) return;
    context.putImageData(
      pixels,
      0,
      0,
      changed.x,
      changed.y,
      changed.width,
      changed.height,
    );
    dirty = changed;
    commit("bucket");
  };

  const onPointerDown = (event: PointerEvent) => {
    // One finger draws; extra fingers are ignored so a resting palm does not start strokes.
    if (stroke) return;
    const at = pointOf(event);
    if (tool === "stamp") {
      placeStamp(at);
      return;
    }
    if (tool === "bucket") {
      pourBucket(at);
      return;
    }
    stroke = { pointerId: event.pointerId, previous: at, current: at };
    canvas.setPointerCapture(event.pointerId);
    drawDot(at);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!stroke || event.pointerId !== stroke.pointerId) return;
    // Coalesced events carry the positions the browser merged into this frame.
    const events = event.getCoalescedEvents?.() ?? [];
    for (const each of events.length > 0 ? events : [event]) {
      extend(pointOf(each));
    }
  };

  const onPointerEnd = (event: PointerEvent) => {
    if (!stroke || event.pointerId !== stroke.pointerId) return;
    // Draw the tail that the one-point lag left out.
    extend(stroke.current);
    stroke = null;
    commit(tool);
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);

  return {
    setTool: (next) => {
      tool = next;
    },
    setColor: (hex) => {
      color = hex;
    },
    setWidth: (paperPixels) => {
      width = paperPixels;
    },
    setStamp: (next) => {
      stamp = next;
    },
    undo: () => {
      if (stroke) return;
      const patch = history.undo();
      if (patch) restore(patch.before, patch.x, patch.y);
    },
    redo: () => {
      if (stroke) return;
      const patch = history.redo();
      if (patch) restore(patch.after, patch.x, patch.y);
    },
    clear: () => {
      if (stroke || empty) return;
      context.clearRect(0, 0, PAPER_SIZE, PAPER_SIZE);
      dirty = { x: 0, y: 0, width: PAPER_SIZE, height: PAPER_SIZE };
      commit("eraser");
    },
    load: (image) => {
      stroke = null;
      dirty = null;
      for (const target of [context, settledContext]) {
        target.clearRect(0, 0, PAPER_SIZE, PAPER_SIZE);
        if (image) target.drawImage(image, 0, 0, PAPER_SIZE, PAPER_SIZE);
      }
      history = newHistory();
      notifyHistory();
      refreshEmpty();
    },
    toDataUrl: () => canvas.toDataURL("image/png"),
    isEmpty: () => empty,
    getCanvas: () => canvas,
    dispose: () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
    },
  };
}

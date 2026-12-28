import { PAPER_SIZE } from "../../core/palette";
import { type Point, smoothSegment, toPaperPoint } from "../../core/stroke";

export type DrawEngineOptions = {
  /** Called when the paper goes from empty to drawn-on or back. */
  onEmptyChange?: (empty: boolean) => void;
};

export type DrawEngine = {
  setColor: (hex: string) => void;
  setWidth: (paperPixels: number) => void;
  /** The paper bitmap. Untouched areas are transparent. */
  getCanvas: () => HTMLCanvasElement;
  dispose: () => void;
};

type ActiveStroke = {
  pointerId: number;
  /** The last two raw points; the curve is drawn one point behind the finger. */
  previous: Point;
  current: Point;
};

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
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("2D canvas is not available on this device");
  }
  context.lineCap = "round";
  context.lineJoin = "round";

  let color = "#000000";
  let width = 24;
  let empty = true;
  let stroke: ActiveStroke | null = null;

  const markDrawn = () => {
    if (!empty) return;
    empty = false;
    options.onEmptyChange?.(false);
  };

  const pointOf = (event: PointerEvent): Point =>
    toPaperPoint(
      { x: event.clientX, y: event.clientY },
      canvas.getBoundingClientRect(),
      PAPER_SIZE,
    );

  const drawDot = (at: Point) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(at.x, at.y, width / 2, 0, Math.PI * 2);
    context.fill();
  };

  const extend = (next: Point) => {
    if (!stroke) return;
    const segment = smoothSegment(stroke.previous, stroke.current, next);
    context.strokeStyle = color;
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
    stroke.previous = stroke.current;
    stroke.current = next;
  };

  const onPointerDown = (event: PointerEvent) => {
    // One finger draws; extra fingers are ignored so a resting palm does not start strokes.
    if (stroke) return;
    const at = pointOf(event);
    stroke = { pointerId: event.pointerId, previous: at, current: at };
    canvas.setPointerCapture(event.pointerId);
    drawDot(at);
    markDrawn();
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
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerEnd);
  canvas.addEventListener("pointercancel", onPointerEnd);

  return {
    setColor: (hex) => {
      color = hex;
    },
    setWidth: (paperPixels) => {
      width = paperPixels;
    },
    getCanvas: () => canvas,
    dispose: () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
    },
  };
}

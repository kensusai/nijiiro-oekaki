export type Point = { x: number; y: number };

/** One smooth piece of a stroke: a quadratic curve from `from` to `to` bending toward `control`. */
export type CurveSegment = { from: Point; control: Point; to: Point };

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Smooths the corner at `current` given its neighbours: the curve runs between the two
 * midpoints and uses the raw point as the control. Consecutive segments join without a kink,
 * so a stroke can be drawn incrementally as points arrive.
 */
export function smoothSegment(
  previous: Point,
  current: Point,
  next: Point,
): CurveSegment {
  return {
    from: midpoint(previous, current),
    control: current,
    to: midpoint(current, next),
  };
}

/**
 * Maps a pointer position inside the on-screen paper rectangle to paper pixels.
 * Positions outside the rectangle are clamped to the paper edge.
 */
export function toPaperPoint(
  client: Point,
  rect: { left: number; top: number; width: number; height: number },
  paperSize: number,
): Point {
  const clamp = (value: number) => Math.min(paperSize, Math.max(0, value));
  return {
    x: clamp(((client.x - rect.left) / rect.width) * paperSize),
    y: clamp(((client.y - rect.top) / rect.height) * paperSize),
  };
}

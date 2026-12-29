/**
 * Where the solid sits over the camera picture.
 * `x` and `y` are fractions of half the screen (0 is the middle, 1 the right or top edge),
 * so the spot survives a rotation of the device.
 */
export type Placement = {
  x: number;
  y: number;
  /** Size relative to the size the solid opens at. */
  scale: number;
  /** Turn around the upright axis, in radians. */
  turn: number;
};

export const PLACEMENT_START: Placement = { x: 0, y: 0, scale: 1, turn: 0 };

export const MIN_SCALE = 0.4;
export const MAX_SCALE = 2.5;
/** The middle of the solid stays this far inside the screen, so it can always be grabbed. */
export const MAX_OFFSET = 0.85;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** Moves the solid by a fraction of half the screen; it stops near the edges. */
export function movePlacement(
  placement: Placement,
  dx: number,
  dy: number,
): Placement {
  return {
    ...placement,
    x: clamp(placement.x + dx, -MAX_OFFSET, MAX_OFFSET),
    y: clamp(placement.y + dy, -MAX_OFFSET, MAX_OFFSET),
  };
}

/**
 * Applies a two-finger gesture.
 * @param ratio How much the distance between the fingers changed (1 is no change).
 * @param twist How far the line between the fingers turned, in radians.
 */
export function pinchPlacement(
  placement: Placement,
  ratio: number,
  twist: number,
): Placement {
  const safeRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  return {
    ...placement,
    scale: clamp(placement.scale * safeRatio, MIN_SCALE, MAX_SCALE),
    turn: placement.turn + (Number.isFinite(twist) ? twist : 0),
  };
}

/** The smallest turn from one angle to another, so a twist never jumps by a full circle. */
export function angleDelta(from: number, to: number): number {
  const full = Math.PI * 2;
  return ((((to - from + Math.PI) % full) + full) % full) - Math.PI;
}

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * The part of a picture that fills a frame of another shape without stretching ("cover"):
 * the picture is cut equally on both sides of its longer direction.
 * @returns the rectangle to take from the picture, or null when a size is empty.
 */
export function coverSource(
  pictureWidth: number,
  pictureHeight: number,
  frameWidth: number,
  frameHeight: number,
): Rect | null {
  if (
    !(
      pictureWidth > 0 &&
      pictureHeight > 0 &&
      frameWidth > 0 &&
      frameHeight > 0
    )
  ) {
    return null;
  }
  const frameAspect = frameWidth / frameHeight;
  if (pictureWidth / pictureHeight > frameAspect) {
    const width = pictureHeight * frameAspect;
    return {
      x: (pictureWidth - width) / 2,
      y: 0,
      width,
      height: pictureHeight,
    };
  }
  const height = pictureWidth / frameAspect;
  return {
    x: 0,
    y: (pictureHeight - height) / 2,
    width: pictureWidth,
    height,
  };
}

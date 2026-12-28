export type Rect = { x: number; y: number; width: number; height: number };

/** How different (0-255) a pixel may be from the tapped one and still be filled. */
const DEFAULT_TOLERANCE = 48;

/**
 * Bucket fill: colours the tapped area and everything connected to it that looks the same.
 * Soft edges of neighbouring lines are tinted underneath so no pale halo is left.
 *
 * @param data  RGBA pixels, modified in place.
 * @returns the changed rectangle, or null when nothing changed.
 */
export function floodFill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
  fill: readonly [number, number, number],
  tolerance: number = DEFAULT_TOLERANCE,
): Rect | null {
  const sx = Math.floor(seedX);
  const sy = Math.floor(seedY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;

  // Compare premultiplied colour so that "transparent" matches whatever its hidden RGB is.
  const premultiplied = (at: number): [number, number, number, number] => {
    const alpha = data[at + 3] as number;
    return [
      ((data[at] as number) * alpha) / 255,
      ((data[at + 1] as number) * alpha) / 255,
      ((data[at + 2] as number) * alpha) / 255,
      alpha,
    ];
  };
  const seed = premultiplied((sy * width + sx) * 4);
  if (
    seed[3] === 255 &&
    Math.abs(seed[0] - fill[0]) +
      Math.abs(seed[1] - fill[1]) +
      Math.abs(seed[2] - fill[2]) ===
      0
  ) {
    return null;
  }
  const matches = (pixel: number): boolean => {
    const p = premultiplied(pixel * 4);
    return (
      Math.abs(p[0] - seed[0]) <= tolerance &&
      Math.abs(p[1] - seed[1]) <= tolerance &&
      Math.abs(p[2] - seed[2]) <= tolerance &&
      Math.abs(p[3] - seed[3]) <= tolerance
    );
  };

  const filled = new Uint8Array(width * height);
  const stack: number[] = [sy * width + sx];
  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  while (stack.length > 0) {
    const start = stack.pop() as number;
    if (filled[start] || !matches(start)) continue;
    const y = Math.floor(start / width);
    let left = start % width;
    let right = left;
    while (
      left > 0 &&
      !filled[y * width + left - 1] &&
      matches(y * width + left - 1)
    )
      left--;
    while (
      right < width - 1 &&
      !filled[y * width + right + 1] &&
      matches(y * width + right + 1)
    ) {
      right++;
    }
    for (let x = left; x <= right; x++) {
      filled[y * width + x] = 1;
      if (y > 0) stack.push((y - 1) * width + x);
      if (y < height - 1) stack.push((y + 1) * width + x);
    }
    minX = Math.min(minX, left);
    maxX = Math.max(maxX, right);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }

  // Grow the rectangle by one pixel for the edge tinting below.
  minX = Math.max(0, minX - 1);
  minY = Math.max(0, minY - 1);
  maxX = Math.min(width - 1, maxX + 1);
  maxY = Math.min(height - 1, maxY + 1);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const pixel = y * width + x;
      const at = pixel * 4;
      if (filled[pixel]) {
        data[at] = fill[0];
        data[at + 1] = fill[1];
        data[at + 2] = fill[2];
        data[at + 3] = 255;
        continue;
      }
      const alpha = data[at + 3] as number;
      if (alpha === 255) continue;
      const touchesFill =
        (x > 0 && filled[pixel - 1]) ||
        (x < width - 1 && filled[pixel + 1]) ||
        (y > 0 && filled[pixel - width]) ||
        (y < height - 1 && filled[pixel + width]);
      if (!touchesFill) continue;
      // Put the fill colour underneath a half-transparent edge pixel.
      const keep = alpha / 255;
      data[at] = (data[at] as number) * keep + fill[0] * (1 - keep);
      data[at + 1] = (data[at + 1] as number) * keep + fill[1] * (1 - keep);
      data[at + 2] = (data[at + 2] as number) * keep + fill[2] * (1 - keep);
      data[at + 3] = 255;
    }
  }
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** True when no pixel is drawn. */
export function isBlank(data: Uint8ClampedArray): boolean {
  for (let at = 3; at < data.length; at += 4) {
    if (data[at] !== 0) return false;
  }
  return true;
}

/** Parses "#rrggbb" into its three channels. */
export function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

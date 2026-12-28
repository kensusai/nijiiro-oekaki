export type Rect = { x: number; y: number; width: number; height: number };

/** How different (0-255) a pixel may be from the tapped one and still be filled. */
const DEFAULT_TOLERANCE = 48;
/**
 * Gaps in an outline up to about twice this many pixels wide are treated as closed, so a shape
 * a child did not quite finish can still be filled without the colour escaping.
 */
const DEFAULT_GAP_RADIUS = 36;
/** How far the colour follows a bridge or a narrow corner, as a multiple of the gap radius. */
const BRIDGE_REACH = 3;

/**
 * Bucket fill: colours the tapped area and everything connected to it that looks the same.
 * Small gaps in the surrounding lines are bridged, and the bridge takes the colour too.
 * Soft edges of neighbouring lines are tinted underneath so no pale halo is left.
 *
 * @param data  RGBA pixels, modified in place.
 * @param gapRadius Half the widest gap to bridge, in pixels. 0 bridges nothing.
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
  gapRadius: number = DEFAULT_GAP_RADIUS,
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

  const count = width * height;
  const open = new Uint8Array(count);
  for (let pixel = 0; pixel < count; pixel++) {
    if (matches(pixel)) open[pixel] = 1;
  }
  const seedPixel = sy * width + sx;
  if (!open[seedPixel]) return null;

  // Lines with their gaps bridged. A tap inside a space narrower than the gaps being bridged
  // lands on a bridge; then smaller and smaller gaps are tried, so that a small shape is still
  // protected against the gaps that are small for it, and any space can be filled in the end.
  let walls: Uint8Array | null = null;
  let bridgeReach = 0;
  for (let radius = gapRadius; radius >= 2; radius = Math.floor(radius / 2)) {
    const bridged = closeGaps(open, width, height, radius);
    if (!bridged[seedPixel]) {
      walls = bridged;
      bridgeReach = radius * BRIDGE_REACH;
      break;
    }
  }

  const filled = new Uint8Array(count);
  const queue = new Int32Array(count);
  let tail = 0;
  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  const take = (pixel: number) => {
    filled[pixel] = 1;
    queue[tail++] = pixel;
    const x = pixel % width;
    const y = (pixel - x) / width;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  /** Calls `visit` for the open, unfilled neighbours of a pixel. */
  const around = (pixel: number, visit: (neighbour: number) => void) => {
    const x = pixel % width;
    if (x > 0) visit(pixel - 1);
    if (x < width - 1) visit(pixel + 1);
    if (pixel >= width) visit(pixel - width);
    if (pixel < count - width) visit(pixel + width);
  };

  // First the free space connected to the tap: everything open that is not a bridge.
  take(seedPixel);
  for (let head = 0; head < tail; head++) {
    around(queue[head] as number, (neighbour) => {
      if (!filled[neighbour] && open[neighbour] && !walls?.[neighbour]) {
        take(neighbour);
      }
    });
  }

  // Then a limited way into the bridges next to it. That colours the bridged gaps and the
  // narrow corners of the shape, but the colour cannot run on through a gap: free space on
  // the far side is never entered from a bridge, and a narrow channel is only followed so far.
  if (walls) {
    const bridges = walls;
    let levelEnd = tail;
    let head = 0;
    for (let depth = 0; depth < bridgeReach && head < tail; depth++) {
      for (; head < levelEnd; head++) {
        around(queue[head] as number, (neighbour) => {
          if (!filled[neighbour] && open[neighbour] && bridges[neighbour]) {
            take(neighbour);
          }
        });
      }
      levelEnd = tail;
    }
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

/**
 * Marks the lines (everything not `open`) grown by `radius` and shrunk back again. Gaps and
 * crevices narrower than twice the radius stay marked; wide spaces come out unmarked.
 */
function closeGaps(
  open: Uint8Array,
  width: number,
  height: number,
  radius: number,
): Uint8Array {
  const lines = new Uint8Array(open.length);
  for (let pixel = 0; pixel < open.length; pixel++) {
    lines[pixel] = open[pixel] ? 0 : 1;
  }
  const grown = spread(lines, width, height, radius, 1);
  // Shrinking is growing the unmarked part. Beyond the paper counts as marked, so the shrink
  // does not eat into lines that touch the paper's edge.
  return spread(grown, width, height, radius, 0);
}

/** Every pixel within `radius` (in a square) of a pixel equal to `value` takes that value. */
function spread(
  source: Uint8Array,
  width: number,
  height: number,
  radius: number,
  value: 0 | 1,
): Uint8Array {
  const pass = (
    input: Uint8Array,
    lines: number,
    length: number,
    lineStep: number,
    step: number,
  ) => {
    const output = new Uint8Array(input.length);
    for (let line = 0; line < lines; line++) {
      const base = line * lineStep;
      // Sliding window: how many pixels in [k - radius, k + radius] hold `value`.
      let inside = 0;
      for (let k = 0; k < Math.min(radius, length); k++) {
        if (input[base + k * step] === value) inside++;
      }
      for (let k = 0; k < length; k++) {
        const entering = k + radius;
        if (entering < length && input[base + entering * step] === value) {
          inside++;
        }
        const leaving = k - radius - 1;
        if (leaving >= 0 && input[base + leaving * step] === value) inside--;
        output[base + k * step] = inside > 0 ? value : ((1 - value) as 0 | 1);
      }
    }
    return output;
  };
  const rows = pass(source, height, width, width, 1);
  return pass(rows, width, height, 1, width);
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

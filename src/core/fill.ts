export type Rect = { x: number; y: number; width: number; height: number };

/** How different (0-255) a pixel may be from the tapped one and still be filled. */
const DEFAULT_TOLERANCE = 48;
/**
 * The widest gap in an outline that is treated as closed is about twice this many pixels, so
 * a shape a child did not quite finish can still be filled without the colour escaping.
 * Smaller shapes get proportionally smaller limits.
 */
const DEFAULT_GAP_RADIUS = 128;
/**
 * A region counts as a shape with gaps only while at most this share of its border is open.
 * With more of it open, it is taken for background and filled without regard to gaps.
 */
const MAX_OPEN_SHARE = 0.15;

/**
 * Bucket fill: colours the tapped area and everything connected to it that looks the same.
 * When the tapped shape's outline has gaps, the colour stops at the gaps instead of running out
 * (see `spread`). The background, and shapes that are closed, are filled as usual.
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

  // First the plain fill: everything connected to the tap. If that stays away from the paper's
  // edge, the tapped shape is closed and this is the answer.
  let region = spread(open, width, height, seedPixel, null);
  if (region.touchesEdge && gapRadius >= 2) {
    // The colour reached the edge. Either the background was tapped, or a shape whose outline
    // has gaps. Try again without going through gaps. If that stays away from the edge and is
    // mostly surrounded by lines, it was a shape, and this second fill is the answer.
    // Otherwise it was the background (possibly a pocket of it between several shapes).
    const guarded = spread(
      open,
      width,
      height,
      seedPixel,
      measureRoom(open, width, height, seedPixel, gapRadius),
    );
    if (
      !guarded.touchesEdge &&
      openShare(guarded.filled, open, width, height) <= MAX_OPEN_SHARE
    ) {
      region = guarded;
    }
  }
  const { filled } = region;
  let { minX, minY, maxX, maxY } = region;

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
 * How much of a filled region's border is open paper rather than a line (0 to 1). A shape with
 * gaps in its outline has a low share; a patch of background between shapes has a high one.
 */
function openShare(
  filled: Uint8Array,
  open: Uint8Array,
  width: number,
  height: number,
): number {
  let onLine = 0;
  let onOpen = 0;
  const look = (neighbour: number) => {
    if (filled[neighbour]) return;
    if (open[neighbour]) onOpen++;
    else onLine++;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      if (!filled[pixel]) continue;
      if (x > 0) look(pixel - 1);
      if (x < width - 1) look(pixel + 1);
      if (y > 0) look(pixel - width);
      if (y < height - 1) look(pixel + width);
    }
  }
  const total = onLine + onOpen;
  return total === 0 ? 0 : onOpen / total;
}

/** How much room there is around each spot of the paper, and around the tapped one. */
type Room = {
  /** Width of the paper in 2x2 blocks; `tightness` has one entry per block. */
  blocksWide: number;
  /** 0 is the roomiest; higher is tighter. */
  tightness: Uint8Array;
  seedTightness: number;
};

/**
 * Measures the room around every open spot: the index of the largest square (from a list of
 * shrinking sizes, largest first) that fits there between the lines. The room is the same right
 * across a passage, which makes it a measure of the passage's width.
 * Measured on a grid of 2x2 blocks: a quarter of the work, and room does not need more detail.
 */
function measureRoom(
  open: Uint8Array,
  width: number,
  height: number,
  seedPixel: number,
  gapRadius: number,
): Room {
  const blocksWide = Math.ceil(width / 2);
  const blocksHigh = Math.ceil(height / 2);
  const blockCount = blocksWide * blocksHigh;
  const blockOf = (pixel: number) => {
    const x = pixel % width;
    return (((pixel - x) / width) >> 1) * blocksWide + (x >> 1);
  };
  // A block is open only when all of its pixels are, so thin lines are never lost.
  const openBlocks = new Uint8Array(blockCount).fill(1);
  for (let pixel = 0; pixel < open.length; pixel++) {
    if (!open[pixel]) openBlocks[blockOf(pixel)] = 0;
  }
  const radii: number[] = [];
  for (
    let radius = Math.round(gapRadius / 2);
    radius >= 1;
    radius = Math.floor(radius * 0.75)
  ) {
    radii.push(radius);
  }
  // Spots where not even the smallest square fits keep the tightest value.
  const tightness = new Uint8Array(blockCount).fill(radii.length);
  const seedBlock = blockOf(seedPixel);
  let seedTightness = radii.length;
  for (let index = 0; index < radii.length; index++) {
    const bridged = closeGaps(
      openBlocks,
      blocksWide,
      blocksHigh,
      radii[index] as number,
    );
    // Squares wider than the space around the tap say nothing useful: skip them.
    if (bridged[seedBlock]) continue;
    if (seedTightness === radii.length) seedTightness = index;
    for (let block = 0; block < blockCount; block++) {
      if (!bridged[block] && tightness[block] === radii.length) {
        tightness[block] = index;
      }
    }
  }
  // A block with a line in it may still hold open pixels, right at the line's edge. Those
  // have as much room as the open block beside them. Without this they would all count as
  // "tightest" and form a path along the outside of every outline.
  const settled = tightness.slice();
  for (let by = 0; by < blocksHigh; by++) {
    for (let bx = 0; bx < blocksWide; bx++) {
      const block = by * blocksWide + bx;
      if (openBlocks[block]) continue;
      let roomiest = radii.length;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = bx + dx;
          const ny = by + dy;
          if (nx < 0 || ny < 0 || nx >= blocksWide || ny >= blocksHigh)
            continue;
          const neighbour = ny * blocksWide + nx;
          if (openBlocks[neighbour]) {
            roomiest = Math.min(roomiest, tightness[neighbour] as number);
          }
        }
      }
      settled[block] = roomiest;
    }
  }
  return { blocksWide, tightness: settled, seedTightness };
}

/**
 * Collects the open pixels the colour reaches from the tap.
 * With `room`, the colour goes anywhere within space as roomy as the tapped spot, but into
 * tighter space it only ever moves towards less room. That fills the narrow corners of a shape
 * and each gap in its outline up to the gap's narrowest point; beyond that point the room grows
 * again, so the colour stops instead of running out through the gap.
 */
function spread(
  open: Uint8Array,
  width: number,
  height: number,
  seedPixel: number,
  room: Room | null,
): {
  filled: Uint8Array;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  touchesEdge: boolean;
} {
  const count = open.length;
  const tightnessAt = (pixel: number): number => {
    if (!room) return 0;
    const x = pixel % width;
    const block = (((pixel - x) / width) >> 1) * room.blocksWide + (x >> 1);
    return room.tightness[block] as number;
  };
  const limit = room ? room.seedTightness : 0;
  const filled = new Uint8Array(count);
  const queue = new Int32Array(count);
  let tail = 0;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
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
  take(seedPixel);
  for (let head = 0; head < tail; head++) {
    const pixel = queue[head] as number;
    const here = tightnessAt(pixel);
    const x = pixel % width;
    for (let side = 0; side < 4; side++) {
      let neighbour = -1;
      if (side === 0 && x > 0) neighbour = pixel - 1;
      else if (side === 1 && x < width - 1) neighbour = pixel + 1;
      else if (side === 2 && pixel >= width) neighbour = pixel - width;
      else if (side === 3 && pixel < count - width) neighbour = pixel + width;
      if (neighbour < 0 || filled[neighbour] || !open[neighbour]) continue;
      const there = tightnessAt(neighbour);
      if (there >= here || (here <= limit && there <= limit)) take(neighbour);
    }
  }
  return {
    filled,
    minX,
    minY,
    maxX,
    maxY,
    touchesEdge:
      minX === 0 || minY === 0 || maxX === width - 1 || maxY === height - 1,
  };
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
  const grown = smear(lines, width, height, radius, 1);
  // Shrinking is growing the unmarked part. Beyond the paper counts as marked, so the shrink
  // does not eat into lines that touch the paper's edge.
  return smear(grown, width, height, radius, 0);
}

/** Every pixel within `radius` (in a square) of a pixel equal to `value` takes that value. */
function smear(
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

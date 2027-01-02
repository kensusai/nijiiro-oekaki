/** What a touch on the paper does. */
export type ToolId =
  "pen" | "rainbow" | "sparkle" | "eraser" | "stamp" | "bucket";

/** The fill of one stamp layer: the pen colour the child picked, or a fixed colour. */
export type StampFill = "ink" | `#${string}`;

/** One flat-coloured piece of a stamp. `path` is SVG path data inside a 100x100 box. */
export type StampLayer = { fill: StampFill; path: string };

/** A stamp picture. Layers are painted in order, later ones on top. */
export type Stamp = { id: string; name: string; layers: readonly StampLayer[] };

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
const circle = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);

// One layer per shape: shapes joined into one path would cut holes where they overlap.
const layer =
  (fill: StampFill) =>
  (...paths: string[]): StampLayer[] =>
    paths.map((path) => ({ fill, path }));
// Bodies take the pen colour. So that a face shows on every pen colour (black included),
// only white goes straight onto a body, and dark details go onto white.
const ink = layer("ink");
const white = layer("#ffffff");
const dark = layer("#3b2a4a");
const pink = layer("#ff7a9c");
const flame = layer("#ff9a3c");

export const STAMPS = [
  {
    id: "poop",
    name: "うんち",
    layers: [
      ...ink(
        ellipse(50, 78, 40, 16),
        ellipse(50, 58, 30, 15),
        ellipse(50, 40, 20, 13),
        "M36 36C34 22 50 18 54 5C66 16 66 28 62 36Z",
      ),
      ...white(circle(38, 57, 8), circle(62, 57, 8), "M36 73Q50 90 64 73Z"),
      ...dark(circle(40, 58, 4), circle(60, 58, 4)),
    ],
  },
  {
    id: "ghost",
    name: "おばけ",
    layers: [
      ...ink(
        "M14 52C14 24 30 8 50 8C70 8 86 24 86 52V92L74 82L62 92L50 82L38 92L26 82L14 92Z",
      ),
      ...white(circle(37, 40, 9), circle(63, 40, 9), ellipse(50, 64, 11, 10)),
      ...dark(circle(40, 42, 4.5), circle(60, 42, 4.5)),
      ...pink(ellipse(50, 69, 6, 5)),
    ],
  },
  {
    id: "monster",
    name: "かいじゅう",
    layers: [
      ...ink(circle(50, 56, 36), "M22 38L12 6L40 26Z", "M78 38L88 6L60 26Z"),
      ...white(
        circle(50, 44, 16),
        "M28 66L34 78L40 66L46 78L52 66L58 78L64 66L70 78L76 66Z",
      ),
      ...dark(circle(52, 46, 8)),
      ...white(circle(55, 43, 2.5)),
    ],
  },
  {
    id: "octopus",
    name: "たこ",
    layers: [
      ...ink(
        circle(50, 38, 30),
        "M20 38V76a10 10 0 0 0 20 0a10 10 0 0 0 20 0a10 10 0 0 0 20 0V38Z",
        circle(14, 79, 9),
        circle(86, 79, 9),
      ),
      ...white(circle(37, 36, 9), circle(63, 36, 9), circle(50, 56, 8)),
      ...dark(circle(37, 38, 4.5), circle(63, 38, 4.5), circle(50, 56, 4)),
    ],
  },
  {
    id: "cat",
    name: "ねこ",
    layers: [
      ...ink(
        ellipse(50, 58, 38, 32),
        "M14 52L16 10L46 32Z",
        "M86 52L84 10L54 32Z",
      ),
      ...white(
        ellipse(34, 54, 8, 10),
        ellipse(66, 54, 8, 10),
        ellipse(50, 74, 12, 8),
      ),
      ...dark(ellipse(34, 55, 3, 8), ellipse(66, 55, 3, 8)),
      ...pink("M45 69H55L50 75Z"),
    ],
  },
  {
    id: "robot",
    name: "ろぼっと",
    layers: [
      ...ink(
        "M18 30a8 8 0 0 1 8-8H74a8 8 0 0 1 8 8V80a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8Z",
        "M47 8h6v16h-6Z",
        circle(50, 9, 7),
        "M8 44h12v20H8Z",
        "M80 44h12v20H80Z",
      ),
      ...white(circle(35, 46, 11), circle(66, 46, 8), "M30 66H70V80H30Z"),
      ...dark(
        circle(35, 46, 5),
        circle(66, 46, 3.5),
        "M39 66h2v14h-2Z",
        "M49 66h2v14h-2Z",
        "M59 66h2v14h-2Z",
      ),
    ],
  },
  {
    id: "ufo",
    name: "ゆーふぉー",
    layers: [
      ...ink(circle(50, 40, 26)),
      ...white(circle(50, 40, 21)),
      ...ink(circle(50, 44, 13)),
      ...white(circle(45, 42, 4), circle(55, 42, 4)),
      ...dark(circle(45, 43, 2), circle(55, 43, 2)),
      ...ink(
        ellipse(50, 64, 44, 15),
        "M28 72L18 94H26L38 76Z",
        "M72 72L82 94H74L62 76Z",
      ),
      ...white(
        circle(20, 63, 4),
        circle(40, 68, 4),
        circle(60, 68, 4),
        circle(80, 63, 4),
      ),
    ],
  },
  {
    id: "rocket",
    name: "ろけっと",
    layers: [
      ...flame("M38 70L42 96L50 84L58 96L62 70Z"),
      ...ink(
        "M50 4C66 18 70 42 68 72H32C30 42 34 18 50 4Z",
        "M33 50L12 82H33Z",
        "M67 50L88 82H67Z",
      ),
      ...white(circle(50, 38, 11)),
      ...dark(circle(50, 38, 5.5)),
    ],
  },
] as const satisfies readonly Stamp[];

/** The colour a stamp layer is painted with when the pen colour is `ink`. */
export function stampLayerColor(layer: StampLayer, ink: string): string {
  return layer.fill === "ink" ? ink : layer.fill;
}

export type StampId = (typeof STAMPS)[number]["id"];

/** Hue in degrees for a rainbow stroke after `distance` paper pixels: one full rainbow per cycle. */
export function rainbowHue(distance: number): number {
  const cycle = 900;
  return (((distance % cycle) + cycle) % cycle) * (360 / cycle);
}

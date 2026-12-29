/** What a touch on the paper does. */
export type ToolId =
  "pen" | "rainbow" | "sparkle" | "eraser" | "stamp" | "bucket";

/** A stamp shape. `path` is SVG path data inside a 100x100 box. */
export type Stamp = { id: string; name: string; path: string };

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

export const STAMPS = [
  {
    id: "star",
    name: "ほし",
    path: "M50 5L61 38L96 38L68 59L79 93L50 72L21 93L32 59L4 38L39 38Z",
  },
  {
    id: "heart",
    name: "はーと",
    path: "M50 90C20 68 6 49 6 31C6 17 17 8 28 8C38 8 46 14 50 22C54 14 62 8 72 8C83 8 94 17 94 31C94 49 80 68 50 90Z",
  },
  {
    id: "flower",
    name: "はな",
    path: [
      circle(50, 24, 18),
      circle(75, 42, 18),
      circle(66, 72, 18),
      circle(34, 72, 18),
      circle(25, 42, 18),
      circle(50, 51, 16),
    ].join(""),
  },
  { id: "circle", name: "まる", path: circle(50, 50, 44) },
  {
    id: "moon",
    name: "つき",
    path: "M62 6A44 44 0 1 0 94 62A34 34 0 1 1 62 6Z",
  },
  {
    id: "cloud",
    name: "くも",
    path: `${circle(28, 62, 20)}${circle(52, 46, 26)}${circle(74, 62, 20)}M28 52V82H74V52Z`,
  },
  { id: "diamond", name: "だいや", path: "M50 4L92 50L50 96L8 50Z" },
  {
    id: "drop",
    name: "しずく",
    path: "M50 6C70 34 84 50 84 66A34 34 0 1 1 16 66C16 50 30 34 50 6Z",
  },
] as const satisfies readonly Stamp[];

export type StampId = (typeof STAMPS)[number]["id"];

/** Hue in degrees for a rainbow stroke after `distance` paper pixels: one full rainbow per cycle. */
export function rainbowHue(distance: number): number {
  const cycle = 900;
  return (((distance % cycle) + cycle) % cycle) * (360 / cycle);
}

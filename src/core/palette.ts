/** A pen color the child can pick. `name` is the hiragana label for screen readers. */
export type PenColor = {
  id: string;
  name: string;
  hex: string;
};

export const PEN_COLORS = [
  { id: "red", name: "あか", hex: "#ff5d7a" },
  { id: "orange", name: "おれんじ", hex: "#ff9a3c" },
  { id: "yellow", name: "きいろ", hex: "#ffe14d" },
  { id: "green", name: "みどり", hex: "#4fd98b" },
  { id: "blue", name: "みずいろ", hex: "#3ec5ff" },
  { id: "purple", name: "むらさき", hex: "#7c6cff" },
  { id: "pink", name: "ぴんく", hex: "#ff8fd8" },
  { id: "black", name: "くろ", hex: "#3b2a4a" },
] as const satisfies readonly PenColor[];

export type PenColorId = (typeof PEN_COLORS)[number]["id"];

/** Pen widths in paper pixels (the paper is PAPER_SIZE pixels square). */
export const PEN_SIZES = [
  { id: "small", name: "ほそい", width: 12 },
  { id: "medium", name: "ふつう", width: 26 },
  { id: "large", name: "ふとい", width: 48 },
] as const;

export type PenSizeId = (typeof PEN_SIZES)[number]["id"];

/** Side length of the square drawing paper, in pixels. The same on every device. */
export const PAPER_SIZE = 1024;

export function penColorHex(id: PenColorId): string {
  return PEN_COLORS.find((color) => color.id === id)?.hex ?? PEN_COLORS[0].hex;
}

export function penWidth(id: PenSizeId): number {
  return PEN_SIZES.find((size) => size.id === id)?.width ?? PEN_SIZES[1].width;
}

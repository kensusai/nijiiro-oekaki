import { describe, expect, it } from "vitest";
import {
  EMPTY_PLAZA,
  isFull,
  keepExisting,
  movePiece,
  nextBackground,
  PLAZA_BACKGROUNDS,
  PLAZA_CAPACITY,
  parsePlaza,
  placePiece,
  removePiece,
  serializePlaza,
} from "./plaza";

const fill = (count: number) => {
  let plaza = EMPTY_PLAZA;
  for (let k = 0; k < count; k++) plaza = placePiece(plaza, `work-${k}`);
  return plaza;
};

describe("plaza", () => {
  it("places each new solid on its own spot", () => {
    const plaza = fill(PLAZA_CAPACITY);
    const spots = new Set(plaza.pieces.map((piece) => `${piece.u},${piece.v}`));
    expect(plaza.pieces).toHaveLength(PLAZA_CAPACITY);
    expect(spots.size).toBe(PLAZA_CAPACITY);
  });

  it("does not place a work twice or beyond capacity", () => {
    const once = placePiece(EMPTY_PLAZA, "a");
    expect(placePiece(once, "a")).toBe(once);
    const full = fill(PLAZA_CAPACITY);
    expect(isFull(full)).toBe(true);
    expect(placePiece(full, "one-more")).toBe(full);
  });

  it("keeps a moved solid on the floor", () => {
    const moved = movePiece(placePiece(EMPTY_PLAZA, "a"), "a", 3, -2);
    expect(moved.pieces).toEqual([{ artworkId: "a", u: 1, v: 0 }]);
  });

  it("removes a solid and drops solids of deleted works", () => {
    const plaza = fill(3);
    expect(removePiece(plaza, "work-1").pieces.map((p) => p.artworkId)).toEqual(
      ["work-0", "work-2"],
    );
    expect(
      keepExisting(plaza, ["work-2", "other"]).pieces.map((p) => p.artworkId),
    ).toEqual(["work-2"]);
  });

  it("steps through the backgrounds and keeps the choice when stored", () => {
    let plaza = fill(1);
    const seen = [plaza.background];
    for (let k = 0; k < PLAZA_BACKGROUNDS.length; k++) {
      plaza = nextBackground(plaza);
      seen.push(plaza.background);
    }
    expect(seen).toEqual([...PLAZA_BACKGROUNDS, "rainbow"]);
    const meadow = nextBackground(fill(1));
    expect(parsePlaza(serializePlaza(meadow)).background).toBe("meadow");
    expect(
      parsePlaza('{"version":1,"pieces":[],"background":"moon"}').background,
    ).toBe("rainbow");
  });

  it("round-trips through its stored form", () => {
    const plaza = movePiece(fill(3), "work-1", -0.25, 0.5);
    expect(parsePlaza(serializePlaza(plaza))).toEqual(plaza);
  });

  it("reads damaged or foreign data as far as it can be trusted", () => {
    expect(parsePlaza(null)).toEqual(EMPTY_PLAZA);
    expect(parsePlaza("not json")).toEqual(EMPTY_PLAZA);
    expect(parsePlaza('{"version":999,"pieces":[]}')).toEqual(EMPTY_PLAZA);
    const mixed = JSON.stringify({
      version: 1,
      pieces: [
        { artworkId: "a", u: 5, v: 0.5 },
        { artworkId: "a", u: 0, v: 0 },
        { artworkId: 7, u: 0, v: 0 },
        { artworkId: "b", u: "left", v: 0 },
        null,
      ],
    });
    expect(parsePlaza(mixed)).toEqual({
      background: "rainbow",
      pieces: [{ artworkId: "a", u: 1, v: 0.5 }],
    });
  });
});

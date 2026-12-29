import { ballProfile, type LathePart, type Tile } from "./lathe";
import type { ModelId } from "./modelIds";

export type ModelDefinition = {
  id: ModelId;
  /** Hiragana name, read by screen readers and shown in the picker. */
  name: string;
  parts: readonly LathePart[];
};

type Triple = readonly [number, number, number];
type Profile = LathePart["profile"];

const BALL: Profile = ballProfile();

/** A cone standing on its round base, point up. */
const CONE: Profile = [
  [0, -1],
  [1, -1],
  [1, -1],
  [0, 1],
];

/** A can: flat ends, hard rims. */
const CAN: Profile = [
  [0, -1],
  [1, -1],
  [1, -1],
  [1, 1],
  [1, 1],
  [0, 1],
];

/** A drop of slime: a wide, flat bottom drawn up into a soft tip. */
const DROP: Profile = [
  [0, -1],
  [0.9, -1],
  [0.9, -1],
  [1, -0.7],
  [0.95, -0.3],
  [0.75, 0.1],
  [0.5, 0.45],
  [0.3, 0.7],
  [0.18, 0.88],
  [0, 1],
];

const NO_TURN: Triple = [0, 0, 0];
const UPSIDE_DOWN: Triple = [Math.PI, 0, 0];

/** Colours some parts start with, so a creature has a face before the child paints it. */
const PUPIL = "#3b2a4a";
const MOUTH = "#8a2f4a";
const TONGUE = "#ff8fb0";

/** Cuts the texture into a 4 by 4 grid and names a cell; `span` joins cells to the right. */
const cell = (column: number, row: number, span = 1): Tile => ({
  x: column / 4,
  y: row / 4,
  width: span / 4,
  height: 1 / 4,
});

const shaped =
  (profile: Profile) =>
  (
    id: string,
    scale: Triple,
    position: Triple,
    tile: Tile,
    options: { rotation?: Triple; base?: string } = {},
  ): LathePart => ({
    id,
    profile,
    scale,
    rotation: options.rotation ?? NO_TURN,
    position,
    tile,
    ...(options.base ? { base: options.base } : {}),
  });

const ball = shaped(BALL);
const cone = shaped(CONE);
const can = shaped(CAN);

/**
 * An eyeball and its pupil, looking forward (+z). The two are separate parts, so the child
 * can colour them apart.
 * @param look Moves the pupil sideways and up within the eye, as fractions of its size.
 */
const eye = (
  id: string,
  size: number,
  [x, y, z]: Triple,
  tiles: readonly [Tile, Tile],
  look: readonly [number, number] = [0, 0],
): LathePart[] => [
  ball(`eye-${id}`, [size, size, size * 0.6], [x, y, z], tiles[0]),
  ball(
    `pupil-${id}`,
    [size * 0.45, size * 0.45, size * 0.2],
    [x + look[0] * size, y + look[1] * size, z + size * 0.5],
    tiles[1],
    { base: PUPIL },
  ),
];

/*
 * The creatures are about 2 units tall, centred on the origin, facing +z.
 * A released creature's parts and tiles must not change (see modelIds.ts).
 */

const ONE_EYE: ModelDefinition = {
  id: "one-eye",
  name: "ひとつめ",
  parts: [
    ball("body", [0.75, 0.72, 0.65], [0, -0.1, 0], cell(0, 0, 2)),
    ball("eye", [0.34, 0.34, 0.2], [0, 0.2, 0.52], cell(2, 0, 2)),
    ball("pupil", [0.15, 0.15, 0.07], [0.05, 0.18, 0.7], cell(0, 1), {
      base: PUPIL,
    }),
    ball("mouth", [0.36, 0.11, 0.08], [0, -0.42, 0.52], cell(1, 1), {
      base: MOUTH,
    }),
    cone("fang-left", [0.07, 0.1, 0.05], [-0.15, -0.4, 0.6], cell(2, 1), {
      rotation: UPSIDE_DOWN,
    }),
    cone("fang-right", [0.07, 0.1, 0.05], [0.15, -0.4, 0.6], cell(3, 1), {
      rotation: UPSIDE_DOWN,
    }),
    cone("horn-left", [0.12, 0.22, 0.12], [-0.42, 0.6, 0], cell(0, 2), {
      rotation: [0, 0, 0.5],
    }),
    cone("horn-right", [0.12, 0.22, 0.12], [0.42, 0.6, 0], cell(1, 2), {
      rotation: [0, 0, -0.5],
    }),
    ball("foot-left", [0.22, 0.12, 0.28], [-0.32, -0.84, 0.12], cell(2, 2)),
    ball("foot-right", [0.22, 0.12, 0.28], [0.32, -0.84, 0.12], cell(3, 2)),
  ],
};

const THREE_EYES: ModelDefinition = {
  id: "three-eyes",
  name: "みつめ",
  parts: [
    ball("body", [0.55, 0.85, 0.5], [0, -0.15, 0], cell(0, 0, 2)),
    ...eye("left", 0.16, [-0.3, 0.2, 0.36], [cell(2, 0), cell(1, 1)], [0.2, 0]),
    ...eye(
      "middle",
      0.24,
      [0, 0.36, 0.4],
      [cell(3, 0), cell(2, 1)],
      [0, -0.15],
    ),
    ...eye(
      "right",
      0.12,
      [0.3, 0.16, 0.38],
      [cell(0, 1), cell(3, 1)],
      [-0.2, 0.1],
    ),
    ball("mouth", [0.1, 0.13, 0.06], [0, -0.2, 0.47], cell(0, 2), {
      base: MOUTH,
    }),
    ball("arm-left", [0.1, 0.34, 0.1], [-0.68, -0.2, 0], cell(1, 2), {
      rotation: [0, 0, -0.9],
    }),
    ball("arm-right", [0.1, 0.34, 0.1], [0.68, -0.2, 0], cell(2, 2), {
      rotation: [0, 0, 0.9],
    }),
    can("antenna", [0.03, 0.18, 0.03], [0, 0.82, 0], cell(3, 2)),
    ball("antenna-tip", [0.1, 0.1, 0.1], [0, 1.06, 0], cell(0, 3)),
  ],
};

const BIG_MOUTH: ModelDefinition = {
  id: "big-mouth",
  name: "おおぐち",
  parts: [
    ball("body", [0.9, 0.6, 0.6], [0, -0.15, 0], cell(0, 0, 2)),
    ball("mouth", [0.62, 0.3, 0.1], [0, -0.22, 0.5], cell(2, 0, 2), {
      base: MOUTH,
    }),
    cone("tooth-left", [0.09, 0.12, 0.05], [-0.3, -0.06, 0.58], cell(0, 1), {
      rotation: UPSIDE_DOWN,
    }),
    cone("tooth-middle", [0.09, 0.12, 0.05], [0, -0.02, 0.6], cell(1, 1), {
      rotation: UPSIDE_DOWN,
    }),
    cone("tooth-right", [0.09, 0.12, 0.05], [0.3, -0.06, 0.58], cell(2, 1), {
      rotation: UPSIDE_DOWN,
    }),
    ball("tongue", [0.2, 0.26, 0.06], [0.1, -0.5, 0.6], cell(3, 1), {
      base: TONGUE,
    }),
    ...eye(
      "left",
      0.13,
      [-0.3, 0.46, 0.3],
      [cell(0, 2), cell(2, 2)],
      [0.2, 0.1],
    ),
    ...eye(
      "right",
      0.19,
      [0.32, 0.52, 0.28],
      [cell(1, 2), cell(3, 2)],
      [-0.15, -0.1],
    ),
    ball("foot-left", [0.2, 0.1, 0.24], [-0.4, -0.78, 0.1], cell(0, 3)),
    ball("foot-right", [0.2, 0.1, 0.24], [0.4, -0.78, 0.1], cell(1, 3)),
  ],
};

/** A leg that hangs from under the head and leans outward, at an angle around the body. */
const leg = (index: number, around: number, tile: Tile): LathePart =>
  ball(
    `leg-${index}`,
    [0.13, 0.44, 0.13],
    [Math.sin(around) * 0.4, -0.52, Math.cos(around) * 0.4],
    tile,
    { rotation: [-0.5, around, 0] },
  );

const FIFTH = (Math.PI * 2) / 5;

const TENTACLES: ModelDefinition = {
  id: "tentacles",
  name: "たこあし",
  parts: [
    ball("head", [0.62, 0.6, 0.58], [0, 0.3, 0], cell(0, 0, 2)),
    leg(1, FIFTH / 2, cell(2, 0)),
    leg(2, FIFTH * 1.5, cell(3, 0)),
    leg(3, FIFTH * 2.5, cell(0, 1)),
    leg(4, FIFTH * 3.5, cell(1, 1)),
    leg(5, FIFTH * 4.5, cell(2, 1)),
    ...eye(
      "left",
      0.21,
      [-0.22, 0.44, 0.46],
      [cell(3, 1), cell(1, 2)],
      [0.15, -0.1],
    ),
    ...eye(
      "right",
      0.12,
      [0.26, 0.38, 0.48],
      [cell(0, 2), cell(2, 2)],
      [-0.1, 0.15],
    ),
    can("mouth", [0.1, 0.1, 0.1], [0.02, 0.08, 0.58], cell(3, 2), {
      rotation: [Math.PI / 2, 0, 0],
      base: TONGUE,
    }),
  ],
};

const HORNS: ModelDefinition = {
  id: "horns",
  name: "つのつの",
  parts: [
    ball("body", [0.7, 0.7, 0.6], [0, -0.2, 0], cell(0, 0, 2)),
    cone("horn-middle", [0.14, 0.32, 0.14], [0, 0.7, 0], cell(2, 0)),
    cone("horn-left", [0.1, 0.24, 0.1], [-0.44, 0.44, 0], cell(3, 0), {
      rotation: [0, 0, 0.7],
    }),
    cone("horn-right", [0.1, 0.24, 0.1], [0.44, 0.44, 0], cell(0, 1), {
      rotation: [0, 0, -0.7],
    }),
    // Both pupils look at the nose.
    ...eye(
      "left",
      0.2,
      [-0.25, 0.06, 0.48],
      [cell(1, 1), cell(3, 1)],
      [0.3, 0],
    ),
    ...eye(
      "right",
      0.2,
      [0.25, 0.06, 0.48],
      [cell(2, 1), cell(0, 2)],
      [-0.3, 0],
    ),
    ball("mouth", [0.3, 0.08, 0.06], [0, -0.42, 0.5], cell(1, 2), {
      base: MOUTH,
    }),
    can("tooth-left", [0.07, 0.1, 0.03], [-0.08, -0.53, 0.53], cell(2, 2)),
    can("tooth-right", [0.07, 0.1, 0.03], [0.08, -0.53, 0.53], cell(3, 2)),
    cone("tail", [0.1, 0.3, 0.1], [0, -0.4, -0.72], cell(0, 3), {
      rotation: [-1.2, 0, 0],
    }),
    ball("foot-left", [0.2, 0.1, 0.26], [-0.3, -0.9, 0.1], cell(1, 3)),
    ball("foot-right", [0.2, 0.1, 0.26], [0.3, -0.9, 0.1], cell(2, 3)),
  ],
};

const SLIME: ModelDefinition = {
  id: "slime",
  name: "ぐにゃ",
  parts: [
    {
      id: "body",
      profile: DROP,
      scale: [0.75, 0.85, 0.7],
      rotation: NO_TURN,
      position: [0, -0.1, 0],
      tile: cell(0, 0, 2),
    },
    ball("eye-left", [0.2, 0.14, 0.1], [-0.26, 0.02, 0.42], cell(2, 0), {
      rotation: [0, 0, -0.4],
    }),
    ball("eye-right", [0.13, 0.18, 0.1], [0.24, 0.1, 0.42], cell(3, 0), {
      rotation: [0, 0, 0.3],
    }),
    ball("pupil-left", [0.08, 0.07, 0.04], [-0.24, -0.02, 0.51], cell(0, 1), {
      base: PUPIL,
    }),
    ball("pupil-right", [0.06, 0.07, 0.04], [0.24, 0.05, 0.51], cell(1, 1), {
      base: PUPIL,
    }),
    ball("mouth", [0.26, 0.1, 0.06], [0, -0.36, 0.6], cell(2, 1), {
      base: MOUTH,
    }),
    ball("tongue", [0.1, 0.2, 0.05], [0.06, -0.54, 0.64], cell(3, 1), {
      base: TONGUE,
    }),
    ball("arm-left", [0.1, 0.24, 0.1], [-0.78, -0.4, 0], cell(0, 2), {
      rotation: [0, 0, -1],
    }),
    ball("arm-right", [0.1, 0.24, 0.1], [0.78, -0.4, 0], cell(1, 2), {
      rotation: [0, 0, 1],
    }),
    can("puddle", [1, 0.03, 0.9], [0, -0.96, 0], cell(2, 2, 2)),
  ],
};

const STALK_EYES: ModelDefinition = {
  id: "stalk-eyes",
  name: "めだま",
  parts: [
    ball("body", [0.8, 0.45, 0.6], [0, -0.45, 0], cell(0, 0, 2)),
    can("stalk-left", [0.06, 0.35, 0.06], [-0.32, 0.18, 0.1], cell(2, 0), {
      rotation: [0, 0, 0.25],
    }),
    can("stalk-right", [0.06, 0.35, 0.06], [0.32, 0.2, 0.1], cell(3, 0), {
      rotation: [0, 0, -0.25],
    }),
    ball("eye-left", [0.24, 0.24, 0.2], [-0.42, 0.66, 0.1], cell(0, 1, 2)),
    ball("eye-right", [0.3, 0.3, 0.25], [0.44, 0.74, 0.1], cell(2, 1, 2)),
    ball("pupil-left", [0.1, 0.1, 0.05], [-0.38, 0.64, 0.29], cell(0, 2), {
      base: PUPIL,
    }),
    ball("pupil-right", [0.13, 0.13, 0.06], [0.4, 0.7, 0.34], cell(1, 2), {
      base: PUPIL,
    }),
    ball("mouth", [0.45, 0.08, 0.06], [0, -0.52, 0.55], cell(2, 2), {
      base: MOUTH,
    }),
    can("tooth", [0.08, 0.08, 0.03], [0.16, -0.44, 0.58], cell(3, 2)),
    ball("bump-left", [0.16, 0.12, 0.16], [-0.3, -0.06, -0.15], cell(0, 3)),
    ball("bump-right", [0.18, 0.13, 0.18], [0.22, -0.03, -0.22], cell(1, 3)),
    cone("tail", [0.14, 0.3, 0.14], [0, -0.5, -0.75], cell(2, 3), {
      rotation: [-1.4, 0, 0],
    }),
  ],
};

const CRAWLER: ModelDefinition = {
  id: "crawler",
  name: "もこもこ",
  parts: [
    ball("head", [0.42, 0.42, 0.4], [0.62, 0.05, 0], cell(0, 0, 2)),
    ball("middle-1", [0.34, 0.34, 0.34], [0.05, -0.12, 0], cell(2, 0)),
    ball("middle-2", [0.3, 0.3, 0.3], [-0.42, -0.16, 0], cell(3, 0)),
    ball("end", [0.24, 0.24, 0.24], [-0.82, -0.2, 0], cell(0, 1)),
    ball("foot-1", [0.09, 0.11, 0.12], [0.05, -0.5, 0.2], cell(1, 1)),
    ball("foot-2", [0.09, 0.11, 0.12], [-0.42, -0.5, 0.18], cell(2, 1)),
    ball("foot-3", [0.09, 0.11, 0.12], [0.05, -0.5, -0.2], cell(3, 1)),
    ball("foot-4", [0.09, 0.11, 0.12], [-0.42, -0.5, -0.18], cell(0, 2)),
    ...eye("left", 0.12, [0.46, 0.2, 0.32], [cell(1, 2), cell(3, 2)], [0.2, 0]),
    ...eye(
      "right",
      0.17,
      [0.8, 0.22, 0.28],
      [cell(2, 2), cell(0, 3)],
      [-0.1, -0.15],
    ),
    ball("nose", [0.12, 0.1, 0.1], [0.64, -0.02, 0.4], cell(1, 3), {
      base: TONGUE,
    }),
    ball("mouth", [0.2, 0.06, 0.05], [0.64, -0.2, 0.34], cell(2, 3), {
      base: MOUTH,
    }),
    cone("horn", [0.07, 0.2, 0.07], [0.62, 0.6, 0], cell(3, 3)),
  ],
};

/** In the order the picker shows them. */
const MODELS: readonly ModelDefinition[] = [
  ONE_EYE,
  THREE_EYES,
  BIG_MOUTH,
  TENTACLES,
  HORNS,
  SLIME,
  STALK_EYES,
  CRAWLER,
];

export function findModel(id: ModelId): ModelDefinition | null {
  return MODELS.find((model) => model.id === id) ?? null;
}

export function availableModels(): readonly ModelDefinition[] {
  return MODELS;
}

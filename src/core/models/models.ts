import { ballProfile, type LathePart, type Tile } from "./lathe";
import type { ModelId } from "./modelIds";

export type ModelDefinition = {
  id: ModelId;
  /** Hiragana name, read by screen readers. */
  name: string;
  parts: readonly LathePart[];
};

const BALL = ballProfile();
const NO_TURN = [0, 0, 0] as const;

/** Cuts the texture into a grid and names a cell; `span` joins cells to the right. */
const cell = (column: number, row: number, span = 1): Tile => ({
  x: column / 4,
  y: row / 4,
  width: span / 4,
  height: 1 / 4,
});

/**
 * The models are about 2 units tall, centred on the origin, facing +z.
 * A released model's parts and tiles must not change (see modelIds.ts).
 */
const RABBIT: ModelDefinition = {
  id: "rabbit",
  name: "うさぎ",
  parts: [
    {
      id: "body",
      profile: BALL,
      scale: [0.62, 0.6, 0.55],
      rotation: NO_TURN,
      position: [0, -0.42, 0],
      tile: cell(0, 0, 2),
    },
    {
      id: "head",
      profile: BALL,
      scale: [0.5, 0.46, 0.46],
      rotation: NO_TURN,
      position: [0, 0.36, 0.06],
      tile: cell(2, 0, 2),
    },
    {
      id: "ear-left",
      profile: BALL,
      scale: [0.13, 0.42, 0.09],
      rotation: [0, 0, 0.16],
      position: [-0.22, 1.02, 0],
      tile: cell(0, 1, 2),
    },
    {
      id: "ear-right",
      profile: BALL,
      scale: [0.13, 0.42, 0.09],
      rotation: [0, 0, -0.16],
      position: [0.22, 1.02, 0],
      tile: cell(2, 1, 2),
    },
    {
      id: "foot-left",
      profile: BALL,
      scale: [0.2, 0.13, 0.3],
      rotation: NO_TURN,
      position: [-0.3, -0.93, 0.22],
      tile: cell(0, 2),
    },
    {
      id: "foot-right",
      profile: BALL,
      scale: [0.2, 0.13, 0.3],
      rotation: NO_TURN,
      position: [0.3, -0.93, 0.22],
      tile: cell(1, 2),
    },
    {
      id: "tail",
      profile: BALL,
      scale: [0.19, 0.19, 0.19],
      rotation: NO_TURN,
      position: [0, -0.55, -0.56],
      tile: cell(2, 2),
    },
    {
      id: "nose",
      profile: BALL,
      scale: [0.09, 0.07, 0.07],
      rotation: NO_TURN,
      position: [0, 0.32, 0.5],
      tile: cell(3, 2),
    },
  ],
};

/** A cone standing on its round base, point up. */
const CONE = [
  [0, -1],
  [1, -1],
  [1, -1],
  [0, 1],
] as const;

/** A can: flat ends, hard rims. */
const CAN = [
  [0, -1],
  [1, -1],
  [1, -1],
  [1, 1],
  [1, 1],
  [0, 1],
] as const;

const FISH: ModelDefinition = {
  id: "fish",
  name: "さかな",
  parts: [
    {
      id: "body",
      profile: BALL,
      scale: [0.85, 0.55, 0.38],
      rotation: NO_TURN,
      position: [0.12, 0, 0],
      tile: cell(0, 0, 2),
    },
    {
      id: "tail",
      profile: CONE,
      scale: [0.45, 0.4, 0.12],
      rotation: [0, 0, -Math.PI / 2],
      position: [-0.95, 0, 0],
      tile: cell(2, 0),
    },
    {
      id: "fin-top",
      profile: CONE,
      scale: [0.3, 0.26, 0.08],
      rotation: [0, 0, 0.35],
      position: [0.02, 0.62, 0],
      tile: cell(3, 0),
    },
    {
      id: "fin-left",
      profile: BALL,
      scale: [0.24, 0.13, 0.06],
      rotation: [0, 0.5, -0.4],
      position: [0.12, -0.2, 0.38],
      tile: cell(0, 1),
    },
    {
      id: "fin-right",
      profile: BALL,
      scale: [0.24, 0.13, 0.06],
      rotation: [0, -0.5, -0.4],
      position: [0.12, -0.2, -0.38],
      tile: cell(1, 1),
    },
    {
      id: "eye-left",
      profile: BALL,
      scale: [0.1, 0.1, 0.05],
      rotation: NO_TURN,
      position: [0.62, 0.12, 0.27],
      tile: cell(2, 1),
    },
    {
      id: "eye-right",
      profile: BALL,
      scale: [0.1, 0.1, 0.05],
      rotation: NO_TURN,
      position: [0.62, 0.12, -0.27],
      tile: cell(3, 1),
    },
  ],
};

const wheel = (id: string, x: number, z: number, tile: Tile): LathePart => ({
  id,
  profile: CAN,
  scale: [0.25, 0.1, 0.25],
  rotation: [Math.PI / 2, 0, 0],
  position: [x, -0.55, z],
  tile,
});

const CAR: ModelDefinition = {
  id: "car",
  name: "くるま",
  parts: [
    {
      id: "body",
      profile: BALL,
      scale: [1, 0.36, 0.52],
      rotation: NO_TURN,
      position: [0, -0.25, 0],
      tile: cell(0, 0, 2),
    },
    {
      id: "cabin",
      profile: BALL,
      scale: [0.55, 0.38, 0.44],
      rotation: NO_TURN,
      position: [-0.08, 0.14, 0],
      tile: cell(2, 0, 2),
    },
    wheel("wheel-front-left", 0.55, 0.5, cell(0, 1)),
    wheel("wheel-back-left", -0.55, 0.5, cell(1, 1)),
    wheel("wheel-front-right", 0.55, -0.5, cell(2, 1)),
    wheel("wheel-back-right", -0.55, -0.5, cell(3, 1)),
    {
      id: "light-left",
      profile: BALL,
      scale: [0.08, 0.09, 0.09],
      rotation: NO_TURN,
      position: [0.94, -0.2, 0.25],
      tile: cell(0, 2),
    },
    {
      id: "light-right",
      profile: BALL,
      scale: [0.08, 0.09, 0.09],
      rotation: NO_TURN,
      position: [0.94, -0.2, -0.25],
      tile: cell(1, 2),
    },
  ],
};

const rocketFin = (id: string, angle: number, tile: Tile): LathePart => ({
  id,
  profile: CONE,
  scale: [0.24, 0.36, 0.07],
  rotation: [0, -angle, 0],
  position: [Math.cos(angle) * 0.44, -0.62, Math.sin(angle) * 0.44],
  tile,
});

const ROCKET: ModelDefinition = {
  id: "rocket",
  name: "ろけっと",
  parts: [
    {
      id: "body",
      profile: BALL,
      scale: [0.42, 0.78, 0.42],
      rotation: NO_TURN,
      position: [0, 0, 0],
      tile: cell(0, 0, 2),
    },
    {
      id: "nose",
      profile: CONE,
      scale: [0.3, 0.3, 0.3],
      rotation: NO_TURN,
      position: [0, 0.82, 0],
      tile: cell(2, 0),
    },
    {
      id: "window",
      profile: BALL,
      scale: [0.16, 0.16, 0.08],
      rotation: NO_TURN,
      position: [0, 0.2, 0.39],
      tile: cell(3, 0),
    },
    rocketFin("fin-front", Math.PI / 2, cell(0, 1)),
    rocketFin("fin-left", Math.PI / 2 + (Math.PI * 2) / 3, cell(1, 1)),
    rocketFin("fin-right", Math.PI / 2 - (Math.PI * 2) / 3, cell(2, 1)),
    {
      id: "flame",
      profile: CONE,
      scale: [0.24, 0.3, 0.24],
      rotation: [Math.PI, 0, 0],
      position: [0, -0.98, 0],
      tile: cell(3, 1),
    },
  ],
};

const berry = (id: string, angle: number, tile: Tile): LathePart => ({
  id,
  profile: BALL,
  scale: [0.15, 0.17, 0.15],
  rotation: NO_TURN,
  position: [Math.cos(angle) * 0.5, 0.42, Math.sin(angle) * 0.5],
  tile,
});

const CAKE: ModelDefinition = {
  id: "cake",
  name: "けーき",
  parts: [
    {
      id: "sponge",
      profile: CAN,
      scale: [0.8, 0.36, 0.8],
      rotation: NO_TURN,
      position: [0, -0.22, 0],
      tile: cell(0, 0, 2),
    },
    {
      id: "cream",
      profile: CAN,
      scale: [0.85, 0.09, 0.85],
      rotation: NO_TURN,
      position: [0, 0.2, 0],
      tile: cell(2, 0, 2),
    },
    berry("berry-front", Math.PI / 2, cell(0, 1)),
    berry("berry-left", Math.PI / 2 + (Math.PI * 2) / 3, cell(1, 1)),
    berry("berry-right", Math.PI / 2 - (Math.PI * 2) / 3, cell(2, 1)),
    {
      id: "candle",
      profile: CAN,
      scale: [0.05, 0.25, 0.05],
      rotation: NO_TURN,
      position: [0, 0.52, 0],
      tile: cell(3, 1),
    },
    {
      id: "plate",
      profile: CAN,
      scale: [1, 0.04, 1],
      rotation: NO_TURN,
      position: [0, -0.62, 0],
      tile: cell(0, 2, 2),
    },
    {
      id: "flame",
      profile: BALL,
      scale: [0.07, 0.11, 0.07],
      rotation: NO_TURN,
      position: [0, 0.86, 0],
      tile: cell(2, 2),
    },
  ],
};

const ICECREAM: ModelDefinition = {
  id: "icecream",
  name: "あいすくりーむ",
  parts: [
    {
      id: "cone",
      profile: CONE,
      scale: [0.42, 0.6, 0.42],
      rotation: [Math.PI, 0, 0],
      position: [0, -0.6, 0],
      tile: cell(0, 0, 2),
    },
    {
      id: "scoop-bottom",
      profile: BALL,
      scale: [0.5, 0.44, 0.5],
      rotation: NO_TURN,
      position: [0, 0.16, 0],
      tile: cell(2, 0, 2),
    },
    {
      id: "scoop-top",
      profile: BALL,
      scale: [0.4, 0.36, 0.4],
      rotation: NO_TURN,
      position: [0, 0.68, 0],
      tile: cell(0, 1, 2),
    },
    {
      id: "cherry",
      profile: BALL,
      scale: [0.12, 0.12, 0.12],
      rotation: NO_TURN,
      position: [0, 1.08, 0],
      tile: cell(2, 1),
    },
    {
      id: "wafer",
      profile: CAN,
      scale: [0.05, 0.3, 0.05],
      rotation: [0, 0, -0.5],
      position: [0.36, 0.84, 0],
      tile: cell(3, 1),
    },
  ],
};

const starPoint = (index: number, tile: Tile): LathePart => {
  const angle = Math.PI / 2 + (index * Math.PI * 2) / 5;
  return {
    id: `point-${index + 1}`,
    profile: CONE,
    scale: [0.3, 0.38, 0.2],
    rotation: [0, 0, angle - Math.PI / 2],
    position: [Math.cos(angle) * 0.62, Math.sin(angle) * 0.62, 0],
    tile,
  };
};

const STAR: ModelDefinition = {
  id: "star",
  name: "ほし",
  parts: [
    {
      id: "middle",
      profile: BALL,
      scale: [0.5, 0.5, 0.3],
      rotation: NO_TURN,
      position: [0, 0, 0],
      tile: cell(0, 0, 2),
    },
    starPoint(0, cell(2, 0)),
    starPoint(1, cell(3, 0)),
    starPoint(2, cell(0, 1)),
    starPoint(3, cell(1, 1)),
    starPoint(4, cell(2, 1)),
  ],
};

/** Two long eggs leaning together make the heart; a small ball sits where they part. */
const HEART: ModelDefinition = {
  id: "heart",
  name: "はーと",
  parts: [
    {
      id: "left",
      profile: BALL,
      scale: [0.44, 0.74, 0.36],
      rotation: [0, 0, 0.62],
      position: [-0.27, 0.06, 0],
      tile: cell(0, 0, 2),
    },
    {
      id: "right",
      profile: BALL,
      scale: [0.44, 0.74, 0.36],
      rotation: [0, 0, -0.62],
      position: [0.27, 0.06, 0],
      tile: cell(2, 0, 2),
    },
    {
      id: "gem",
      profile: BALL,
      scale: [0.14, 0.14, 0.1],
      rotation: NO_TURN,
      position: [0, 0.12, 0.36],
      tile: cell(0, 1),
    },
  ],
};

/** In the order the picker shows them. */
const MODELS: readonly ModelDefinition[] = [
  RABBIT,
  FISH,
  CAR,
  ROCKET,
  CAKE,
  ICECREAM,
  STAR,
  HEART,
];

export function findModel(id: ModelId): ModelDefinition | null {
  return MODELS.find((model) => model.id === id) ?? null;
}

export function availableModels(): readonly ModelDefinition[] {
  return MODELS;
}

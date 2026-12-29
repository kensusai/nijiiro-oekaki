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

/** Models made so far. The rest of MODEL_IDS follow (docs/plans/v2, V3-2). */
const MODELS: readonly ModelDefinition[] = [RABBIT];

export function findModel(id: ModelId): ModelDefinition | null {
  return MODELS.find((model) => model.id === id) ?? null;
}

export function availableModels(): readonly ModelDefinition[] {
  return MODELS;
}

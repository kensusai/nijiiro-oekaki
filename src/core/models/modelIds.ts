/**
 * The ready-made creatures of the colouring mode. A saved colouring names one of these.
 * Once a release has shipped an id, its parts and texture layout must not change, or saved
 * colours would land in the wrong places (docs/adr/0010). Reshape by adding a new id instead.
 */
export const MODEL_IDS = [
  "one-eye",
  "three-eyes",
  "big-mouth",
  "tentacles",
  "horns",
  "slime",
  "stalk-eyes",
  "crawler",
] as const;

export type ModelId = (typeof MODEL_IDS)[number];

export function isModelId(value: unknown): value is ModelId {
  return MODEL_IDS.some((id) => id === value);
}

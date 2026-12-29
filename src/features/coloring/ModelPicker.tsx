import { useMemo } from "react";
import type { ModelId } from "../../core/models/modelIds";
import { availableModels } from "../../core/models/models";
import { renderModelPreviews } from "../../engine/stage/modelPreview";
import { Group, IconButton, Screen, TopBar } from "../../ui/controls";
import styles from "./ModelPicker.module.css";

type ModelPickerProps = {
  onPick: (model: ModelId) => void;
  onBack: () => void;
};

/** The ready-made models to colour; the child picks one. */
export function ModelPicker({ onPick, onBack }: ModelPickerProps) {
  const models = availableModels();
  const previews = useMemo(() => renderModelPreviews(models), [models]);

  return (
    <Screen>
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
        <h1 className={styles.title}>どれに ぬる?</h1>
        {/* Balances the back button so the title sits in the middle. */}
        <span className={styles.balance} />
      </TopBar>
      <div className={styles.grid}>
        {models.map((model, index) => (
          <button
            key={model.id}
            type="button"
            className={styles.card}
            onClick={() => onPick(model.id)}
          >
            <img className={styles.preview} src={previews[index]} alt="" />
            <span>{model.name}</span>
          </button>
        ))}
      </div>
    </Screen>
  );
}

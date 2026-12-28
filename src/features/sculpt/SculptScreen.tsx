import { useEffect, useRef } from "react";
import { createStage } from "../../engine/stage/stage";
import { Group, Hint, IconButton, Screen, TopBar } from "../../ui/controls";
import styles from "./SculptScreen.module.css";

type SculptScreenProps = {
  onBack: () => void;
  onOpenGallery: () => void;
};

/** Shows the solid in a full-bleed space. The drawing-to-solid step arrives in plan phase 2. */
export function SculptScreen({ onBack, onOpenGallery }: SculptScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createStage(canvas);
    return () => stage.dispose();
  }, []);

  return (
    <Screen variant="scene">
      <canvas ref={canvasRef} className={styles.stage} />
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
        <Group>
          <IconButton
            icon="gallery"
            label="さくひんばこ"
            onPress={onOpenGallery}
          />
        </Group>
      </TopBar>
      <div className={styles.spacer}>
        <Hint>ゆびで くるくる まわせるよ</Hint>
      </div>
    </Screen>
  );
}

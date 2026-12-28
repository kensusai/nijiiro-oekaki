import { useEffect, useRef, useState } from "react";
import { buildSolid, type SolidShape } from "../../core/solid/solid";
import { createStage, type Stage } from "../../engine/stage/stage";
import { Group, Hint, IconButton, Screen, TopBar } from "../../ui/controls";
import styles from "./SculptScreen.module.css";

const SHAPES = [
  { id: "balloon", name: "ふうせん", mark: styles.balloonMark },
  { id: "cookie", name: "くっきー", mark: styles.cookieMark },
] as const satisfies readonly {
  id: SolidShape;
  name: string;
  mark: string | undefined;
}[];

type SculptScreenProps = {
  /** The drawing to turn into a solid. */
  paper: HTMLCanvasElement;
  onBack: () => void;
  onOpenGallery: () => void;
};

/** Shows the drawing as a solid floating in a full-bleed space. */
export function SculptScreen({
  paper,
  onBack,
  onOpenGallery,
}: SculptScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [shape, setShape] = useState<SolidShape>("balloon");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createStage(canvas);
    stageRef.current = stage;
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    const pixels = paper
      .getContext("2d")
      ?.getImageData(0, 0, paper.width, paper.height, { colorSpace: "srgb" });
    if (!pixels) return;
    const mesh = buildSolid(pixels.data, paper.width, shape);
    if (mesh)
      stageRef.current?.setSolid(
        mesh,
        paper,
        shape === "cookie" ? "baked" : "glossy",
      );
  }, [paper, shape]);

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
      <div className={styles.shapePick}>
        {SHAPES.map((each) => (
          <button
            key={each.id}
            type="button"
            className={
              each.id === shape
                ? `${styles.shape} ${styles.shapeActive}`
                : styles.shape
            }
            aria-pressed={each.id === shape}
            onClick={() => setShape(each.id)}
          >
            <span className={each.mark} />
            <span>{each.name}</span>
          </button>
        ))}
      </div>
    </Screen>
  );
}

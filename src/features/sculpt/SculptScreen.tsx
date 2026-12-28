import { useEffect, useRef, useState } from "react";
import { buildSolid, type SolidShape } from "../../core/solid/solid";
import { createStage, type Stage } from "../../engine/stage/stage";
import type { SoundName } from "../../platform/sound";
import {
  BigButton,
  Group,
  Hint,
  IconButton,
  Screen,
  TopBar,
} from "../../ui/controls";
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
  /** The shape shown first. */
  initialShape: SolidShape;
  onShapeChange: (shape: SolidShape) => void;
  onBack: () => void;
  onOpenGallery: () => void;
  onOpenPlay: () => void;
  playSound: (sound: SoundName) => void;
  /** Saves the work to the gallery. Resolves to false when saving failed. */
  onSave: () => Promise<boolean>;
};

/** Shows the drawing as a solid floating in a full-bleed space. */
export function SculptScreen({
  paper,
  initialShape,
  onShapeChange,
  onBack,
  onOpenGallery,
  onOpenPlay,
  playSound,
  onSave,
}: SculptScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [shape, setShape] = useState<SolidShape>(initialShape);
  const playSoundRef = useRef(playSound);
  playSoundRef.current = playSound;
  const [saving, setSaving] = useState<"idle" | "busy" | "failed">("idle");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createStage(canvas, {
      onSolidTap: () => playSoundRef.current("boing"),
    });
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
    if (mesh) {
      stageRef.current?.setSolid(
        mesh,
        paper,
        shape === "cookie" ? "baked" : "glossy",
      );
    }
  }, [paper, shape]);

  const handleShape = (next: SolidShape) => {
    if (next !== shape) playSound("pop");
    setShape(next);
    onShapeChange(next);
  };

  const handleSave = async () => {
    setSaving("busy");
    const saved = await onSave();
    // On success the app leaves this screen, so only failure needs showing.
    if (!saved) setSaving("failed");
  };

  return (
    <Screen variant="scene">
      <canvas ref={canvasRef} className={styles.stage} />
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
        <Group>
          <IconButton icon="park" label="ひろば" onPress={onOpenPlay} />
          <IconButton
            icon="gallery"
            label="さくひんばこ"
            onPress={onOpenGallery}
          />
        </Group>
      </TopBar>
      <div className={styles.spacer}>
        <Hint>
          {saving === "failed"
            ? "いれられなかったよ もういちど おしてね"
            : "ゆびで くるくる まわせるよ"}
        </Hint>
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
            onClick={() => handleShape(each.id)}
          >
            <span className={each.mark} />
            <span>{each.name}</span>
          </button>
        ))}
      </div>
      <BigButton
        icon="gallery"
        label="さくひんばこに いれる"
        disabled={saving === "busy"}
        onPress={handleSave}
      />
    </Screen>
  );
}

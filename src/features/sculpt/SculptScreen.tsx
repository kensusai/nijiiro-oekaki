import { useEffect, useRef, useState } from "react";
import { buildSolid, type SolidShape } from "../../core/solid/solid";
import { createStage, type Stage } from "../../engine/stage/stage";
import { savePhoto, saveVideo } from "../../platform/photos";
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

/** Stands in for the page background, which a picture of the 3D canvas does not include. */
const PHOTO_BACKDROP = ["#ffd9ec", "#cfd8ff"] as const;

type SculptScreenProps = {
  /** The drawing to turn into a solid. */
  paper: HTMLCanvasElement;
  /** The shape shown first. */
  initialShape: SolidShape;
  onShapeChange: (shape: SolidShape) => void;
  onBack: () => void;
  onOpenGallery: () => void;
  onOpenPlay: () => void;
  /** Opens the camera screen, where the solid is laid over the camera picture. */
  onOpenCamera: () => void;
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
  onOpenCamera,
  playSound,
  onSave,
}: SculptScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [shape, setShape] = useState<SolidShape>(initialShape);
  const playSoundRef = useRef(playSound);
  playSoundRef.current = playSound;
  const [photo, setPhoto] = useState<"idle" | "busy" | "saved" | "failed">(
    "idle",
  );
  const [movie, setMovie] = useState<"idle" | "busy" | "saved" | "failed">(
    "idle",
  );
  // Moves every frame while recording, so it is driven directly instead of through state.
  const progressRef = useRef<HTMLSpanElement>(null);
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

  const handlePhoto = async () => {
    const picture = stageRef.current?.capture(PHOTO_BACKDROP);
    if (!picture) return;
    setPhoto("busy");
    const saved = await savePhoto(picture);
    if (saved) playSound("save");
    setPhoto(saved ? "saved" : "failed");
    // The message makes way for the usual hint after a moment.
    window.setTimeout(() => setPhoto("idle"), 2500);
  };

  const handleMovie = async () => {
    const stage = stageRef.current;
    if (!stage) return;
    setMovie("busy");
    const video = await stage.recordSway(PHOTO_BACKDROP, (progress) => {
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${progress})`;
      }
    });
    const saved = video ? await saveVideo(video) : false;
    if (saved) playSound("save");
    setMovie(saved ? "saved" : "failed");
    window.setTimeout(() => setMovie("idle"), 2500);
  };

  const busy = saving === "busy" || photo === "busy" || movie === "busy";
  const hint =
    saving === "failed"
      ? "いれられなかったよ もういちど おしてね"
      : movie === "busy"
        ? "どうがを とっているよ"
        : movie === "saved"
          ? "どうがを しゃしんに いれたよ"
          : movie === "failed"
            ? "どうがを いれられなかったよ"
            : photo === "saved"
              ? "しゃしんに いれたよ"
              : photo === "failed"
                ? "しゃしんに いれられなかったよ"
                : "ゆびで くるくる まわせるよ";

  return (
    <Screen variant="scene">
      <canvas ref={canvasRef} className={styles.stage} />
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
        <Group>
          <IconButton
            icon="photo"
            label="しゃしんを とる"
            disabled={busy}
            onPress={handlePhoto}
          />
          <IconButton
            icon="movie"
            label="どうがを とる"
            disabled={busy}
            onPress={handleMovie}
          />
          <IconButton
            icon="cameraMode"
            label="かめら"
            disabled={busy}
            onPress={onOpenCamera}
          />
          <IconButton icon="park" label="ひろば" onPress={onOpenPlay} />
          <IconButton
            icon="gallery"
            label="さくひんばこ"
            onPress={onOpenGallery}
          />
        </Group>
      </TopBar>
      <div className={styles.spacer}>
        {movie === "busy" ? (
          <span className={styles.progress}>
            <span ref={progressRef} />
          </span>
        ) : null}
        <Hint>{hint}</Hint>
      </div>
      <div className={styles.bottom}>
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
              disabled={busy}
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
          disabled={busy}
          onPress={handleSave}
        />
      </div>
    </Screen>
  );
}

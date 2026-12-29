import { useEffect, useRef, useState } from "react";
import { PEN_COLORS, PEN_SIZES, type PenSizeId } from "../../core/palette";
import type { SpaceStroke } from "../../core/space/strokes";
import {
  createSpaceStage,
  type SpaceStage,
  type SpaceState,
} from "../../engine/stage/spaceStage";
import type { WorkHandle } from "../../engine/stage/workObject";
import { savePhoto } from "../../platform/photos";
import type { SoundName } from "../../platform/sound";
import {
  BigButton,
  ConfirmDialog,
  Group,
  Hint,
  IconButton,
  Screen,
  Swatch,
  TopBar,
} from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import styles from "./SpaceScreen.module.css";

/** Line thicknesses in the space's units (the box is 2 across). */
const LINE_WIDTH: Record<PenSizeId, number> = {
  small: 0.05,
  medium: 0.09,
  large: 0.15,
};
const SIZE_DOT_PIXELS: Record<PenSizeId, number> = {
  small: 8,
  medium: 14,
  large: 20,
};

/** Stands in for the page background, which a picture of the 3D canvas does not include. */
const PHOTO_BACKDROP = ["#ffd9ec", "#cfd8ff"] as const;
const THUMBNAIL_SIZE = 320;

/** Set at build time (VITE_SHOW_FPS=1) to measure the frame rate on a device. */
const SHOW_FPS = import.meta.env.VITE_SHOW_FPS === "1";

type SpaceScreenProps = {
  /** Saved lines to continue from; empty for a new work. */
  initialStrokes: readonly SpaceStroke[];
  /** True while another screen is in front; the space then stops being drawn. */
  hidden: boolean;
  onReady: (handle: WorkHandle) => void;
  /** Called whenever the lines changed. */
  onChange: () => void;
  onBack: () => void;
  onOpenPlay: () => void;
  onOpenCamera: () => void;
  /** Saves the work to the gallery. Resolves to false when saving failed. */
  onSave: () => Promise<boolean>;
  playSound: (sound: SoundName) => void;
};

/** A box of space to draw lines in: one finger draws, two fingers or the button turn it. */
export function SpaceScreen({
  initialStrokes,
  hidden,
  onReady,
  onChange,
  onBack,
  onOpenPlay,
  onOpenCamera,
  onSave,
  playSound,
}: SpaceScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<SpaceStage | null>(null);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const io = useRef({ playSound, onReady, onChange });
  io.current = { playSound, onReady, onChange };
  const [colorId, setColorId] =
    useState<(typeof PEN_COLORS)[number]["id"]>("red");
  const [sizeId, setSizeId] = useState<PenSizeId>("medium");
  const [state, setState] = useState<SpaceState>({
    canUndo: false,
    canRedo: false,
    empty: true,
    full: false,
  });
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [photo, setPhoto] = useState<"idle" | "busy" | "saved" | "failed">(
    "idle",
  );
  const [saving, setSaving] = useState<"idle" | "busy" | "failed">("idle");
  // The screen shows the lines it was opened with; later changes live in the stage.
  const [opened] = useState(initialStrokes);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let loading = true;
    const stage = createSpaceStage(canvas, {
      onChange: (next) => {
        setState(next);
        // Showing the saved lines is not a change by the child.
        if (!loading) io.current.onChange();
      },
      onDraw: () => io.current.playSound("pen"),
      onFps: SHOW_FPS
        ? (fps) => {
            if (fpsRef.current) fpsRef.current.textContent = `${fps}`;
          }
        : undefined,
    });
    stageRef.current = stage;
    stage.setStrokes(opened);
    loading = false;
    io.current.onReady({
      content: () => {
        const strokes = stage.getStrokes();
        return strokes.length > 0
          ? { kind: "space", strokes: [...strokes] }
          : null;
      },
      thumbnail: () => stage.thumbnail(THUMBNAIL_SIZE),
      source: () => {
        const strokes = stage.getStrokes();
        return strokes.length > 0
          ? { kind: "space", strokes: [...strokes] }
          : null;
      },
    });
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, [opened]);

  // The stage owns the drawing state; these effects pass the current choices down to it.
  useEffect(() => {
    const hex = PEN_COLORS.find((color) => color.id === colorId)?.hex;
    if (hex) stageRef.current?.setColor(hex);
  }, [colorId]);
  useEffect(() => {
    stageRef.current?.setWidth(LINE_WIDTH[sizeId]);
  }, [sizeId]);
  useEffect(() => {
    stageRef.current?.setRunning(!hidden);
  }, [hidden]);

  const handlePhoto = async () => {
    const picture = stageRef.current?.capture(PHOTO_BACKDROP);
    if (!picture) return;
    setPhoto("busy");
    const saved = await savePhoto(picture);
    if (saved) playSound("save");
    setPhoto(saved ? "saved" : "failed");
    window.setTimeout(() => setPhoto("idle"), 2500);
  };

  const handleSave = async () => {
    setSaving("busy");
    const saved = await onSave();
    setSaving(saved ? "idle" : "failed");
  };

  const busy = saving === "busy" || photo === "busy";
  const hint =
    saving === "failed"
      ? "いれられなかったよ もういちど おしてね"
      : photo === "saved"
        ? "しゃしんに いれたよ"
        : photo === "failed"
          ? "しゃしんに いれられなかったよ"
          : state.full
            ? "いっぱいに なったよ"
            : state.empty
              ? "ゆびで かいてね まわすと おくにも かけるよ"
              : "まわして べつの むきから かいてみよう";

  return (
    <Screen variant="scene" layout="side">
      <canvas
        ref={canvasRef}
        className={styles.stage}
        aria-label="くうかんの おえかき"
      />
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
        <Group>
          {SHOW_FPS ? <span ref={fpsRef} className={styles.fps} /> : null}
          <IconButton
            icon="photo"
            label="しゃしんを とる"
            disabled={busy || state.empty}
            onPress={handlePhoto}
          />
          <IconButton
            icon="cameraMode"
            label="かめら"
            disabled={busy || state.empty}
            onPress={onOpenCamera}
          />
          <IconButton icon="park" label="ひろば" onPress={onOpenPlay} />
        </Group>
      </TopBar>
      <div className={styles.spacer}>
        <Hint>{hint}</Hint>
      </div>
      <div className={styles.toolLine}>
        <button
          type="button"
          className={styles.turn}
          onClick={() => {
            playSound("pop");
            stageRef.current?.turn();
          }}
        >
          <Icon name="flip" size={26} />
          <span>まわす</span>
        </button>
        <div className={styles.edit}>
          <IconButton
            icon="undo"
            label="もどす"
            disabled={!state.canUndo}
            onPress={() => {
              playSound("undo");
              stageRef.current?.undo();
            }}
          />
          <IconButton
            icon="redo"
            label="やりなおす"
            disabled={!state.canRedo}
            onPress={() => {
              playSound("redo");
              stageRef.current?.redo();
            }}
          />
          <IconButton
            icon="trash"
            label="ぜんぶ けす"
            disabled={state.empty}
            onPress={() => setConfirmingClear(true)}
          />
        </div>
        <div className={styles.sizePick}>
          {PEN_SIZES.map((size) => (
            <button
              key={size.id}
              type="button"
              className={styles.sizeButton}
              aria-label={size.name}
              aria-pressed={size.id === sizeId}
              onClick={() => setSizeId(size.id)}
            >
              <span
                className={
                  size.id === sizeId
                    ? `${styles.sizeDot} ${styles.sizeDotActive}`
                    : styles.sizeDot
                }
                style={{
                  width: SIZE_DOT_PIXELS[size.id],
                  height: SIZE_DOT_PIXELS[size.id],
                }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className={styles.palette}>
        {PEN_COLORS.map((color) => (
          <Swatch
            key={color.id}
            color={color.hex}
            label={color.name}
            active={color.id === colorId}
            onPress={() => setColorId(color.id)}
          />
        ))}
      </div>
      <BigButton
        icon="gallery"
        label="さくひんばこに いれる"
        disabled={busy || state.empty}
        onPress={handleSave}
      />
      {confirmingClear ? (
        <ConfirmDialog
          icon="trash"
          question="ぜんぶ けす?"
          confirmLabel="けす"
          cancelLabel="やめる"
          onConfirm={() => {
            playSound("clear");
            stageRef.current?.clear();
            setConfirmingClear(false);
          }}
          onCancel={() => setConfirmingClear(false)}
        />
      ) : null}
    </Screen>
  );
}

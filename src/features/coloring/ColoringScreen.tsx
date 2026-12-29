import { useEffect, useRef, useState } from "react";
import type { ModelDefinition } from "../../core/models/models";
import { PEN_COLORS, PEN_SIZES, type PenSizeId } from "../../core/palette";
import {
  type ColoringStage,
  type ColoringTool,
  createColoringStage,
} from "../../engine/stage/coloringStage";
import { savePhoto } from "../../platform/photos";
import type { SoundName } from "../../platform/sound";
import {
  BigButton,
  Group,
  Hint,
  IconButton,
  Screen,
  Swatch,
  ToolButton,
  ToolRow,
  TopBar,
} from "../../ui/controls";
import styles from "./ColoringScreen.module.css";

const TOOLS = [
  { id: "fill", name: "ぬる", icon: "bucket" },
  { id: "pen", name: "ぺん", icon: "pen" },
] as const satisfies readonly {
  id: ColoringTool;
  name: string;
  icon: "bucket" | "pen";
}[];

/** White puts a part back to how it started, so the screen needs no eraser. */
const COLORS = [
  ...PEN_COLORS,
  { id: "white", name: "しろ", hex: "#ffffff" },
] as const;

/** Pen tip widths in the model's units (the models are about 2 units tall). */
const TIP_WIDTH: Record<PenSizeId, number> = {
  small: 0.06,
  medium: 0.12,
  large: 0.22,
};
const SIZE_DOT_PIXELS: Record<PenSizeId, number> = {
  small: 8,
  medium: 14,
  large: 20,
};

/** Set at build time (VITE_SHOW_FPS=1) to measure the frame rate on a device. */
const SHOW_FPS = import.meta.env.VITE_SHOW_FPS === "1";

/** Stands in for the page background, which a picture of the 3D canvas does not include. */
const PHOTO_BACKDROP = ["#ffd9ec", "#cfd8ff"] as const;
const THUMBNAIL_SIZE = 320;

/** What the app needs from the colouring in progress, to save it or show it elsewhere. */
export type ColoringHandle = {
  /** The painted skin itself. Do not draw on it. */
  getPaint: () => HTMLCanvasElement;
  /** The painted skin as a PNG data URL. */
  toDataUrl: () => string;
  /** A small picture of the model as it looks now. */
  thumbnail: () => string;
};

type ColoringScreenProps = {
  model: ModelDefinition;
  /** A saved skin to continue from (an image data URL), or null to start white. */
  initialPaint: string | null;
  /** True while another screen is in front; the model then stops being drawn. */
  hidden: boolean;
  onReady: (handle: ColoringHandle) => void;
  /** Called whenever the paint changed. */
  onChange: () => void;
  onBack: () => void;
  onOpenPlay: () => void;
  onOpenCamera: () => void;
  /** Saves the work to the gallery. Resolves to false when saving failed. */
  onSave: () => Promise<boolean>;
  playSound: (sound: SoundName) => void;
};

/** A ready-made model the child colours: tap a part to fill it, or draw on it with the pen. */
export function ColoringScreen({
  model,
  initialPaint,
  hidden,
  onReady,
  onChange,
  onBack,
  onOpenPlay,
  onOpenCamera,
  onSave,
  playSound,
}: ColoringScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<ColoringStage | null>(null);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const io = useRef({ playSound, onReady, onChange });
  io.current = { playSound, onReady, onChange };
  const [photo, setPhoto] = useState<"idle" | "busy" | "saved" | "failed">(
    "idle",
  );
  const [saving, setSaving] = useState<"idle" | "busy" | "failed">("idle");
  const [tool, setTool] = useState<ColoringTool>("fill");
  const [colorId, setColorId] = useState<(typeof COLORS)[number]["id"]>("red");
  const [sizeId, setSizeId] = useState<PenSizeId>("medium");
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createColoringStage(canvas, {
      onChange: (state) => {
        setHistory(state);
        io.current.onChange();
      },
      onPaint: (painted) =>
        io.current.playSound(painted === "fill" ? "bucket" : "pen"),
      onFps: SHOW_FPS
        ? (fps) => {
            if (fpsRef.current) fpsRef.current.textContent = `${fps}`;
          }
        : undefined,
    });
    stageRef.current = stage;
    io.current.onReady({
      getPaint: stage.getPaint,
      toDataUrl: () => stage.getPaint().toDataURL("image/png"),
      thumbnail: () => stage.thumbnail(THUMBNAIL_SIZE),
    });
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    stageRef.current?.setModel(model, null);
    if (initialPaint === null) return;
    let current = true;
    const image = new Image();
    image.src = initialPaint;
    image.decode().then(
      () => {
        if (current) stageRef.current?.setModel(model, image);
      },
      () => {
        // A skin that cannot be read leaves the model white; nothing else is lost.
      },
    );
    return () => {
      current = false;
    };
  }, [model, initialPaint]);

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
          : tool === "fill"
            ? "おすと いろが つくよ"
            : "なぞると かけるよ そとを なぞると まわるよ";
  // The stage owns the painting state; these effects pass the current choices down to it.
  useEffect(() => {
    stageRef.current?.setTool(tool);
  }, [tool]);
  useEffect(() => {
    const hex = COLORS.find((color) => color.id === colorId)?.hex;
    if (hex) stageRef.current?.setColor(hex);
  }, [colorId]);
  useEffect(() => {
    stageRef.current?.setPenWidth(TIP_WIDTH[sizeId]);
  }, [sizeId]);

  return (
    <Screen variant="scene">
      <canvas
        ref={canvasRef}
        className={styles.stage}
        aria-label={`${model.name}の ぬりえ`}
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
            disabled={busy}
            onPress={handlePhoto}
          />
          <IconButton
            icon="cameraMode"
            label="かめら"
            disabled={busy}
            onPress={onOpenCamera}
          />
          <IconButton icon="park" label="ひろば" onPress={onOpenPlay} />
          <IconButton
            icon="undo"
            label="もどす"
            disabled={!history.canUndo}
            onPress={() => {
              playSound("undo");
              stageRef.current?.undo();
            }}
          />
          <IconButton
            icon="redo"
            label="やりなおす"
            disabled={!history.canRedo}
            onPress={() => {
              playSound("redo");
              stageRef.current?.redo();
            }}
          />
        </Group>
      </TopBar>
      <div className={styles.spacer}>
        <Hint>{hint}</Hint>
      </div>
      <div className={styles.toolLine}>
        <ToolRow>
          {TOOLS.map((each) => (
            <ToolButton
              key={each.id}
              icon={each.icon}
              label={each.name}
              active={each.id === tool}
              onPress={() => setTool(each.id)}
            />
          ))}
        </ToolRow>
        {/* Kept in place when the pen is not chosen, so the tools do not jump sideways. */}
        <div
          className={
            tool === "pen"
              ? styles.sizePick
              : `${styles.sizePick} ${styles.sizePickOff}`
          }
        >
          {PEN_SIZES.map((size) => (
            <button
              key={size.id}
              type="button"
              className={styles.sizeButton}
              aria-label={size.name}
              aria-pressed={size.id === sizeId}
              disabled={tool !== "pen"}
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
        {COLORS.map((color) => (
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
        disabled={busy}
        onPress={handleSave}
      />
    </Screen>
  );
}

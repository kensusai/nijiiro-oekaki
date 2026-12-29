import { useEffect, useRef, useState } from "react";
import type { ModelDefinition } from "../../core/models/models";
import { PEN_COLORS, PEN_SIZES, type PenSizeId } from "../../core/palette";
import {
  type ColoringStage,
  type ColoringTool,
  createColoringStage,
} from "../../engine/stage/coloringStage";
import type { SoundName } from "../../platform/sound";
import {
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

type ColoringScreenProps = {
  model: ModelDefinition;
  onBack: () => void;
  playSound: (sound: SoundName) => void;
};

/** A ready-made model the child colours: tap a part to fill it, or draw on it with the pen. */
export function ColoringScreen({
  model,
  onBack,
  playSound,
}: ColoringScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<ColoringStage | null>(null);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const playSoundRef = useRef(playSound);
  playSoundRef.current = playSound;
  const [tool, setTool] = useState<ColoringTool>("fill");
  const [colorId, setColorId] = useState<(typeof COLORS)[number]["id"]>("red");
  const [sizeId, setSizeId] = useState<PenSizeId>("medium");
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createColoringStage(canvas, {
      onChange: setHistory,
      onPaint: (painted) =>
        playSoundRef.current(painted === "fill" ? "bucket" : "pen"),
      onFps: SHOW_FPS
        ? (fps) => {
            if (fpsRef.current) fpsRef.current.textContent = `${fps}`;
          }
        : undefined,
    });
    stageRef.current = stage;
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    stageRef.current?.setModel(model, null);
  }, [model]);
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
        <Hint>
          {tool === "fill"
            ? "おすと いろが つくよ"
            : "なぞると かけるよ そとを なぞると まわるよ"}
        </Hint>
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
    </Screen>
  );
}

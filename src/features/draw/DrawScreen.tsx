import { useEffect, useRef, useState } from "react";
import {
  PEN_COLORS,
  PEN_SIZES,
  type PenColorId,
  type PenSizeId,
  penColorHex,
  penWidth,
} from "../../core/palette";
import type { StampId, ToolId } from "../../core/tools";
import {
  createDrawEngine,
  type DrawEngine,
} from "../../engine/draw/drawEngine";
import {
  BigButton,
  ConfirmDialog,
  Group,
  IconButton,
  Screen,
  Swatch,
  ToolButton,
  ToolRow,
  TopBar,
} from "../../ui/controls";
import type { IconName } from "../../ui/Icon";
import styles from "./DrawScreen.module.css";
import { StampPicker } from "./StampPicker";

const SIZE_DOT_PIXELS: Record<PenSizeId, number> = {
  small: 8,
  medium: 14,
  large: 20,
};

const TOOLS = [
  { id: "pen", name: "ぺん", icon: "pen" },
  { id: "rainbow", name: "にじ", icon: "rainbow" },
  { id: "sparkle", name: "きらきら", icon: "sparkle" },
  { id: "eraser", name: "けしごむ", icon: "eraser" },
  { id: "stamp", name: "すたんぷ", icon: "stamp" },
  { id: "bucket", name: "ばけつ", icon: "bucket" },
] as const satisfies readonly { id: ToolId; name: string; icon: IconName }[];

type DrawScreenProps = {
  onOpenGallery: () => void;
  /** Receives the paper bitmap when the child asks to turn the drawing into a solid. */
  onSculpt: (paper: HTMLCanvasElement) => void;
};

export function DrawScreen({ onOpenGallery, onSculpt }: DrawScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<DrawEngine | null>(null);
  const [tool, setTool] = useState<ToolId>("pen");
  const [colorId, setColorId] = useState<PenColorId>("orange");
  const [sizeId, setSizeId] = useState<PenSizeId>("medium");
  const [stamp, setStamp] = useState<StampId>("star");
  const [empty, setEmpty] = useState(true);
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const [confirmingClear, setConfirmingClear] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createDrawEngine(canvas, {
      onEmptyChange: setEmpty,
      onHistoryChange: setHistory,
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // The engine owns drawing state; these effects pass the current choices down to it.
  useEffect(() => {
    engineRef.current?.setTool(tool);
  }, [tool]);
  useEffect(() => {
    engineRef.current?.setColor(penColorHex(colorId));
  }, [colorId]);
  useEffect(() => {
    engineRef.current?.setWidth(penWidth(sizeId));
  }, [sizeId]);
  useEffect(() => {
    engineRef.current?.setStamp(stamp);
  }, [stamp]);

  const handleSculpt = () => {
    const engine = engineRef.current;
    if (engine) onSculpt(engine.getCanvas());
  };

  const handleClear = () => {
    engineRef.current?.clear();
    setConfirmingClear(false);
  };

  return (
    <Screen>
      <TopBar>
        <Group>
          <IconButton
            icon="gallery"
            label="さくひんばこ"
            onPress={onOpenGallery}
          />
        </Group>
        <Group>
          <IconButton
            icon="undo"
            label="もどす"
            disabled={!history.canUndo}
            onPress={() => engineRef.current?.undo()}
          />
          <IconButton
            icon="redo"
            label="やりなおす"
            disabled={!history.canRedo}
            onPress={() => engineRef.current?.redo()}
          />
          <IconButton
            icon="trash"
            label="ぜんぶ けす"
            disabled={empty}
            onPress={() => setConfirmingClear(true)}
          />
        </Group>
      </TopBar>

      <div className={styles.paperArea}>
        <div className={styles.paper}>
          <canvas
            ref={canvasRef}
            className={styles.canvas}
            aria-label="おえかきの かみ"
          />
        </div>
      </div>

      {/* The slot keeps its height when empty so the paper does not resize between tools. */}
      <div className={styles.stampSlot}>
        {tool === "stamp" ? (
          <StampPicker
            selected={stamp}
            color={penColorHex(colorId)}
            onSelect={setStamp}
          />
        ) : null}
      </div>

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

      <div className={styles.paletteRow}>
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

      <BigButton
        icon="cube"
        label="りったいに する"
        disabled={empty}
        onPress={handleSculpt}
      />

      {confirmingClear ? (
        <ConfirmDialog
          icon="trash"
          question="ぜんぶ けす?"
          confirmLabel="けす"
          cancelLabel="やめる"
          onConfirm={handleClear}
          onCancel={() => setConfirmingClear(false)}
        />
      ) : null}
    </Screen>
  );
}

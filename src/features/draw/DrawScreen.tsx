import { useEffect, useRef, useState } from "react";
import {
  PEN_COLORS,
  PEN_SIZES,
  type PenColorId,
  type PenSizeId,
  penColorHex,
  penWidth,
} from "../../core/palette";
import {
  createDrawEngine,
  type DrawEngine,
} from "../../engine/draw/drawEngine";
import {
  BigButton,
  Group,
  IconButton,
  Screen,
  Swatch,
  TopBar,
} from "../../ui/controls";
import styles from "./DrawScreen.module.css";

const SIZE_DOT_PIXELS: Record<PenSizeId, number> = {
  small: 8,
  medium: 14,
  large: 20,
};

type DrawScreenProps = {
  onOpenGallery: () => void;
  /** Receives the paper bitmap when the child asks to turn the drawing into a solid. */
  onSculpt: (paper: HTMLCanvasElement) => void;
};

export function DrawScreen({ onOpenGallery, onSculpt }: DrawScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<DrawEngine | null>(null);
  const [colorId, setColorId] = useState<PenColorId>("orange");
  const [sizeId, setSizeId] = useState<PenSizeId>("medium");
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = createDrawEngine(canvas, { onEmptyChange: setEmpty });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setColor(penColorHex(colorId));
  }, [colorId]);

  useEffect(() => {
    engineRef.current?.setWidth(penWidth(sizeId));
  }, [sizeId]);

  const handleSculpt = () => {
    const engine = engineRef.current;
    if (engine) onSculpt(engine.getCanvas());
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
    </Screen>
  );
}

import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import styles from "./ui.module.css";

type ScreenProps = {
  /** "scene" is the full-bleed 3D backdrop; "paper" is the regular glass backdrop. */
  variant?: "paper" | "scene";
  /** Set when the screen shows a dark backdrop, so the glass controls stay readable. */
  onDark?: boolean;
  /**
   * "side" puts the controls in a column beside the main area when the screen is wider than
   * tall. The feature places its main area in the first column.
   */
  layout?: "stack" | "side";
  children: ReactNode;
};

export function Screen({
  variant = "paper",
  onDark = false,
  layout = "stack",
  children,
}: ScreenProps) {
  const classNames = [styles.screen];
  if (variant === "scene") classNames.push(styles.screenScene);
  if (onDark) classNames.push(styles.screenOnDark);
  if (layout === "side") classNames.push(styles.screenSide);
  return <main className={classNames.join(" ")}>{children}</main>;
}

export function TopBar({ children }: { children: ReactNode }) {
  return <div className={styles.topBar}>{children}</div>;
}

export function Group({ children }: { children: ReactNode }) {
  return <div className={styles.group}>{children}</div>;
}

type IconButtonProps = {
  icon: IconName;
  /** Hiragana name read by screen readers; not shown. */
  label: string;
  disabled?: boolean;
  onPress: () => void;
};

export function IconButton({
  icon,
  label,
  disabled = false,
  onPress,
}: IconButtonProps) {
  return (
    <button
      type="button"
      className={styles.iconButton}
      aria-label={label}
      disabled={disabled}
      onClick={onPress}
    >
      <Icon name={icon} />
    </button>
  );
}

export function ToolRow({ children }: { children: ReactNode }) {
  return <div className={styles.toolRow}>{children}</div>;
}

type ToolButtonProps = {
  icon: IconName;
  label: string;
  active?: boolean;
  onPress: () => void;
};

export function ToolButton({
  icon,
  label,
  active = false,
  onPress,
}: ToolButtonProps) {
  const className = active
    ? `${styles.toolButton} ${styles.toolButtonActive}`
    : styles.toolButton;
  return (
    <button
      type="button"
      className={className}
      aria-pressed={active}
      onClick={onPress}
    >
      <Icon name={icon} size={28} />
      <span>{label}</span>
    </button>
  );
}

type BigButtonProps = {
  icon?: IconName;
  label: string;
  disabled?: boolean;
  onPress: () => void;
};

export function BigButton({
  icon,
  label,
  disabled = false,
  onPress,
}: BigButtonProps) {
  return (
    <button
      type="button"
      className={styles.bigButton}
      disabled={disabled}
      onClick={onPress}
    >
      {icon ? <Icon name={icon} size={30} /> : null}
      <span>{label}</span>
    </button>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className={styles.hint}>{children}</p>;
}

type SwatchProps = {
  color: string;
  label: string;
  active: boolean;
  onPress: () => void;
};

export function Swatch({ color, label, active, onPress }: SwatchProps) {
  const className = active
    ? `${styles.swatch} ${styles.swatchActive}`
    : styles.swatch;
  return (
    <button
      type="button"
      className={className}
      style={{ background: color }}
      aria-label={label}
      aria-pressed={active}
      onClick={onPress}
    />
  );
}

type PaletteProps<Id extends string> = {
  colors: readonly { id: Id; name: string; hex: string }[];
  selected: Id;
  onPick: (id: Id) => void;
};

/** A row of colours to pick from. `name` is the hiragana label for screen readers. */
export function Palette<Id extends string>({
  colors,
  selected,
  onPick,
}: PaletteProps<Id>) {
  return (
    <div className={styles.palette}>
      {colors.map((color) => (
        <Swatch
          key={color.id}
          color={color.hex}
          label={color.name}
          active={color.id === selected}
          onPress={() => onPick(color.id)}
        />
      ))}
    </div>
  );
}

/** Diameters of the dots that stand for the sizes, smallest first. */
const SIZE_DOTS = [8, 14, 20];

type SizePickerProps<Id extends string> = {
  /** Smallest first. `name` is the hiragana label for screen readers. */
  sizes: readonly { id: Id; name: string }[];
  selected: Id;
  onPick: (id: Id) => void;
  /** "column" stacks the sizes, for a spot beside a row of tools. */
  direction?: "row" | "column";
  /** Shown faintly and not pressable, for when the chosen tool has no size. */
  disabled?: boolean;
};

/** Dots of growing size to pick a pen width from. */
export function SizePicker<Id extends string>({
  sizes,
  selected,
  onPick,
  direction = "row",
  disabled = false,
}: SizePickerProps<Id>) {
  const classNames = [styles.sizePick];
  if (direction === "column") classNames.push(styles.sizePickColumn);
  if (disabled) classNames.push(styles.sizePickOff);
  return (
    <div className={classNames.join(" ")}>
      {sizes.map((size, index) => {
        const dot = SIZE_DOTS[Math.min(index, SIZE_DOTS.length - 1)];
        return (
          <button
            key={size.id}
            type="button"
            className={styles.sizeButton}
            aria-label={size.name}
            aria-pressed={size.id === selected}
            disabled={disabled}
            onClick={() => onPick(size.id)}
          >
            <span
              className={
                size.id === selected
                  ? `${styles.sizeDot} ${styles.sizeDotActive}`
                  : styles.sizeDot
              }
              style={{ width: dot, height: dot }}
            />
          </button>
        );
      })}
    </div>
  );
}

type ConfirmDialogProps = {
  /** Icon that says what is about to happen. */
  icon: IconName;
  /** Short hiragana question. */
  question: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** A yes/no question over the screen. Cancelling is the larger, calmer choice. */
export function ConfirmDialog({
  icon,
  question,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div className={styles.scrim}>
      <div
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-label={question}
      >
        <span className={styles.dialogIcon}>
          <Icon name={icon} size={44} />
        </span>
        <p className={styles.dialogQuestion}>{question}</p>
        <div className={styles.dialogActions}>
          <button
            type="button"
            className={styles.dialogCancel}
            onClick={onCancel}
          >
            <Icon name="back" size={28} />
            <span>{cancelLabel}</span>
          </button>
          <button
            type="button"
            className={styles.dialogConfirm}
            onClick={onConfirm}
          >
            <Icon name="check" size={28} />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

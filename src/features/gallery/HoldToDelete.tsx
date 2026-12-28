import { useEffect, useRef, useState } from "react";
import { Icon } from "../../ui/Icon";
import styles from "./GalleryScreen.module.css";

/** How long the button must be held before the work is deleted. */
const HOLD_MS = 1500;

type HoldToDeleteProps = {
  onDelete: () => void;
  /** Tells the card to show its "keep holding" look. */
  onHoldingChange: (holding: boolean) => void;
};

/**
 * A delete button that only acts when held down, so a stray tap from a child cannot delete a
 * work. Letting go early cancels.
 */
export function HoldToDelete({ onDelete, onHoldingChange }: HoldToDeleteProps) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
    onHoldingChange(false);
  };

  const start = () => {
    setHolding(true);
    onHoldingChange(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onHoldingChange(false);
      onDelete();
    }, HOLD_MS);
  };

  // If the card disappears mid-hold, the pending delete must not fire.
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  return (
    <button
      type="button"
      className={
        holding ? `${styles.delete} ${styles.deleteHolding}` : styles.delete
      }
      aria-label="ながおしで けす"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
    >
      <svg className={styles.deleteRing} viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="19" />
      </svg>
      <Icon name="trash" size={22} />
    </button>
  );
}

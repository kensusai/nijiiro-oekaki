import { STAMPS, type StampId, stampLayerColor } from "../../core/tools";
import styles from "./DrawScreen.module.css";

type StampPickerProps = {
  selected: StampId;
  /** The bodies of the stamps are previewed in the current pen colour. */
  color: string;
  onSelect: (stamp: StampId) => void;
};

export function StampPicker({ selected, color, onSelect }: StampPickerProps) {
  return (
    <div className={styles.stampRow}>
      {STAMPS.map((stamp) => (
        <button
          key={stamp.id}
          type="button"
          className={
            stamp.id === selected
              ? `${styles.stamp} ${styles.stampActive}`
              : styles.stamp
          }
          aria-label={stamp.name}
          aria-pressed={stamp.id === selected}
          onClick={() => onSelect(stamp.id)}
        >
          <svg width="30" height="30" viewBox="0 0 100 100" aria-hidden="true">
            {stamp.layers.map((layer) => (
              <path
                key={layer.fill + layer.path}
                d={layer.path}
                fill={stampLayerColor(layer, color)}
              />
            ))}
          </svg>
        </button>
      ))}
    </div>
  );
}

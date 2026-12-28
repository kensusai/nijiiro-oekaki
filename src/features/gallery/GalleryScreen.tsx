import { useState } from "react";
import type { ArtworkSummary } from "../../core/artworkStore";
import { Group, IconButton, Screen, TopBar } from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import styles from "./GalleryScreen.module.css";
import { HoldToDelete } from "./HoldToDelete";

/** The saved works as the gallery knows them: still loading, failed to load, or loaded. */
export type GalleryWorks =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; works: ArtworkSummary[] };

type GalleryScreenProps = {
  works: GalleryWorks;
  onBack: () => void;
  onNew: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onRetry: () => void;
  onOpenPlay: () => void;
};

export function GalleryScreen({
  works,
  onBack,
  onNew,
  onOpen,
  onDelete,
  onRetry,
  onOpenPlay,
}: GalleryScreenProps) {
  const [holdingId, setHoldingId] = useState<string | null>(null);

  return (
    <Screen>
      <TopBar>
        <Group>
          <IconButton icon="back" label="おえかきに もどる" onPress={onBack} />
        </Group>
        <h1 className={styles.title}>さくひんばこ</h1>
        <Group>
          <IconButton icon="park" label="ひろば" onPress={onOpenPlay} />
        </Group>
      </TopBar>

      {works.status === "loading" ? (
        <div className={styles.message} aria-busy="true" />
      ) : null}

      {works.status === "failed" ? (
        <div className={styles.message}>
          <p>よみこめなかったよ</p>
          <button type="button" className={styles.retry} onClick={onRetry}>
            もういちど
          </button>
        </div>
      ) : null}

      {works.status === "ready" ? (
        <div className={styles.grid}>
          <button type="button" className={styles.newCard} onClick={onNew}>
            <Icon name="plus" size={44} />
            <span>あたらしく かく</span>
          </button>
          {works.works.map((work) => (
            <div
              key={work.id}
              className={
                work.id === holdingId
                  ? `${styles.card} ${styles.cardHolding}`
                  : styles.card
              }
            >
              <button
                type="button"
                className={styles.open}
                aria-label="この えを ひらく"
                onClick={() => onOpen(work.id)}
              >
                <img className={styles.thumbnail} src={work.thumbnail} alt="" />
              </button>
              <span className={styles.badge}>
                <span
                  className={
                    work.shape === "cookie"
                      ? styles.cookieMark
                      : styles.balloonMark
                  }
                />
              </span>
              {work.id === holdingId ? (
                <span className={styles.holdHint}>おしつづけると きえるよ</span>
              ) : null}
              <HoldToDelete
                onDelete={() => onDelete(work.id)}
                onHoldingChange={(holding) =>
                  setHoldingId(holding ? work.id : null)
                }
              />
            </div>
          ))}
        </div>
      ) : null}
    </Screen>
  );
}

import { useState } from "react";
import type { ArtworkSummary } from "../../core/artworkStore";
import {
  ConfirmDialog,
  Group,
  IconButton,
  Screen,
  TopBar,
} from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import styles from "./GalleryScreen.module.css";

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
  // The work whose delete is waiting for a yes or no.
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
                work.id === deletingId
                  ? `${styles.card} ${styles.cardDeleting}`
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
                {work.kind === "drawing" ? (
                  <span
                    className={
                      work.shape === "cookie"
                        ? styles.cookieMark
                        : styles.balloonMark
                    }
                  />
                ) : (
                  <Icon
                    name={work.kind === "coloring" ? "bucket" : "cube"}
                    size={20}
                  />
                )}
              </span>
              <button
                type="button"
                className={styles.delete}
                aria-label="この えを けす"
                onClick={() => setDeletingId(work.id)}
              >
                <Icon name="trash" size={22} />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {deletingId !== null ? (
        <ConfirmDialog
          icon="trash"
          question="この えを けす?"
          confirmLabel="けす"
          cancelLabel="やめる"
          onConfirm={() => {
            onDelete(deletingId);
            setDeletingId(null);
          }}
          onCancel={() => setDeletingId(null)}
        />
      ) : null}
    </Screen>
  );
}

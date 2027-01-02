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
  /** Starts a new work of the chosen kind. */
  onNew: (kind: "drawing" | "coloring" | "space") => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onRetry: () => void;
  onOpenPlay: () => void;
  /** Opens the photos and videos taken in this app. */
  onOpenAlbum: () => void;
};

export function GalleryScreen({
  works,
  onBack,
  onNew,
  onOpen,
  onDelete,
  onRetry,
  onOpenPlay,
  onOpenAlbum,
}: GalleryScreenProps) {
  // The work whose delete is waiting for a yes or no.
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);

  return (
    <Screen>
      <TopBar>
        <Group>
          <IconButton icon="back" label="おえかきに もどる" onPress={onBack} />
        </Group>
        <h1 className={styles.title}>さくひんばこ</h1>
        <Group>
          <IconButton
            icon="album"
            label="しゃしんを みる"
            onPress={onOpenAlbum}
          />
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
          <button
            type="button"
            className={styles.newCard}
            onClick={() => setChoosing(true)}
          >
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

      {choosing ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: a tap beside the cards closes the chooser; the cards and the close button are the keyboard path.
        // biome-ignore lint/a11y/useKeyWithClickEvents: same as above.
        <div
          className={styles.chooserScrim}
          onClick={(event) => {
            if (event.target === event.currentTarget) setChoosing(false);
          }}
        >
          <div
            className={styles.chooser}
            role="dialog"
            aria-label="なにを つくる?"
          >
            <p className={styles.chooserTitle}>なにを つくる?</p>
            <div className={styles.chooserCards}>
              <button
                type="button"
                className={styles.chooserCard}
                onClick={() => {
                  setChoosing(false);
                  onNew("drawing");
                }}
              >
                <Icon name="pen" size={44} />
                <span>えを かく</span>
              </button>
              <button
                type="button"
                className={styles.chooserCard}
                onClick={() => {
                  setChoosing(false);
                  onNew("coloring");
                }}
              >
                <Icon name="bucket" size={44} />
                <span>ぬりえ</span>
              </button>
              <button
                type="button"
                className={styles.chooserCard}
                onClick={() => {
                  setChoosing(false);
                  onNew("space");
                }}
              >
                <Icon name="cube" size={44} />
                <span>くうかん</span>
              </button>
            </div>
            <button
              type="button"
              className={styles.chooserClose}
              onClick={() => setChoosing(false)}
            >
              やめる
            </button>
          </div>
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

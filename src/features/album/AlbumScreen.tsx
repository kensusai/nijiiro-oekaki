import { useEffect, useState } from "react";
import type { AlbumItem } from "../../core/album";
import {
  ConfirmDialog,
  Group,
  IconButton,
  Screen,
  TopBar,
} from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import styles from "./AlbumScreen.module.css";

type AlbumScreenProps = {
  /** The kept photos and videos, newest first. */
  loadItems: () => Promise<AlbumItem[]>;
  /** @returns the photo or video as a data URL, or null when it is gone. */
  loadMedia: (id: string) => Promise<string | null>;
  removeItem: (id: string) => Promise<void>;
  onBack: () => void;
  /** Called when a photo or video is opened, and when one is deleted. */
  onOpenSound: () => void;
  onDeleteSound: () => void;
};

type Items =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; items: AlbumItem[] };

/** The entry shown large. `media` is null until it has been read, "" when it is gone. */
type Viewing = { item: AlbumItem; media: string | null };

/** The photos and videos taken in this app, and nothing else from the device (REQ-070). */
export function AlbumScreen({
  loadItems,
  loadMedia,
  removeItem,
  onBack,
  onOpenSound,
  onDeleteSound,
}: AlbumScreenProps) {
  const [items, setItems] = useState<Items>({ status: "loading" });
  // Bumped to read the list again.
  const [attempt, setAttempt] = useState(0);
  const [viewing, setViewing] = useState<Viewing | null>(null);
  const [deleting, setDeleting] = useState(false);
  const viewingId = viewing?.item.id ?? null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` is the retry trigger.
  useEffect(() => {
    let active = true;
    loadItems().then(
      (loaded) => {
        if (active) setItems({ status: "ready", items: loaded });
      },
      () => {
        if (active) setItems({ status: "failed" });
      },
    );
    return () => {
      active = false;
    };
  }, [loadItems, attempt]);

  useEffect(() => {
    if (viewingId === null) return;
    let active = true;
    const show = (media: string) => {
      if (!active) return;
      setViewing((current) =>
        current?.item.id === viewingId ? { ...current, media } : current,
      );
    };
    loadMedia(viewingId).then(
      (media) => show(media ?? ""),
      () => show(""),
    );
    return () => {
      active = false;
    };
  }, [loadMedia, viewingId]);

  const handleDelete = async () => {
    if (!viewing) return;
    const { id } = viewing.item;
    setDeleting(false);
    setViewing(null);
    onDeleteSound();
    try {
      await removeItem(id);
    } finally {
      // Whatever happened, show what is really there.
      setAttempt((count) => count + 1);
    }
  };

  return (
    <Screen>
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
        <h1 className={styles.title}>しゃしん</h1>
        {/* Keeps the title in the middle. */}
        <span className={styles.spacer} />
      </TopBar>

      {items.status === "loading" ? (
        <div className={styles.message} aria-busy="true" />
      ) : null}

      {items.status === "failed" ? (
        <div className={styles.message}>
          <p>よみこめなかったよ</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              setItems({ status: "loading" });
              setAttempt((count) => count + 1);
            }}
          >
            もういちど
          </button>
        </div>
      ) : null}

      {items.status === "ready" && items.items.length === 0 ? (
        <div className={styles.message}>
          <span className={styles.emptyIcon}>
            <Icon name="photo" size={64} />
          </span>
          <p>まだ しゃしんが ないよ</p>
        </div>
      ) : null}

      {items.status === "ready" && items.items.length > 0 ? (
        <div className={styles.grid}>
          {items.items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.card}
              aria-label={
                item.kind === "video"
                  ? "この どうがを みる"
                  : "この しゃしんを みる"
              }
              onClick={() => {
                onOpenSound();
                setViewing({ item, media: null });
              }}
            >
              {item.thumbnail ? (
                <img className={styles.thumbnail} src={item.thumbnail} alt="" />
              ) : null}
              {item.kind === "video" ? (
                <span className={styles.badge}>
                  <Icon name="movie" size={20} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}

      {viewing ? (
        <div
          className={styles.viewer}
          role="dialog"
          aria-modal="true"
          aria-label={viewing.item.kind === "video" ? "どうが" : "しゃしん"}
        >
          <div className={styles.viewerBar}>
            <IconButton
              icon="back"
              label="とじる"
              onPress={() => setViewing(null)}
            />
            <IconButton
              icon="trash"
              label={
                viewing.item.kind === "video"
                  ? "この どうがを けす"
                  : "この しゃしんを けす"
              }
              onPress={() => setDeleting(true)}
            />
          </div>
          <div className={styles.viewerMedia}>
            {viewing.media === "" ? (
              <p className={styles.viewerGone}>みられなかったよ</p>
            ) : viewing.media === null ? null : viewing.item.kind ===
              "video" ? (
              <video
                className={styles.media}
                src={viewing.media}
                autoPlay
                loop
                muted
                playsInline
                controls
              />
            ) : (
              <img className={styles.media} src={viewing.media} alt="" />
            )}
          </div>
        </div>
      ) : null}

      {viewing && deleting ? (
        <ConfirmDialog
          icon="trash"
          question={
            viewing.item.kind === "video"
              ? "この どうがを けす?"
              : "この しゃしんを けす?"
          }
          confirmLabel="けす"
          cancelLabel="やめる"
          onConfirm={() => void handleDelete()}
          onCancel={() => setDeleting(false)}
        />
      ) : null}
    </Screen>
  );
}

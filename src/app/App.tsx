import { useCallback, useEffect, useRef, useState } from "react";
import { createArtworkStore } from "../core/artworkStore";
import { findModel } from "../core/models/models";
import { type MusicId, nextMusic } from "../core/settings";
import type { SolidShape } from "../core/solid/solid";
import { CameraScreen } from "../features/camera/CameraScreen";
import { ColoringScreen } from "../features/coloring/ColoringScreen";
import { DrawScreen, type PaperHandle } from "../features/draw/DrawScreen";
import {
  GalleryScreen,
  type GalleryWorks,
} from "../features/gallery/GalleryScreen";
import { PlayScreen } from "../features/play/PlayScreen";
import { SculptScreen } from "../features/sculpt/SculptScreen";
import { createFileStore } from "../platform/fileStore";
import { createSoundPlayer } from "../platform/sound";
import { makeThumbnail } from "./thumbnail";

type ScreenName =
  "draw" | "sculpt" | "camera" | "coloring" | "play" | "gallery";

/** How long after the last change the drawing in progress is written to storage. */
const DRAFT_DELAY_MS = 1200;

/** The work on the paper: which saved work it is (if any) and whether it has unsaved changes. */
type Current = {
  artworkId: string | null;
  shape: SolidShape;
  unsaved: boolean;
};

const BLANK: Current = { artworkId: null, shape: "balloon", unsaved: false };

/** Screen switching follows the flow chart in docs/functional-design.md. */
export function App() {
  const [store] = useState(() => createArtworkStore(createFileStore()));
  const [sound] = useState(() => createSoundPlayer());
  const [screen, setScreen] = useState<ScreenName>("draw");
  const [works, setWorks] = useState<GalleryWorks>({ status: "loading" });
  // Where the back button of the plaza leads.
  const [playFrom, setPlayFrom] = useState<ScreenName>("gallery");
  const [music, setMusic] = useState<MusicId | null>(null);
  const paperRef = useRef<PaperHandle | null>(null);
  // Changes on every stroke; kept in a ref so drawing never re-renders the app.
  const currentRef = useRef<Current>(BLANK);
  const draftTimer = useRef<number | null>(null);

  // The tune chosen last time comes back when the app opens.
  useEffect(() => {
    let active = true;
    store.loadSettings().then(
      (settings) => {
        if (!active || settings.music === null) return;
        setMusic(settings.music);
        sound.setMusic(settings.music);
      },
      () => {
        // Unreadable settings mean no music, which is also the default.
      },
    );
    return () => {
      active = false;
    };
  }, [store, sound]);

  const handleNextMusic = () => {
    const next = nextMusic(music);
    setMusic(next);
    sound.setMusic(next);
    // Losing this choice costs one tap next time; nothing to tell the child.
    store.saveSettings({ music: next }).catch(() => {});
  };

  const refreshWorks = useCallback(async () => {
    try {
      setWorks({ status: "ready", works: await store.list() });
    } catch {
      setWorks({ status: "failed" });
    }
  }, [store]);

  const writeDraft = useCallback(async () => {
    const paper = paperRef.current;
    if (!paper) return;
    const { artworkId, shape, unsaved } = currentRef.current;
    try {
      // Only unsaved work needs a draft; a saved or blank paper has nothing to lose.
      await store.saveDraft(
        unsaved && !paper.isEmpty()
          ? {
              artworkId,
              content: { kind: "drawing", shape, paper: paper.toDataUrl() },
            }
          : null,
      );
    } catch {
      // The picture is still on screen; the next change tries again.
    }
  }, [store]);

  const scheduleDraft = useCallback(() => {
    if (draftTimer.current !== null) window.clearTimeout(draftTimer.current);
    draftTimer.current = window.setTimeout(() => {
      draftTimer.current = null;
      void writeDraft();
    }, DRAFT_DELAY_MS);
  }, [writeDraft]);

  // Write the draft right away when the app goes to the background: it may not come back.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void writeDraft();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [writeDraft]);

  const handlePaperReady = useCallback(
    async (paper: PaperHandle) => {
      paperRef.current = paper;
      try {
        const draft = await store.loadDraft();
        // Drafts of the other kinds get their own screens later (docs/plans/v2, phase 3 and 4).
        if (draft?.content.kind !== "drawing") return;
        await paper.load(draft.content.paper);
        currentRef.current = {
          artworkId: draft.artworkId,
          shape: draft.content.shape,
          unsaved: true,
        };
      } catch {
        // A draft that cannot be read is skipped; the child starts on a blank paper.
      }
    },
    [store],
  );

  const handlePaperChange = useCallback(() => {
    currentRef.current = { ...currentRef.current, unsaved: true };
    scheduleDraft();
  }, [scheduleDraft]);

  /** Saves what is on the paper to the gallery. @returns false when it could not be saved. */
  const saveCurrent = useCallback(async (): Promise<boolean> => {
    const paper = paperRef.current;
    if (!paper || paper.isEmpty()) return true;
    try {
      const meta = await store.save({
        id: currentRef.current.artworkId,
        content: {
          kind: "drawing",
          shape: currentRef.current.shape,
          paper: paper.toDataUrl(),
        },
        thumbnail: makeThumbnail(paper.getCanvas()),
      });
      currentRef.current = {
        ...currentRef.current,
        artworkId: meta.id,
        unsaved: false,
      };
      await store.saveDraft(null);
      return true;
    } catch {
      return false;
    }
  }, [store]);

  /**
   * Puts another picture on the paper. Unsaved work is saved to the gallery first, so a child
   * never loses a drawing by opening another one. If that save fails, the paper is left alone.
   */
  const switchPaper = async (next: { id: string } | null) => {
    const paper = paperRef.current;
    if (!paper) return;
    if (currentRef.current.unsaved && !(await saveCurrent())) return;
    if (next === null) {
      await paper.load(null);
      currentRef.current = BLANK;
    } else {
      const loaded = await store.load(next.id);
      if (loaded?.content.kind !== "drawing") {
        void refreshWorks();
        return;
      }
      await paper.load(loaded.content.paper);
      currentRef.current = {
        artworkId: loaded.meta.id,
        shape: loaded.content.shape,
        unsaved: false,
      };
    }
    setScreen("draw");
  };

  const openGallery = () => {
    setScreen("gallery");
    void refreshWorks();
  };

  const openPlay = (from: ScreenName) => {
    setPlayFrom(from);
    setScreen("play");
    void refreshWorks();
  };

  const handleSave = async () => {
    const saved = await saveCurrent();
    if (saved) {
      sound.play("save");
      openGallery();
    }
    return saved;
  };

  const handleDelete = async (id: string) => {
    try {
      sound.play("away");
      await store.remove(id);
      if (currentRef.current.artworkId === id) {
        // The paper still shows it; treat it as a new, unsaved drawing.
        currentRef.current = {
          ...currentRef.current,
          artworkId: null,
          unsaved: true,
        };
        scheduleDraft();
      }
    } finally {
      void refreshWorks();
    }
  };

  const paper = paperRef.current;
  const rabbit = findModel("rabbit");

  return (
    <>
      {/* The draw screen stays mounted so the paper survives a trip to another screen. */}
      <div hidden={screen !== "draw"}>
        <DrawScreen
          onReady={handlePaperReady}
          onChange={handlePaperChange}
          onOpenGallery={openGallery}
          onOpenPlay={() => openPlay("draw")}
          playSound={sound.play}
          musicOn={music !== null}
          onNextMusic={handleNextMusic}
          onSculpt={() => {
            sound.play("sculpt");
            setScreen("sculpt");
          }}
        />
      </div>
      {screen === "sculpt" && paper ? (
        <SculptScreen
          paper={paper.getCanvas()}
          initialShape={currentRef.current.shape}
          onShapeChange={(shape) => {
            currentRef.current = {
              ...currentRef.current,
              shape,
              unsaved: true,
            };
            scheduleDraft();
          }}
          onBack={() => setScreen("draw")}
          onOpenGallery={openGallery}
          onOpenPlay={() => openPlay("sculpt")}
          onOpenCamera={() => {
            sound.play("pop");
            setScreen("camera");
          }}
          playSound={sound.play}
          onSave={handleSave}
        />
      ) : null}
      {screen === "camera" && paper ? (
        <CameraScreen
          work={{
            kind: "drawing",
            shape: currentRef.current.shape,
            paper: paper.getCanvas(),
          }}
          onBack={() => setScreen("sculpt")}
          playSound={sound.play}
        />
      ) : null}
      {screen === "coloring" && rabbit ? (
        <ColoringScreen
          model={rabbit}
          onBack={openGallery}
          playSound={sound.play}
        />
      ) : null}
      {screen === "gallery" ? (
        <GalleryScreen
          works={works}
          onBack={() => setScreen("draw")}
          onNew={(kind) => {
            if (kind === "coloring") setScreen("coloring");
            else void switchPaper(null);
          }}
          onOpen={(id) => void switchPaper({ id })}
          onDelete={(id) => void handleDelete(id)}
          onRetry={() => void refreshWorks()}
          onOpenPlay={() => openPlay("gallery")}
        />
      ) : null}
      {screen === "play" ? (
        <PlayScreen
          works={works.status === "ready" ? works.works : []}
          loadPlaza={store.loadPlaza}
          savePlaza={store.savePlaza}
          loadWork={async (id) => (await store.load(id))?.content ?? null}
          playSound={sound.play}
          musicOn={music !== null}
          onNextMusic={handleNextMusic}
          onBack={() => setScreen(playFrom)}
        />
      ) : null}
    </>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { createArtworkStore } from "../core/artworkStore";
import type { ModelId } from "../core/models/modelIds";
import { findModel } from "../core/models/models";
import { type MusicId, nextMusic } from "../core/settings";
import type { SolidShape } from "../core/solid/solid";
import { CameraScreen } from "../features/camera/CameraScreen";
import {
  type ColoringHandle,
  ColoringScreen,
} from "../features/coloring/ColoringScreen";
import { ModelPicker } from "../features/coloring/ModelPicker";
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
  "draw" | "sculpt" | "camera" | "pick" | "coloring" | "play" | "gallery";

/** How long after the last change the drawing in progress is written to storage. */
const DRAFT_DELAY_MS = 1200;

/** The work on the paper: which saved work it is (if any) and whether it has unsaved changes. */
type Current = {
  artworkId: string | null;
  shape: SolidShape;
  unsaved: boolean;
};

const BLANK: Current = { artworkId: null, shape: "balloon", unsaved: false };

/**
 * The colouring that is open, if any. `key` changes when another colouring is opened, so its
 * screen starts afresh; `paint` is the skin it started from.
 */
type Coloring = {
  key: number;
  model: ModelId;
  paint: string | null;
};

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
  const [coloring, setColoring] = useState<Coloring | null>(null);
  // Goes with `coloring`: what callbacks need, and what only changes while painting.
  const coloringRef = useRef<{
    artworkId: string | null;
    model: ModelId;
    handle: ColoringHandle | null;
    unsaved: boolean;
  } | null>(null);
  const coloringKey = useRef(0);
  // Which of the two the child is working on. Only that one can have unsaved changes.
  const activeRef = useRef<"drawing" | "coloring">("drawing");
  // Where the back button of the camera leads.
  const [cameraFrom, setCameraFrom] = useState<"sculpt" | "coloring">("sculpt");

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
    const open = coloringRef.current;
    if (activeRef.current === "coloring" && open) {
      try {
        await store.saveDraft(
          open.unsaved && open.handle
            ? {
                artworkId: open.artworkId,
                content: {
                  kind: "coloring",
                  model: open.model,
                  paint: open.handle.toDataUrl(),
                },
              }
            : null,
        );
      } catch {
        // The colouring is still on screen; the next change tries again.
      }
      return;
    }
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

  /** Shows a colouring, new or saved, and makes it the work in progress. */
  const openColoring = useCallback(
    (
      artworkId: string | null,
      model: ModelId,
      paint: string | null,
      unsaved: boolean,
    ) => {
      coloringKey.current += 1;
      coloringRef.current = { artworkId, model, handle: null, unsaved };
      activeRef.current = "coloring";
      setColoring({ key: coloringKey.current, model, paint });
      setScreen("coloring");
    },
    [],
  );

  const handlePaperReady = useCallback(
    async (paper: PaperHandle) => {
      paperRef.current = paper;
      try {
        const draft = await store.loadDraft();
        if (draft?.content.kind === "coloring") {
          // The child was colouring when the app closed: go back to it.
          openColoring(
            draft.artworkId,
            draft.content.model,
            draft.content.paint,
            true,
          );
          return;
        }
        // Drafts of space works get their screen later (docs/plans/v2, phase 4).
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
    [store, openColoring],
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

  /** Saves the open colouring to the gallery. @returns false when it could not be saved. */
  const saveColoring = useCallback(async (): Promise<boolean> => {
    const open = coloringRef.current;
    if (!open?.handle) return true;
    try {
      const meta = await store.save({
        id: open.artworkId,
        content: {
          kind: "coloring",
          model: open.model,
          paint: open.handle.toDataUrl(),
        },
        thumbnail: open.handle.thumbnail(),
      });
      open.artworkId = meta.id;
      open.unsaved = false;
      await store.saveDraft(null);
      return true;
    } catch {
      return false;
    }
  }, [store]);

  /**
   * Saves the work in progress to the gallery if it has unsaved changes, so a child never
   * loses a work by opening another one. @returns false when that save failed.
   */
  const saveActive = async (): Promise<boolean> => {
    if (activeRef.current === "coloring") {
      return coloringRef.current?.unsaved ? saveColoring() : true;
    }
    return currentRef.current.unsaved ? saveCurrent() : true;
  };

  /** Leaves the colouring (already saved) and makes the paper the work in progress. */
  const closeColoring = () => {
    coloringRef.current = null;
    activeRef.current = "drawing";
    setColoring(null);
  };

  /**
   * Opens a saved work, or a blank paper when `next` is null. Unsaved work is saved first;
   * if that save fails, nothing changes.
   */
  const switchPaper = async (next: { id: string } | null) => {
    const paper = paperRef.current;
    if (!paper) return;
    if (!(await saveActive())) return;
    if (next === null) {
      closeColoring();
      await paper.load(null);
      currentRef.current = BLANK;
      setScreen("draw");
      return;
    }
    const loaded = await store.load(next.id);
    if (loaded?.content.kind === "coloring") {
      openColoring(
        loaded.meta.id,
        loaded.content.model,
        loaded.content.paint,
        false,
      );
      return;
    }
    if (loaded?.content.kind !== "drawing") {
      void refreshWorks();
      return;
    }
    closeColoring();
    await paper.load(loaded.content.paper);
    currentRef.current = {
      artworkId: loaded.meta.id,
      shape: loaded.content.shape,
      unsaved: false,
    };
    setScreen("draw");
  };

  /** Starts a new colouring of the chosen model. Unsaved work is saved first. */
  const startColoring = async (model: ModelId) => {
    if (!(await saveActive())) return;
    openColoring(null, model, null, false);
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
      const open = coloringRef.current;
      if (open?.artworkId === id) {
        // The colouring is still open; treat it as a new, unsaved one.
        open.artworkId = null;
        open.unsaved = true;
        scheduleDraft();
      }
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
  const coloringModel = coloring ? findModel(coloring.model) : null;
  const coloringPaint = coloringRef.current?.handle?.getPaint() ?? null;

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
            setCameraFrom("sculpt");
            setScreen("camera");
          }}
          playSound={sound.play}
          onSave={handleSave}
        />
      ) : null}
      {screen === "camera" && cameraFrom === "sculpt" && paper ? (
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
      {screen === "camera" &&
      cameraFrom === "coloring" &&
      coloringModel &&
      coloringPaint ? (
        <CameraScreen
          work={{
            kind: "coloring",
            model: coloringModel,
            paint: coloringPaint,
          }}
          onBack={() => setScreen("coloring")}
          playSound={sound.play}
        />
      ) : null}
      {screen === "pick" ? (
        <ModelPicker
          onPick={(model) => {
            sound.play("pop");
            void startColoring(model);
          }}
          onBack={openGallery}
        />
      ) : null}
      {/* Stays mounted while it is open, so its paint survives a trip to another screen. */}
      {coloring && coloringModel ? (
        <div hidden={screen !== "coloring"}>
          <ColoringScreen
            key={coloring.key}
            model={coloringModel}
            initialPaint={coloring.paint}
            hidden={screen !== "coloring"}
            onReady={(handle) => {
              if (coloringRef.current) coloringRef.current.handle = handle;
            }}
            onChange={() => {
              if (coloringRef.current) coloringRef.current.unsaved = true;
              scheduleDraft();
            }}
            onBack={openGallery}
            onOpenPlay={() => openPlay("coloring")}
            onOpenCamera={() => {
              sound.play("pop");
              setCameraFrom("coloring");
              setScreen("camera");
            }}
            onSave={async () => {
              const saved = await saveColoring();
              if (saved) {
                sound.play("save");
                openGallery();
              }
              return saved;
            }}
            playSound={sound.play}
          />
        </div>
      ) : null}
      {screen === "gallery" ? (
        <GalleryScreen
          works={works}
          onBack={() => setScreen("draw")}
          onNew={(kind) => {
            if (kind === "coloring") setScreen("pick");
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

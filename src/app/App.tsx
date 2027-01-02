import { useCallback, useEffect, useRef, useState } from "react";
import { type ArtworkContent, createArtworkStore } from "../core/artworkStore";
import type { ModelId } from "../core/models/modelIds";
import { findModel } from "../core/models/models";
import { type MusicId, nextMusic } from "../core/settings";
import type { SolidShape } from "../core/solid/solid";
import type { SpaceStroke } from "../core/space/strokes";
import type { WorkHandle } from "../engine/stage/workObject";
import { AlbumScreen } from "../features/album/AlbumScreen";
import { CameraScreen } from "../features/camera/CameraScreen";
import { ColoringScreen } from "../features/coloring/ColoringScreen";
import { ModelPicker } from "../features/coloring/ModelPicker";
import { DrawScreen, type PaperHandle } from "../features/draw/DrawScreen";
import {
  GalleryScreen,
  type GalleryWorks,
} from "../features/gallery/GalleryScreen";
import { PlayScreen } from "../features/play/PlayScreen";
import { SculptScreen } from "../features/sculpt/SculptScreen";
import { SpaceScreen } from "../features/space/SpaceScreen";
import { openAlbum } from "../platform/album";
import { createFileStore } from "../platform/fileStore";
import { createSoundPlayer } from "../platform/sound";
import { makeThumbnail } from "./thumbnail";

type ScreenName =
  | "draw"
  | "sculpt"
  | "camera"
  | "pick"
  | "studio"
  | "play"
  | "gallery"
  | "album";

/** How long after the last change the work in progress is written to storage. */
const DRAFT_DELAY_MS = 1200;

/** The work on the paper: which saved work it is (if any) and whether it has unsaved changes. */
type Current = {
  artworkId: string | null;
  shape: SolidShape;
  unsaved: boolean;
};

const BLANK: Current = { artworkId: null, shape: "balloon", unsaved: false };

/**
 * A work that is made in its own 3D screen (the "studio"): a colouring or a space work.
 * This is what it was opened with; what the child does after lives in its screen.
 */
type StudioStart =
  | { kind: "coloring"; model: ModelId; paint: string | null }
  | { kind: "space"; strokes: readonly SpaceStroke[] };

/** `key` changes when another work is opened, so its screen starts afresh. */
type Studio = { key: number; start: StudioStart };

/** What a studio screen starts from, for content read from storage. */
const startOf = (content: ArtworkContent): StudioStart | null =>
  content.kind === "coloring"
    ? { kind: "coloring", model: content.model, paint: content.paint }
    : content.kind === "space"
      ? { kind: "space", strokes: content.strokes }
      : null;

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
  const [studio, setStudio] = useState<Studio | null>(null);
  // Goes with `studio`: what callbacks need, and what only changes while working.
  const studioRef = useRef<{
    artworkId: string | null;
    handle: WorkHandle | null;
    unsaved: boolean;
  } | null>(null);
  const studioKey = useRef(0);
  // Which of the two the child is working on. Only that one can have unsaved changes.
  const activeRef = useRef<"paper" | "studio">("paper");
  // Where the back button of the camera leads.
  const [cameraFrom, setCameraFrom] = useState<"sculpt" | "studio">("sculpt");
  const [album] = useState(() => openAlbum());
  // Where the back button of the album leads.
  const [albumFrom, setAlbumFrom] = useState<"gallery" | "camera">("gallery");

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
    const open = studioRef.current;
    if (activeRef.current === "studio" && open) {
      try {
        const content = open.unsaved ? (open.handle?.content() ?? null) : null;
        await store.saveDraft(
          content ? { artworkId: open.artworkId, content } : null,
        );
      } catch {
        // The work is still on screen; the next change tries again.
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

  /** Shows a colouring or a space work, new or saved, and makes it the work in progress. */
  const openStudio = useCallback(
    (artworkId: string | null, start: StudioStart, unsaved: boolean) => {
      studioKey.current += 1;
      studioRef.current = { artworkId, handle: null, unsaved };
      activeRef.current = "studio";
      setStudio({ key: studioKey.current, start });
      setScreen("studio");
    },
    [],
  );

  const handlePaperReady = useCallback(
    async (paper: PaperHandle) => {
      paperRef.current = paper;
      try {
        const draft = await store.loadDraft();
        if (!draft) return;
        const start = startOf(draft.content);
        if (start) {
          // The child was in a studio when the app closed: go back to it.
          openStudio(draft.artworkId, start, true);
          return;
        }
        if (draft.content.kind !== "drawing") return;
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
    [store, openStudio],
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

  /** Saves the work open in the studio to the gallery. @returns false when it could not be saved. */
  const saveStudio = useCallback(async (): Promise<boolean> => {
    const open = studioRef.current;
    const content = open?.handle?.content();
    // Nothing made yet (an empty space) has nothing to save.
    if (!open?.handle || !content) return true;
    try {
      const meta = await store.save({
        id: open.artworkId,
        content,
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
    if (activeRef.current === "studio") {
      return studioRef.current?.unsaved ? saveStudio() : true;
    }
    return currentRef.current.unsaved ? saveCurrent() : true;
  };

  /** Leaves the studio (its work already saved) and makes the paper the work in progress. */
  const closeStudio = () => {
    studioRef.current = null;
    activeRef.current = "paper";
    setStudio(null);
  };

  /**
   * Opens a saved work, or a blank paper when `next` is null. Unsaved work is saved first;
   * if that save fails, nothing changes.
   */
  const switchWork = async (next: { id: string } | null) => {
    const paper = paperRef.current;
    if (!paper) return;
    if (!(await saveActive())) return;
    if (next === null) {
      closeStudio();
      await paper.load(null);
      currentRef.current = BLANK;
      setScreen("draw");
      return;
    }
    const loaded = await store.load(next.id);
    if (!loaded) {
      void refreshWorks();
      return;
    }
    const start = startOf(loaded.content);
    if (start) {
      openStudio(loaded.meta.id, start, false);
      return;
    }
    if (loaded.content.kind !== "drawing") return;
    closeStudio();
    await paper.load(loaded.content.paper);
    currentRef.current = {
      artworkId: loaded.meta.id,
      shape: loaded.content.shape,
      unsaved: false,
    };
    setScreen("draw");
  };

  /** Starts a new colouring or space work. Unsaved work is saved first. */
  const startStudio = async (start: StudioStart) => {
    if (!(await saveActive())) return;
    openStudio(null, start, false);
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

  const openAlbumFrom = (from: "gallery" | "camera") => {
    sound.play("pop");
    setAlbumFrom(from);
    setScreen("album");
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
      const open = studioRef.current;
      if (open?.artworkId === id) {
        // The work is still open; treat it as a new, unsaved one.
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
  const start = studio?.start;
  const coloringModel =
    start?.kind === "coloring" ? findModel(start.model) : null;
  const studioSource =
    screen === "camera" && cameraFrom === "studio"
      ? (studioRef.current?.handle?.source() ?? null)
      : null;
  // What every studio screen is given, whichever kind it is.
  const studioProps = {
    hidden: screen !== "studio",
    onReady: (handle: WorkHandle) => {
      if (studioRef.current) studioRef.current.handle = handle;
    },
    onChange: () => {
      if (studioRef.current) studioRef.current.unsaved = true;
      scheduleDraft();
    },
    onBack: openGallery,
    onOpenPlay: () => openPlay("studio"),
    onOpenCamera: () => {
      sound.play("pop");
      setCameraFrom("studio");
      setScreen("camera");
    },
    onSave: async () => {
      const saved = await saveStudio();
      if (saved) {
        sound.play("save");
        openGallery();
      }
      return saved;
    },
    playSound: sound.play,
  };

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
          onOpenAlbum={() => openAlbumFrom("camera")}
          playSound={sound.play}
        />
      ) : null}
      {studioSource ? (
        <CameraScreen
          work={studioSource}
          onBack={() => setScreen("studio")}
          onOpenAlbum={() => openAlbumFrom("camera")}
          playSound={sound.play}
        />
      ) : null}
      {screen === "pick" ? (
        <ModelPicker
          onPick={(model) => {
            sound.play("pop");
            void startStudio({ kind: "coloring", model, paint: null });
          }}
          onBack={openGallery}
        />
      ) : null}
      {/* Stays mounted while it is open, so the work survives a trip to another screen. */}
      {studio ? (
        <div hidden={screen !== "studio"}>
          {start?.kind === "coloring" && coloringModel ? (
            <ColoringScreen
              key={studio.key}
              model={coloringModel}
              initialPaint={start.paint}
              {...studioProps}
            />
          ) : null}
          {start?.kind === "space" ? (
            <SpaceScreen
              key={studio.key}
              initialStrokes={start.strokes}
              {...studioProps}
            />
          ) : null}
        </div>
      ) : null}
      {screen === "gallery" ? (
        <GalleryScreen
          works={works}
          onBack={() => setScreen("draw")}
          onNew={(kind) => {
            if (kind === "coloring") setScreen("pick");
            else if (kind === "space") {
              sound.play("pop");
              void startStudio({ kind: "space", strokes: [] });
            } else void switchWork(null);
          }}
          onOpen={(id) => void switchWork({ id })}
          onDelete={(id) => void handleDelete(id)}
          onRetry={() => void refreshWorks()}
          onOpenPlay={() => openPlay("gallery")}
          onOpenAlbum={() => openAlbumFrom("gallery")}
        />
      ) : null}
      {screen === "album" ? (
        <AlbumScreen
          loadItems={album.list}
          loadMedia={album.load}
          removeItem={album.remove}
          onBack={() => setScreen(albumFrom)}
          onOpenSound={() => sound.play("pop")}
          onDeleteSound={() => sound.play("away")}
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

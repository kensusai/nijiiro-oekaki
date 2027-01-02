import { useCallback, useEffect, useRef, useState } from "react";
import type { ArtworkContent, ArtworkSummary } from "../../core/artworkStore";
import { findModel } from "../../core/models/models";
import {
  EMPTY_PLAZA,
  isFull,
  isPlaced,
  movePiece,
  nextBackground,
  PLAZA_CAPACITY,
  type Plaza,
  type PlazaBackground,
  type PlazaPiece,
  placePiece,
  removePiece,
} from "../../core/plaza";
import {
  createPlazaStage,
  type PlazaStage,
  type WorkSource,
} from "../../engine/stage/plazaStage";
import {
  type CameraFacing,
  type CameraFeed,
  openCamera,
} from "../../platform/camera";
import { savePhoto } from "../../platform/photos";
import type { SoundName } from "../../platform/sound";
import { Group, Hint, IconButton, Screen, TopBar } from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import styles from "./PlayScreen.module.css";

type PlayScreenProps = {
  /** The saved works, offered in the tray. */
  works: ArtworkSummary[];
  loadPlaza: () => Promise<Plaza>;
  savePlaza: (plaza: Plaza) => Promise<void>;
  /** @returns a work's drawing as an image data URL, or null when the work is gone. */
  /** @returns the content of a saved work, or null when it is gone. */
  loadWork: (id: string) => Promise<ArtworkContent | null>;
  playSound: (sound: SoundName) => void;
  /** Whether background music is playing; the music button shows it. */
  musicOn: boolean;
  onNextMusic: () => void;
  onBack: () => void;
};

const BACKDROPS: Record<PlazaBackground, string | undefined> = {
  rainbow: styles.rainbow,
  meadow: styles.meadow,
  forest: styles.forest,
  water: styles.water,
  space: styles.space,
};

/** Plain colours standing in for each ground in a saved picture, top first. */
const PHOTO_BACKDROPS: Record<PlazaBackground, readonly [string, string]> = {
  rainbow: ["#ffd9ec", "#cfd8ff"],
  meadow: ["#d2f5a6", "#8fdc7c"],
  forest: ["#5fae63", "#2f7d4f"],
  water: ["#8fe6f2", "#2a6fc4"],
  space: ["#1c1450", "#15103c"],
};

const SLOTS = Array.from({ length: PLAZA_CAPACITY }, (_, slot) => slot);

/** Decodes a stored drawing onto a canvas the solid builder can read. */
async function toCanvas(dataUrl: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d", { willReadFrequently: true })?.drawImage(image, 0, 0);
  return canvas;
}

/** The plaza: works taken out of the gallery stand together and can be moved around. */
export function PlayScreen({
  works,
  loadPlaza,
  savePlaza,
  loadWork,
  playSound,
  musicOn,
  onNextMusic,
  onBack,
}: PlayScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<PlazaStage | null>(null);
  // The plaza as the handlers see it; `plaza` state only drives what the tray shows.
  const plazaRef = useRef<Plaza>(EMPTY_PLAZA);
  const [plaza, setPlaza] = useState<Plaza>(EMPTY_PLAZA);
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState<"idle" | "busy" | "saved" | "failed">(
    "idle",
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  // The camera picture can stand in for the ground (REQ-074). It is not remembered:
  // the plaza opens on its chosen ground every time.
  const [cameraOn, setCameraOn] = useState(false);
  const [wanted, setWanted] = useState<CameraFacing>("user");
  // Bumped to open the camera again after the app comes back to the front.
  const [attempt, setAttempt] = useState(0);
  const [camera, setCamera] = useState<
    | { status: "opening" }
    | { status: "live"; facing: CameraFacing; canSwitch: boolean }
  >({ status: "opening" });
  const [cameraRefused, setCameraRefused] = useState(false);
  const [flash, setFlash] = useState(0);
  // The props are read through a ref so the stage is set up once, not on every render.
  const io = useRef({ loadPlaza, savePlaza, loadWork, playSound });
  io.current = { loadPlaza, savePlaza, loadWork, playSound };

  const commit = useCallback((next: Plaza) => {
    plazaRef.current = next;
    setPlaza(next);
    // A failed save only loses the layout, never a drawing; the next change tries again.
    io.current.savePlaza(next).catch(() => {});
  }, []);

  /** Builds a work's solid and stands it in the stage. @returns false when the work is unusable. */
  const show = useCallback(async (piece: PlazaPiece): Promise<boolean> => {
    const content = await io.current.loadWork(piece.artworkId);
    let source: WorkSource | null = null;
    if (content?.kind === "drawing") {
      source = {
        kind: "drawing",
        shape: content.shape,
        paper: await toCanvas(content.paper),
      };
    } else if (content?.kind === "coloring") {
      const model = findModel(content.model);
      if (model) {
        source = {
          kind: "coloring",
          model,
          paint: await toCanvas(content.paint),
        };
      }
    }
    if (content?.kind === "space") {
      source = { kind: "space", strokes: content.strokes };
    }
    // The child may have put it away, or left the screen, while it was loading.
    if (!source || !isPlaced(plazaRef.current, piece.artworkId)) return false;
    return (
      stageRef.current?.addPiece({
        id: piece.artworkId,
        source,
        u: piece.u,
        v: piece.v,
      }) ?? false
    );
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;
    const stage = createPlazaStage(canvas, {
      onPieceMoved: (id, u, v) => commit(movePiece(plazaRef.current, id, u, v)),
      onPieceTap: () => io.current.playSound("boing"),
    });
    stageRef.current = stage;

    void (async () => {
      let stored = EMPTY_PLAZA;
      try {
        stored = await io.current.loadPlaza();
      } catch {
        // An unreadable layout starts as an empty plaza.
      }
      if (!active) return;
      plazaRef.current = stored;
      setPlaza(stored);
      setReady(true);
      // One at a time, so the solids pop in one after another instead of freezing the screen.
      for (const piece of stored.pieces) {
        if (!active) return;
        const shown = await show(piece).catch(() => false);
        if (active && !shown && isPlaced(plazaRef.current, piece.artworkId)) {
          commit(removePiece(plazaRef.current, piece.artworkId));
        }
      }
    })();

    return () => {
      active = false;
      plazaRef.current = EMPTY_PLAZA;
      stage.dispose();
      stageRef.current = null;
    };
  }, [commit, show]);

  // The camera is on only while the child has chosen it and this screen is in front.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the effect to reopen the camera.
  useEffect(() => {
    if (!cameraOn) return;
    let feed: CameraFeed | null = null;
    let left = false;
    setCamera({ status: "opening" });
    openCamera(wanted).then((opened) => {
      if (left) {
        opened?.stop();
        return;
      }
      feed = opened;
      const video = videoRef.current;
      if (!opened || !video) {
        opened?.stop();
        // Back to the ground, with a word about why (REQ-068).
        setCameraOn(false);
        setCameraRefused(true);
        window.setTimeout(() => setCameraRefused(false), 3500);
        return;
      }
      video.srcObject = opened.stream;
      // Autoplay covers this; the call is for browsers that want it said out loud.
      video.play().catch(() => {});
      setCamera({
        status: "live",
        facing: opened.facing,
        canSwitch: opened.canSwitch,
      });
    });
    return () => {
      left = true;
      feed?.stop();
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [cameraOn, wanted, attempt]);

  useEffect(() => {
    if (!cameraOn) return;
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setAttempt((count) => count + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [cameraOn]);

  const live = cameraOn && camera.status === "live";
  const mirrored = live && camera.facing === "user";

  // The glow that marks the floor would hang in the air over a camera picture.
  useEffect(() => {
    stageRef.current?.setBare(cameraOn);
  }, [cameraOn]);

  const handleCamera = () => {
    playSound("pop");
    if (!cameraOn) {
      setCameraOn(true);
      return;
    }
    // Pressed again, the button turns to the other camera.
    if (live && camera.canSwitch) {
      setWanted(camera.facing === "user" ? "environment" : "user");
    }
  };

  const handleScenery = () => {
    playSound("pop");
    if (cameraOn) {
      // Back from the camera to the ground that was there before.
      setCameraOn(false);
      return;
    }
    commit(nextBackground(plazaRef.current));
  };

  const handleTogether = () => {
    if (stageRef.current?.startGroupAct()) playSound("sculpt");
  };

  const toggle = (id: string) => {
    const current = plazaRef.current;
    if (isPlaced(current, id)) {
      playSound("away");
      stageRef.current?.removePiece(id);
      commit(removePiece(current, id));
      return;
    }
    const next = placePiece(current, id);
    const piece = next.pieces.find((each) => each.artworkId === id);
    if (!piece) return;
    playSound("pop");
    commit(next);
    show(piece)
      .catch(() => false)
      .then((shown) => {
        if (!shown && isPlaced(plazaRef.current, id)) {
          commit(removePiece(plazaRef.current, id));
        }
      });
  };

  const handlePhoto = async () => {
    const video = videoRef.current;
    const overCamera = live && video !== null && video.videoWidth > 0;
    const picture = overCamera
      ? stageRef.current?.captureOver({
          image: video,
          width: video.videoWidth,
          height: video.videoHeight,
          mirrored,
        })
      : stageRef.current?.capture(PHOTO_BACKDROPS[plazaRef.current.background]);
    if (!picture) return;
    if (overCamera) {
      playSound("shutter");
      setFlash((count) => count + 1);
    }
    setPhoto("busy");
    const saved = await savePhoto(picture);
    if (saved) playSound("save");
    setPhoto(saved ? "saved" : "failed");
    // The message makes way for the usual hint after a moment.
    window.setTimeout(() => setPhoto("idle"), 2500);
  };

  const full = isFull(plaza);
  const onDark = cameraOn || plaza.background === "space";
  const hint =
    photo === "saved"
      ? "しゃしんに いれたよ"
      : photo === "failed"
        ? "しゃしんに いれられなかったよ"
        : cameraRefused
          ? "かめらが つかえないよ"
          : works.length === 0
            ? "さくひんばこに えを いれると あそべるよ"
            : plaza.pieces.length === 0
              ? "したの えを おすと でてくるよ"
              : "ゆびで つかんで うごかせるよ";

  return (
    <Screen variant="scene" onDark={onDark}>
      <div className={`${styles.backdrop} ${BACKDROPS[plaza.background]}`} />
      {cameraOn ? (
        <>
          <div className={styles.cameraBackdrop} />
          <video
            ref={videoRef}
            className={
              mirrored ? `${styles.video} ${styles.mirrored}` : styles.video
            }
            autoPlay
            playsInline
            muted
            hidden={!live}
          />
        </>
      ) : null}
      <canvas ref={canvasRef} className={styles.stage} />
      {flash > 0 ? <div key={flash} className={styles.flash} /> : null}
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
        <h1
          className={
            onDark ? `${styles.title} ${styles.titleOnDark}` : styles.title
          }
        >
          ひろば
        </h1>
        <Group>
          <IconButton
            icon={musicOn ? "music" : "musicOff"}
            label="おんがくを かえる"
            onPress={onNextMusic}
          />
          <IconButton
            icon="photo"
            label="しゃしんを とる"
            disabled={!ready || photo === "busy"}
            onPress={handlePhoto}
          />
          <IconButton
            icon={cameraOn ? "flip" : "cameraMode"}
            label={cameraOn ? "かめらを きりかえる" : "かめらで みる"}
            disabled={!ready || (cameraOn && !(live && camera.canSwitch))}
            onPress={handleCamera}
          />
          <IconButton
            icon="scenery"
            label={cameraOn ? "はいけいに もどす" : "はいけいを かえる"}
            disabled={!ready}
            onPress={handleScenery}
          />
        </Group>
      </TopBar>
      <div className={styles.spacer}>
        {ready ? <Hint>{hint}</Hint> : null}
        {ready && plaza.pieces.length > 0 ? (
          <button
            type="button"
            className={styles.together}
            onClick={handleTogether}
          >
            <Icon name="together" size={30} />
            <span>みんなで</span>
          </button>
        ) : null}
      </div>
      <div className={styles.tray}>
        <div className={styles.items}>
          {works.map((work) => {
            const placed = isPlaced(plaza, work.id);
            return (
              <button
                key={work.id}
                type="button"
                className={
                  placed ? `${styles.item} ${styles.itemPlaced}` : styles.item
                }
                aria-pressed={placed}
                aria-label={placed ? "ひろばから しまう" : "ひろばに だす"}
                disabled={!ready || (full && !placed)}
                onClick={() => toggle(work.id)}
              >
                <img src={work.thumbnail} alt="" />
              </button>
            );
          })}
        </div>
        <div
          className={styles.count}
          role="img"
          aria-label={`${plaza.pieces.length} / ${PLAZA_CAPACITY}`}
        >
          {SLOTS.map((slot) => (
            <i
              key={slot}
              className={slot < plaza.pieces.length ? styles.countOn : ""}
            />
          ))}
        </div>
      </div>
    </Screen>
  );
}

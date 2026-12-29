import { useEffect, useRef, useState } from "react";
import { buildSolid, type SolidShape } from "../../core/solid/solid";
import {
  type CameraStage,
  createCameraStage,
} from "../../engine/stage/cameraStage";
import {
  type CameraFacing,
  type CameraFeed,
  openCamera,
} from "../../platform/camera";
import { savePhoto } from "../../platform/photos";
import type { SoundName } from "../../platform/sound";
import { Group, Hint, IconButton, Screen, TopBar } from "../../ui/controls";
import { Icon } from "../../ui/Icon";
import styles from "./CameraScreen.module.css";

type CameraScreenProps = {
  /** The drawing whose solid is laid over the camera picture. */
  paper: HTMLCanvasElement;
  shape: SolidShape;
  onBack: () => void;
  playSound: (sound: SoundName) => void;
};

/** Set at build time (VITE_SHOW_FPS=1) to measure the frame rate on a device. */
const SHOW_FPS = import.meta.env.VITE_SHOW_FPS === "1";

/** Shows the solid over the live camera picture, and takes photos of the two together. */
export function CameraScreen({
  paper,
  shape,
  onBack,
  playSound,
}: CameraScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<CameraStage | null>(null);
  const fpsRef = useRef<HTMLSpanElement>(null);
  const playSoundRef = useRef(playSound);
  playSoundRef.current = playSound;
  const [wanted, setWanted] = useState<CameraFacing>("environment");
  // Bumped to open the camera again after the app comes back to the front.
  const [attempt, setAttempt] = useState(0);
  const [camera, setCamera] = useState<
    | { status: "opening" }
    | { status: "live"; facing: CameraFacing; canSwitch: boolean }
    | { status: "unavailable" }
  >({ status: "opening" });
  const [photo, setPhoto] = useState<"idle" | "busy" | "saved" | "failed">(
    "idle",
  );
  const [flash, setFlash] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createCameraStage(canvas, {
      onSolidTap: () => playSoundRef.current("boing"),
      onFps: SHOW_FPS
        ? (fps) => {
            if (fpsRef.current) fpsRef.current.textContent = `${fps}`;
          }
        : undefined,
    });
    stageRef.current = stage;
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    const pixels = paper
      .getContext("2d")
      ?.getImageData(0, 0, paper.width, paper.height, { colorSpace: "srgb" });
    if (!pixels) return;
    const mesh = buildSolid(pixels.data, paper.width, shape);
    if (mesh) {
      stageRef.current?.setSolid(
        mesh,
        paper,
        shape === "cookie" ? "baked" : "glossy",
      );
    }
  }, [paper, shape]);

  // The camera is on only while this screen is in front; it is turned off on the way out.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the effect to reopen the camera.
  useEffect(() => {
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
        setCamera({ status: "unavailable" });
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
  }, [wanted, attempt]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setAttempt((count) => count + 1);
        return;
      }
      // Going to the background: let go of the camera right away.
      const video = videoRef.current;
      const stream = video?.srcObject;
      if (video && stream instanceof MediaStream) {
        for (const track of stream.getTracks()) track.stop();
        video.srcObject = null;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const live = camera.status === "live";
  const mirrored = live && camera.facing === "user";

  const handleSwitch = () => {
    if (!live) return;
    playSound("pop");
    setWanted(camera.facing === "user" ? "environment" : "user");
  };

  const handleShutter = async () => {
    const video = videoRef.current;
    const stage = stageRef.current;
    if (!live || !video || !stage || video.videoWidth === 0) return;
    const picture = stage.capture({
      image: video,
      width: video.videoWidth,
      height: video.videoHeight,
      mirrored,
    });
    if (!picture) return;
    playSound("shutter");
    setFlash((count) => count + 1);
    setPhoto("busy");
    const saved = await savePhoto(picture);
    if (saved) playSound("save");
    setPhoto(saved ? "saved" : "failed");
    window.setTimeout(() => setPhoto("idle"), 2500);
  };

  const hint =
    photo === "saved"
      ? "しゃしんに いれたよ"
      : photo === "failed"
        ? "しゃしんに いれられなかったよ"
        : "ゆびで うごかせるよ";

  return (
    <Screen variant="scene" onDark>
      <div className={styles.backdrop} />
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
      <canvas
        ref={canvasRef}
        className={styles.stage}
        hidden={camera.status === "unavailable"}
      />
      {flash > 0 ? <div key={flash} className={styles.flash} /> : null}
      <TopBar>
        <Group>
          <IconButton icon="back" label="もどる" onPress={onBack} />
        </Group>
        <Group>
          {SHOW_FPS ? <span ref={fpsRef} className={styles.fps} /> : null}
          {live && camera.canSwitch ? (
            <IconButton
              icon="flip"
              label="かめらを きりかえる"
              onPress={handleSwitch}
            />
          ) : null}
        </Group>
      </TopBar>
      {camera.status === "unavailable" ? (
        <div className={styles.unavailable}>
          <span className={styles.unavailableIcon}>
            <Icon name="cameraOff" size={64} />
          </span>
          <p className={styles.unavailableTitle}>かめらが つかえないよ</p>
          <p className={styles.unavailableNote}>
            せっていで かめらを ゆるしてね
          </p>
        </div>
      ) : (
        <>
          <div className={styles.spacer}>
            <Hint>{hint}</Hint>
          </div>
          <div className={styles.bottom}>
            <button
              type="button"
              className={styles.shutter}
              aria-label="しゃしんを とる"
              disabled={!live || photo === "busy"}
              onClick={handleShutter}
            >
              <Icon name="photo" size={34} />
            </button>
          </div>
        </>
      )}
    </Screen>
  );
}

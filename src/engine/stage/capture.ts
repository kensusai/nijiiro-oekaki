import type { Camera, Scene, WebGLRenderer } from "three";
import { coverSource } from "../../core/overlay";

/** Colours of the vertical gradient put behind a captured scene, top first. */
export type CaptureBackdrop = readonly [string, string];

/**
 * Takes a picture of the scene as a PNG data URL. The 3D canvas is transparent (the page shows
 * through), so a picture needs a backdrop of its own.
 */
export function captureScene(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  backdrop: CaptureBackdrop,
): string {
  // Render now: the drawing buffer is only readable until the browser shows the frame.
  renderer.render(scene, camera);
  const source = renderer.domElement;
  const picture = document.createElement("canvas");
  picture.width = source.width;
  picture.height = source.height;
  const context = picture.getContext("2d");
  if (!context) return "";
  paintFrame(context, source, backdrop);
  return picture.toDataURL("image/png");
}

/** A picture to put behind the 3D scene, such as a frame of the camera. */
export type CaptureBehind = {
  image: CanvasImageSource;
  /** Size of the image in its own pixels. */
  width: number;
  height: number;
  /** Flip left and right, as a front camera is shown. */
  mirrored: boolean;
};

/**
 * Takes a picture of the scene laid over another picture, as a PNG data URL. The picture behind
 * fills the frame without stretching, the way the screen shows it.
 */
export function captureSceneOver(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  behind: CaptureBehind,
): string {
  renderer.render(scene, camera);
  const source = renderer.domElement;
  const picture = document.createElement("canvas");
  picture.width = source.width;
  picture.height = source.height;
  const context = picture.getContext("2d");
  if (!context) return "";
  const cut = coverSource(
    behind.width,
    behind.height,
    picture.width,
    picture.height,
  );
  if (cut) {
    context.save();
    if (behind.mirrored) {
      context.translate(picture.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(
      behind.image,
      cut.x,
      cut.y,
      cut.width,
      cut.height,
      0,
      0,
      picture.width,
      picture.height,
    );
    context.restore();
  }
  context.drawImage(source, 0, 0);
  return picture.toDataURL("image/png");
}

/** Fills the 2D canvas with the backdrop and lays the 3D canvas over it, scaled to fit. */
export function paintFrame(
  context: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  backdrop: CaptureBackdrop,
): void {
  const { width, height } = context.canvas;
  const fill = context.createLinearGradient(0, 0, 0, height);
  fill.addColorStop(0, backdrop[0]);
  fill.addColorStop(1, backdrop[1]);
  context.fillStyle = fill;
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
}

/** Video formats to record in, best first: MP4 plays everywhere, WebM is the fallback. */
const VIDEO_TYPES = [
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm",
];

/** Width of recorded videos in pixels; enough for a phone screen and quick to share. */
const VIDEO_WIDTH = 720;

export type FrameRecorder = {
  /** Call after each rendered frame to add it to the video. */
  addFrame: () => void;
  /** Ends the recording. @returns the video. */
  finish: () => Promise<Blob>;
};

/**
 * Starts recording the 3D canvas over a backdrop.
 * @returns null when this device cannot record video.
 */
export function startRecording(
  source: HTMLCanvasElement,
  backdrop: CaptureBackdrop,
): FrameRecorder | null {
  if (typeof MediaRecorder === "undefined") return null;
  const mimeType = VIDEO_TYPES.find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
  if (!mimeType) return null;
  // Video encoders want even sizes.
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  const scale = Math.min(1, VIDEO_WIDTH / source.width);
  const picture = document.createElement("canvas");
  picture.width = even(source.width * scale);
  picture.height = even(source.height * scale);
  const context = picture.getContext("2d");
  if (!context) return null;
  paintFrame(context, source, backdrop);

  const stream = picture.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 5_000_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.start();

  return {
    addFrame: () => paintFrame(context, source, backdrop),
    finish: () =>
      new Promise((resolve, reject) => {
        recorder.onstop = () => {
          for (const track of stream.getTracks()) track.stop();
          resolve(new Blob(chunks, { type: recorder.mimeType }));
        };
        recorder.onerror = () => reject(new Error("Recording failed"));
        recorder.stop();
      }),
  };
}

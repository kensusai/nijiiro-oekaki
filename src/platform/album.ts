import { type AlbumStore, createAlbumStore } from "../core/album";
import { createFileStore } from "./fileStore";

/** Longest side of the copy that is looked at in the app, in pixels. */
const VIEW_SIDE = 1600;
const THUMBNAIL_SIDE = 320;
const JPEG_QUALITY = 0.85;
/** How long a video may take to show its first picture before it goes without a thumbnail. */
const VIDEO_FRAME_TIMEOUT_MS = 4000;

let store: AlbumStore | null = null;

/** The album in the app's own storage. Nothing in it leaves the device (docs/adr/0011). */
export function openAlbum(): AlbumStore {
  store ??= createAlbumStore(createFileStore());
  return store;
}

/** Draws a picture no larger than `side` and returns it as a JPEG data URL. */
function shrink(
  source: CanvasImageSource,
  width: number,
  height: number,
  side: number,
): string {
  const scale = Math.min(1, side / Math.max(width, height, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas is not available on this device");
  // JPEG has no transparency; see-through parts become white, not black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

const loadImage = (dataUrl: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The picture could not be read"));
    image.src = dataUrl;
  });

/** A small picture from the middle of a video, or "" when the video will not show one. */
function videoThumbnail(video: Blob): Promise<string> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(video);
    const player = document.createElement("video");
    let done = false;
    const finish = (thumbnail: string) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      player.removeAttribute("src");
      player.load();
      URL.revokeObjectURL(url);
      resolve(thumbnail);
    };
    const timer = window.setTimeout(() => finish(""), VIDEO_FRAME_TIMEOUT_MS);
    player.muted = true;
    player.playsInline = true;
    player.preload = "auto";
    player.onloadeddata = () => {
      // Seeking makes the browser decode a picture even when the video never plays. The
      // middle is used because a recording can start with a frame or two of bare backdrop.
      // Some recordings (WebM) do not know their length; those use a point early on.
      player.currentTime = Number.isFinite(player.duration)
        ? player.duration / 2
        : 0.5;
    };
    player.onseeked = () => {
      try {
        finish(
          shrink(player, player.videoWidth, player.videoHeight, THUMBNAIL_SIDE),
        );
      } catch {
        finish("");
      }
    };
    player.onerror = () => finish("");
    player.src = url;
  });
}

/**
 * Keeps a copy of a photo (an image data URL) in the album.
 * @returns false when the copy could not be kept.
 */
export async function keepPhoto(dataUrl: string): Promise<boolean> {
  try {
    const image = await loadImage(dataUrl);
    const { naturalWidth: width, naturalHeight: height } = image;
    await openAlbum().add({
      kind: "photo",
      media: shrink(image, width, height, VIEW_SIDE),
      thumbnail: shrink(image, width, height, THUMBNAIL_SIDE),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Keeps a copy of a video in the album. `dataUrl` is the same video as a data URL.
 * @returns false when the copy could not be kept.
 */
export async function keepVideo(
  video: Blob,
  dataUrl: string,
): Promise<boolean> {
  try {
    await openAlbum().add({
      kind: "video",
      media: dataUrl,
      thumbnail: await videoThumbnail(video),
    });
    return true;
  } catch {
    return false;
  }
}

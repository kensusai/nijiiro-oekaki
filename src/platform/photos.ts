import { Capacitor, registerPlugin } from "@capacitor/core";

/** Implemented natively in android/app/src/main/java/.../GalleryPlugin.java. */
type GalleryPlugin = {
  saveImage: (options: { base64: string; name: string }) => Promise<void>;
  saveVideo: (options: {
    base64: string;
    name: string;
    mimeType: string;
  }) => Promise<void>;
};

const newName = () =>
  `nijiiro-${new Date().toISOString().replace(/[-:.TZ]/g, "")}`;

const download = (href: string, fileName: string) => {
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  link.click();
};

/**
 * Hands a file to the person in a browser. On phones the share sheet is offered, because it
 * has "save to photos"; a plain download would land in the files app. Where sharing files is
 * not possible (desktop browsers, or too long after the tap), the file is downloaded.
 * @returns false when the person closed the share sheet without choosing anything.
 */
async function giveInBrowser(file: Blob, fileName: string): Promise<boolean> {
  const shared = new File([file], fileName, { type: file.type });
  if (navigator.canShare?.({ files: [shared] })) {
    try {
      await navigator.share({ files: [shared] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return false;
      }
      // Anything else (for example, the tap was too long ago): fall through to a download.
    }
  }
  download(URL.createObjectURL(file), fileName);
  return true;
}

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * Saves a video where the device's photos app shows it. MP4 and WebM are accepted.
 * In a browser (the web version) the video is shared or downloaded instead.
 * @returns false when the video could not be saved.
 */
export async function saveVideo(video: Blob): Promise<boolean> {
  // The recorder reports types like "video/mp4;codecs=avc1"; storage wants the plain type.
  const mimeType = video.type.split(";")[0] ?? "";
  const extension =
    mimeType === "video/mp4" ? "mp4" : mimeType === "video/webm" ? "webm" : "";
  if (!extension) return false;
  const name = newName();
  try {
    if (!Capacitor.isNativePlatform()) {
      return await giveInBrowser(
        new Blob([video], { type: mimeType }),
        `${name}.${extension}`,
      );
    }
    const dataUrl = await toDataUrl(video);
    const gallery = registerPlugin<GalleryPlugin>("Gallery");
    await gallery.saveVideo({
      base64: dataUrl.slice(dataUrl.indexOf(",") + 1),
      name: `${name}.${extension}`,
      mimeType,
    });
    return true;
  } catch {
    return false;
  }
}

const PREFIX = "data:image/png;base64,";

/**
 * Saves a PNG (as a data URL) where the device's photos app shows it.
 * In a browser (the web version) the picture is shared or downloaded instead.
 * @returns false when the picture could not be saved.
 */
export async function savePhoto(dataUrl: string): Promise<boolean> {
  if (!dataUrl.startsWith(PREFIX)) return false;
  const name = newName();
  if (!Capacitor.isNativePlatform()) {
    try {
      const bytes = Uint8Array.from(atob(dataUrl.slice(PREFIX.length)), (c) =>
        c.charCodeAt(0),
      );
      const picture = new Blob([bytes], { type: "image/png" });
      return await giveInBrowser(picture, `${name}.png`);
    } catch {
      return false;
    }
  }
  try {
    const gallery = registerPlugin<GalleryPlugin>("Gallery");
    await gallery.saveImage({ base64: dataUrl.slice(PREFIX.length), name });
    return true;
  } catch {
    return false;
  }
}

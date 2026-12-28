import { Capacitor, registerPlugin } from "@capacitor/core";

/** Implemented natively in android/app/src/main/java/.../GalleryPlugin.java. */
type GalleryPlugin = {
  saveImage: (options: { base64: string; name: string }) => Promise<void>;
};

const PREFIX = "data:image/png;base64,";

/**
 * Saves a PNG (as a data URL) where the device's photos app shows it.
 * In a desktop browser, used during development, the picture is downloaded instead.
 * @returns false when the picture could not be saved.
 */
export async function savePhoto(dataUrl: string): Promise<boolean> {
  if (!dataUrl.startsWith(PREFIX)) return false;
  const name = `nijiiro-${new Date().toISOString().replace(/[-:.TZ]/g, "")}`;
  if (!Capacitor.isNativePlatform()) {
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${name}.png`;
    link.click();
    return true;
  }
  try {
    const gallery = registerPlugin<GalleryPlugin>("Gallery");
    await gallery.saveImage({ base64: dataUrl.slice(PREFIX.length), name });
    return true;
  } catch {
    return false;
  }
}

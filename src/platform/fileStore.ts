import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import type { FileStore } from "../core/artworkStore";

/**
 * The app's private storage on a device. It survives app restarts and updates, and nothing
 * leaves the device.
 */
function createDeviceFileStore(): FileStore {
  const directory = Directory.Data;
  // The plugin rejects for "not found" as well as for real failures; reads treat both as absent.
  return {
    read: async (path) => {
      try {
        const result = await Filesystem.readFile({
          path,
          directory,
          encoding: Encoding.UTF8,
        });
        return typeof result.data === "string"
          ? result.data
          : await result.data.text();
      } catch {
        return null;
      }
    },
    write: async (path, text) => {
      await Filesystem.writeFile({
        path,
        directory,
        data: text,
        encoding: Encoding.UTF8,
        recursive: true,
      });
    },
    remove: async (path) => {
      try {
        const info = await Filesystem.stat({ path, directory });
        if (info.type === "directory") {
          await Filesystem.rmdir({ path, directory, recursive: true });
        } else {
          await Filesystem.deleteFile({ path, directory });
        }
      } catch {
        // Already gone.
      }
    },
    list: async (folder) => {
      try {
        const result = await Filesystem.readdir({ path: folder, directory });
        return result.files.map((file) => file.name);
      } catch {
        return [];
      }
    },
  };
}

/** Browser storage, used only when developing on a computer. Small, but enough to try things. */
function createBrowserFileStore(): FileStore {
  const prefix = "nijiiro:";
  const keys = () =>
    Array.from(
      { length: localStorage.length },
      (_, index) => localStorage.key(index) ?? "",
    )
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length));
  return {
    read: async (path) => localStorage.getItem(prefix + path),
    write: async (path, text) => {
      localStorage.setItem(prefix + path, text);
    },
    remove: async (path) => {
      for (const key of keys()) {
        if (key === path || key.startsWith(`${path}/`))
          localStorage.removeItem(prefix + key);
      }
    },
    list: async (folder) => {
      const names = new Set<string>();
      for (const key of keys()) {
        if (key.startsWith(`${folder}/`)) {
          names.add(key.slice(folder.length + 1).split("/")[0] as string);
        }
      }
      return [...names];
    },
  };
}

export function createFileStore(): FileStore {
  return Capacitor.isNativePlatform()
    ? createDeviceFileStore()
    : createBrowserFileStore();
}

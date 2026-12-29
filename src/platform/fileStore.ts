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

/** True for `path` itself and for everything inside it when it is a folder. */
const isAtOrUnder = (key: string, path: string) =>
  key === path || key.startsWith(`${path}/`);

/** The names directly inside `folder`, given every stored path. */
function namesIn(folder: string, paths: string[]): string[] {
  const names = new Set<string>();
  for (const path of paths) {
    if (path.startsWith(`${folder}/`)) {
      names.add(path.slice(folder.length + 1).split("/")[0] as string);
    }
  }
  return [...names];
}

const DATABASE = "nijiiro-oekaki";
const FILES = "files";

/**
 * Storage for the web version: one IndexedDB store that maps a path to its text. It holds far
 * more than localStorage, which a handful of drawings would fill.
 */
function createIndexedDbFileStore(): FileStore {
  let opening: Promise<IDBDatabase> | null = null;
  const open = () => {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(FILES);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return opening;
  };
  /** Runs one request in its own transaction and resolves with its result. */
  const run = async <T>(
    mode: IDBTransactionMode,
    request: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const database = await open();
    return new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(FILES, mode);
      const pending = request(transaction.objectStore(FILES));
      transaction.oncomplete = () => resolve(pending.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  };
  const paths = async () =>
    (await run("readonly", (store) => store.getAllKeys())).map(String);

  return {
    read: async (path) => {
      const text = await run<unknown>("readonly", (store) => store.get(path));
      return typeof text === "string" ? text : null;
    },
    write: async (path, text) => {
      await run("readwrite", (store) => store.put(text, path));
    },
    remove: async (path) => {
      const doomed = (await paths()).filter((key) => isAtOrUnder(key, path));
      if (doomed.length === 0) return;
      const database = await open();
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(FILES, "readwrite");
        for (const key of doomed) transaction.objectStore(FILES).delete(key);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    },
    list: async (folder) => namesIn(folder, await paths()),
  };
}

/** A last resort for browsers without IndexedDB. Small: only a few drawings fit. */
function createLocalStorageFileStore(): FileStore {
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
        if (isAtOrUnder(key, path)) localStorage.removeItem(prefix + key);
      }
    },
    list: async (folder) => namesIn(folder, keys()),
  };
}

/** Storage in a browser: the web version, and development on a computer. */
function createBrowserFileStore(): FileStore {
  if (typeof indexedDB === "undefined") return createLocalStorageFileStore();
  // Ask the browser not to clear this site's data when space runs short. It may say no.
  void navigator.storage?.persist?.().catch(() => false);
  return createIndexedDbFileStore();
}

export function createFileStore(): FileStore {
  return Capacitor.isNativePlatform()
    ? createDeviceFileStore()
    : createBrowserFileStore();
}

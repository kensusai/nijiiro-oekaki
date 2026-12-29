import { Capacitor } from "@capacitor/core";

/**
 * Sets up what only the web version needs: a service worker that keeps a copy of the app, so
 * it opens without a connection after the first visit. Does nothing inside the Android / iOS
 * apps, or while developing (where a stored copy would hide changes).
 */
export function startWebApp(): void {
  if (Capacitor.isNativePlatform() || !import.meta.env.PROD) return;
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Without it the app still works; it just needs a connection to open.
    });
  });
}

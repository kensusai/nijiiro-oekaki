import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build also loads from the Capacitor WebView.
  base: "./",
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
  },
});

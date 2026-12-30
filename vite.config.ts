import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative Pfade, damit die App auch in einem Unterordner eines Webspace läuft.
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Eine neue Version gilt erst nach dem Schließen der App, nie mitten im Training.
      registerType: "prompt",
      injectRegister: "script-defer",
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Trainingsplan",
        short_name: "Training",
        description: "Trainingspläne berechnen und Trainings eintragen",
        lang: "de",
        display: "standalone",
        start_url: ".",
        scope: ".",
        theme_color: "#0b5d57",
        background_color: "#f4f6f5",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  test: { include: ["src/**/*.test.ts"] },
});

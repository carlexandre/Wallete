import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        name: "Wallete • Finanças pessoais",
        short_name: "Wallete",
        lang: "pt-BR",
        scope: "/",
        start_url: "/",
        display: "standalone",
        background_color: "#0b0d15",
        theme_color: "#0b0d15",
        icons: [192, 512].map((n) => ({
          src: "/icon-" + n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
          purpose: "any maskable",
        })),
        shortcuts: [{ name: "Revisar compra", url: "/?revisar=1" }],
      },
      workbox: {
        importScripts: ["/push-worker.js"],
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "/index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});

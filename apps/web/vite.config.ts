import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function preserveHallmarkStamp(): Plugin {
  return {
    name: "preserve-hallmark-stamp",
    generateBundle(_options, bundle) {
      const firstLine = fs.readFileSync(path.resolve(__dirname, "src/styles/app.css"), "utf8").split(/\r?\n/, 1)[0]?.trim();
      if (!firstLine || !firstLine.startsWith("/* Hallmark")) return;
      for (const asset of Object.values(bundle)) {
        if (asset.type === "asset" && asset.fileName.endsWith(".css") && typeof asset.source === "string") {
          if (!asset.source.startsWith("/* Hallmark")) {
            asset.source = firstLine + "\n" + asset.source;
          }
        }
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), preserveHallmarkStamp()],
  resolve: {
    alias: {
      "@pulsedesk/shared": path.resolve(__dirname, "../../packages/shared/src/index.ts"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
  },
});

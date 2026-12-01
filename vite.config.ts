/// <reference types="vitest/config" />
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultClientConditions, defineConfig, type Plugin } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

// @tilawa/core points onnxruntime-web at the WASM runtime it hosts (tilawa.dev/v2/runtime/ort/<version>/,
// version-matched and cached). The extern-wasm condition (as in Tilawa's own web/frontend) keeps the runtime out
// of our bundle; this plugin drops any copy that still slips in, since it would exceed Cloudflare's 25 MiB limit.
const dropOrtWasm = (): Plugin => ({
  name: "drop-ort-wasm",
  apply: "build",
  generateBundle(_, bundle) {
    for (const name of Object.keys(bundle)) if (/ort-wasm.*\.(wasm|mjs)$/.test(name)) delete bundle[name];
  },
});

export default defineConfig({
  plugins: [dropOrtWasm()],
  resolve: { conditions: ["onnxruntime-web-use-extern-wasm", ...defaultClientConditions] },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: { main: path.join(root, "index.html"), spike: path.join(root, "spike.html") },
    },
  },
  test: { environment: "jsdom", include: ["test/**/*.test.ts"] },
});

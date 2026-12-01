/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";

// @tilawa/core points onnxruntime-web at the WASM runtime it hosts (tilawa.dev/v2/runtime/ort/<version>/,
// version-matched and cached), so the 28 MB copy Vite finds inside onnxruntime-web is never fetched. Leave it
// out: it would only bloat the deploy and exceeds Cloudflare Pages' 25 MiB per-file limit.
const dropOrtWasm = (): Plugin => ({
  name: "drop-ort-wasm",
  apply: "build",
  generateBundle(_, bundle) {
    for (const name of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(name)) delete bundle[name];
  },
});

export default defineConfig({
  plugins: [dropOrtWasm()],
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
  test: { environment: "jsdom", include: ["test/**/*.test.ts"] },
});

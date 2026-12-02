/// <reference types="vitest/config" />
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultClientConditions, defineConfig, type Plugin } from "vite";
import { annotate } from "./src/phonemes";

const root = path.dirname(fileURLToPath(import.meta.url));

/** The commit this build comes from (feedback links say which one; "-dirty" with local changes), or "dev" without git. */
function build(): string {
  try {
    return execSync("git describe --always --dirty", { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "dev";
  } catch {
    return "dev";
  }
}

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

// Tilawati: the sounds Tilawa expects for each word (its reference, ref-v3, MIT: Tanzil text phonemized with
// quran-transcript), one ayah per line, "surah:ayah<TAB>sounds" with words split by "|". The harakat warnings compare
// what the model's early layer heard with them (src/harakat.ts). ~800 KB, ~220 KB gzipped, fetched when needed.
const phonemes = (): Plugin => {
  const text = () => {
    const ref = JSON.parse(readFileSync(path.join(root, "node_modules/@tilawa/core/assets/ref-v3.json"), "utf8")) as { ayahs: { s: number; a: number; w: string[]; p: string }[] };
    return ref.ayahs.map((x) => {
      const words = x.p.split("|");
      return `${x.s}:${x.a}\t${words.map((p, i) => annotate(x.w[i], p, i === words.length - 1)).join("|")}`;
    }).join("\n") + "\n";
  };
  return {
    name: "tilawati-phonemes",
    configureServer(server) {
      server.middlewares.use("/phonemes.txt", (_req, res) => {
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(text());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "phonemes.txt", source: text() });
    },
  };
};

export default defineConfig({
  plugins: [dropOrtWasm(), phonemes()],
  define: { __BUILD__: JSON.stringify(build()) },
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

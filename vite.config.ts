/// <reference types="vitest/config" />
import { execSync } from "node:child_process";
import { cpSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultClientConditions, defineConfig, type Plugin } from "vite";
import { DEFAULT_ASSET_BASE } from "./src/asset-base";
import { annotate } from "./src/phonemes";

const root = path.dirname(fileURLToPath(import.meta.url));

// Three mushafs (src/riwayah.ts): the app's public folder is public/ (Hafs, as always) with warsh/data/ under warsh/
// and qalun/data/ under qalun/ (their files, from riwayat), put together in .app-public/. The test bench (tilawati-v2, VITE_RIWAYAH=warsh) opens
// on Warsh, installs under its own name, and carries the project page at /site/ (its staging).
const BENCH = process.env.VITE_RIWAYAH === "warsh";
function appPublic(): string {
  const dir = path.join(root, ".app-public");
  if (process.env.VITEST) return dir; // the tests import this file: no copying under a running dev server
  rmSync(dir, { recursive: true, force: true });
  cpSync(path.join(root, "public"), dir, { recursive: true });
  cpSync(path.join(root, "warsh/data"), path.join(dir, "warsh"), { recursive: true });
  cpSync(path.join(root, "qalun/data"), path.join(dir, "qalun"), { recursive: true });
  if (BENCH) {
    const manifest = JSON.parse(readFileSync(path.join(dir, "manifest.webmanifest"), "utf8"));
    Object.assign(manifest, { name: "تلاوتي ٢ (تجريبي)", short_name: "تلاوتي ٢", description: "تلاوتي بحفص وورش وقالون: نسخة التجربة." });
    writeFileSync(path.join(dir, "manifest.webmanifest"), JSON.stringify(manifest, null, 2));
    // The project page's staging copy, at /site/ behind the same Access: its «open the app» goes to the bench.
    cpSync(path.join(root, "site"), path.join(dir, "site"), { recursive: true });
    const page = path.join(dir, "site/index.html");
    writeFileSync(page, readFileSync(page, "utf8").replaceAll("https://tilawati.anisberejebzaytouna.workers.dev", "/"));
  }
  return dir;
}

/** The commit this build comes from (feedback links say which one; "-dirty" with local changes), or "dev" without git. */
function build(): string {
  try {
    return execSync("git describe --always --dirty", { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "dev";
  } catch {
    return "dev";
  }
}

// @tilawa/core points onnxruntime-web at the WASM runtime under the asset base (<base>runtime/ort/<version>/,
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
// Warsh's, from our reference, is /warsh/phonemes.txt.
const REFS = {
  "phonemes.txt": "node_modules/@tilawa/core/assets/ref-v3.json",
  "warsh/phonemes.txt": "warsh/data/reference-warsh.json",
  "qalun/phonemes.txt": "qalun/data/reference-qalun.json",
};
const phonemes = (): Plugin => {
  const text = (refPath: string) => {
    const ref = JSON.parse(readFileSync(path.join(root, refPath), "utf8")) as { ayahs: { s: number; a: number; w: string[]; p: string }[] };
    return ref.ayahs.map((x) => {
      const words = x.p.split("|");
      return `${x.s}:${x.a}\t${words.map((p, i) => annotate(x.w[i], p, i === words.length - 1)).join("|")}`;
    }).join("\n") + "\n";
  };
  return {
    name: "tilawati-phonemes",
    configureServer(server) {
      for (const [file, ref] of Object.entries(REFS))
        server.middlewares.use("/" + file, (_req, res) => {
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end(text(ref));
        });
    },
    generateBundle() {
      for (const [file, ref] of Object.entries(REFS)) this.emitFile({ type: "asset", fileName: file, source: text(ref) });
    },
  };
};

// Tilawati: the service worker (src/sw.js), written after the build with the build's version and the list of its
// files, so the app opens and works offline once it has been loaded (see the comment at the top of sw.js).
export const SW_NAME = "tilawati-sw.js";
/** Tilawa's ONNX runtime, as @tilawa/core loads it: `<asset base>runtime/ort/<onnxruntime-web version>/`. */
export const RUNTIME_FILES = ["ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"];
export function runtimeBase(assetBase: string): string {
  const core = realpathSync(path.join(root, "node_modules/@tilawa/core"));
  const ort = JSON.parse(readFileSync(path.join(core, "../../onnxruntime-web/package.json"), "utf8")) as { version: string };
  return `${assetBase}runtime/ort/${ort.version}/`;
}
export function swSource(version: string, files: string[], runtime: string): string {
  const head = { VERSION: version, FILES: files, RUNTIME_BASE: runtime, RUNTIME_FILES };
  return Object.entries(head).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};\n`).join("") + readFileSync(path.join(root, "src/sw.js"), "utf8");
}
/** Every file of the build, as the app asks for it: "/" and "/index.html", not the spike page or the worker itself,
 * nor Warsh's and Qalun's files (kept when first opened, sw.js), nor the 1405 print's page fonts (/qcf/, the bench's
 * experiment: kept as each page is shown), nor the bench's copy of the project page. */
export function swFiles(paths: string[]): string[] {
  const files = paths
    .map((p) => "/" + p.split(path.sep).join("/"))
    .filter((f) => f !== "/" + SW_NAME && f !== "/spike.html" && !f.endsWith(".map") && !/^\/(warsh|qalun|site|qcf)\//.test(f));
  return ["/", ...files.sort()];
}
const serviceWorker = (): Plugin => {
  let outDir = "";
  let assetBase = DEFAULT_ASSET_BASE; // as main.ts: VITE_TILAWA_ASSET_BASE, else our copy of Tilawa's files
  return {
    name: "tilawati-sw",
    apply: "build",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
      if (c.env.VITE_TILAWA_ASSET_BASE) assetBase = c.env.VITE_TILAWA_ASSET_BASE;
    },
    closeBundle() {
      const files = (readdirSync(outDir, { recursive: true }) as string[]).filter((f) => statSync(path.join(outDir, f)).isFile());
      writeFileSync(path.join(outDir, SW_NAME), swSource(build(), swFiles(files), runtimeBase(assetBase)));
    },
  };
};

export default defineConfig({
  plugins: [dropOrtWasm(), phonemes(), serviceWorker()],
  publicDir: appPublic(),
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

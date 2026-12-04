/// <reference types="vitest/config" />
import { execSync } from "node:child_process";
import { cpSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultClientConditions, defineConfig, type Plugin } from "vite";
import { annotate } from "./src/phonemes";

const root = path.dirname(fileURLToPath(import.meta.url));

// Tilawati v2 · Warsh (experimental): VITE_RIWAYAH=warsh builds the same app on Warsh's files (warsh/README.md). Its
// public folder is public/ with warsh/data/ laid over it (same names: quran.json, mushaf.json…), in .warsh-public/.
const WARSH = process.env.VITE_RIWAYAH === "warsh";
function warshPublic(): string {
  const dir = path.join(root, ".warsh-public");
  rmSync(dir, { recursive: true, force: true });
  cpSync(path.join(root, "public"), dir, { recursive: true });
  cpSync(path.join(root, "warsh/data"), dir, { recursive: true });
  const manifest = JSON.parse(readFileSync(path.join(dir, "manifest.webmanifest"), "utf8"));
  Object.assign(manifest, { name: "تلاوتي ٢ · ورش (تجريبي)", short_name: "تلاوتي ورش", description: "تلاوتي برواية ورش عن نافع من طريق الأزرق: تجريبي." });
  writeFileSync(path.join(dir, "manifest.webmanifest"), JSON.stringify(manifest, null, 2));
  return dir;
}
// The Warsh build's page: its name, a line saying it is experimental, the Quran font for the text outside the
// mushaf, and the credits of its text and reference.
const warshPage = (): Plugin => ({
  name: "tilawati-warsh-page",
  transformIndexHtml(html, ctx) {
    if (!ctx.filename.endsWith(`${path.sep}index.html`)) return html; // not spike.html
    const swap = (from: RegExp, to: string) => {
      if (!from.test(html)) throw new Error(`warsh page: ${from} not found in index.html`);
      html = html.replace(from, to);
    };
    swap(/<title>[^<]*<\/title>/, "<title>تلاوتي ٢ · ورش (تجريبي)</title>");
    swap(/<p class="tagline-sub"[^>]*>[^<]*<\/p>/, "<p class=\"tagline-sub\">برواية ورش عن نافع من طريق الأزرق · نسخة تجريبية: قواعدها مسودة يراجعها الشيوخ</p>");
    swap(/<\/head>/, `<style>@font-face { font-family: "Scheherazade New"; font-display: swap; src: url(/fonts/scheherazade-new-regular.woff2) format("woff2"); }
      :root { --quran: "Scheherazade New", serif; }</style></head>`);
    swap(/(<p class="about-links">)/, `<p class="about-links">نص رواية ورش من مجمع الملك فهد لطباعة المصحف الشريف، ونطقها من مشروع <a href="https://github.com/bachkoutou/riwayat" target="_blank" rel="noopener">روايات</a> (مسودة يراجعها الشيوخ). خط «شهرزاد» من SIL (OFL).</p>$1`);
    return html;
  },
});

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
    const refPath = WARSH ? "warsh/data/reference-warsh.json" : "node_modules/@tilawa/core/assets/ref-v3.json";
    const ref = JSON.parse(readFileSync(path.join(root, refPath), "utf8")) as { ayahs: { s: number; a: number; w: string[]; p: string }[] };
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
/** Every file of the build, as the app asks for it: "/" and "/index.html", not the spike page or the worker itself. */
export function swFiles(paths: string[]): string[] {
  const files = paths.map((p) => "/" + p.split(path.sep).join("/")).filter((f) => f !== "/" + SW_NAME && f !== "/spike.html" && !f.endsWith(".map"));
  return ["/", ...files.sort()];
}
const serviceWorker = (): Plugin => {
  let outDir = "";
  let assetBase = "https://tilawa.dev/v2/"; // as main.ts: VITE_TILAWA_ASSET_BASE, else tilawa.dev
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
  plugins: [dropOrtWasm(), phonemes(), serviceWorker(), ...(WARSH ? [warshPage()] : [])],
  ...(WARSH ? { publicDir: warshPublic() } : {}),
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

import type { CapacitorConfig } from "@capacitor/cli";

// Tilawati as an iPhone app: docs/superpowers/specs/2026-12-04-ios-app-design.md. The web build (dist/) inside a
// native app; build it with `vite build`, then `cap sync ios`.
const config: CapacitorConfig = {
  appId: "io.github.bachkoutou.tilawati",
  appName: "تلاوتي",
  webDir: "dist",
  backgroundColor: "#06332a",
  ios: {
    contentInset: "never", // the page handles the notch itself (env(safe-area-inset-*))
    backgroundColor: "#06332a",
  },
};

export default config;

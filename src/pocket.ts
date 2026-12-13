import { t } from "./tilawa-demo/i18n";

export interface Pocket {
  /** `swallow` (default): the click a finger's exit leaves behind is swallowed; the app leaving it (false) has none. */
  exit(swallow?: boolean): void;
}

const DOUBLE_TAP_MS = 350;
const LONG_PRESS_MS = 1000;

/**
 * Pocket mode: a pure black layer over everything (on an OLED iPhone, black pixels are off). Single taps
 * do nothing, so a pocket can't end it; a double tap or a one-second press does.
 */
export function enterPocket(root: HTMLElement, { onExit }: { onExit: () => void }): Pocket {
  const layer = document.createElement("div");
  layer.dataset.pocket = "";
  layer.setAttribute("role", "button");
  layer.setAttribute("aria-label", t("Pocket mode. Double-tap to exit.", "وضع الجيب. اضغط مرتين للخروج.", "Mode poche. Touchez deux fois pour sortir."));
  Object.assign(layer.style, {
    position: "fixed",
    inset: "0",
    background: "#000",
    zIndex: "2147483647",
    touchAction: "none",
    cursor: "none",
  });

  let lastTap = -Infinity;
  let press: ReturnType<typeof setTimeout> | undefined;
  let done = false;

  const exit = (swallowNext = true) => {
    if (done) return;
    done = true;
    clearTimeout(press);
    // The finger lifting off (long press) or the click after the second tap would land on whatever sits under
    // the layer, such as Stop: swallow it.
    if (swallowNext) {
      const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
      document.addEventListener("click", swallow, true);
      setTimeout(() => document.removeEventListener("click", swallow, true), 600);
    }
    layer.remove();
    onExit();
  };

  layer.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    clearTimeout(press);
    press = setTimeout(exit, LONG_PRESS_MS);
  });
  layer.addEventListener("pointerup", () => {
    clearTimeout(press);
    const now = Date.now();
    if (now - lastTap <= DOUBLE_TAP_MS) exit();
    else lastTap = now;
  });
  layer.addEventListener("pointercancel", () => clearTimeout(press));
  layer.addEventListener("contextmenu", (e) => e.preventDefault());

  root.append(layer);
  return { exit };
}

export type WakeStatus = "pending" | "held" | "lost" | "refused" | "unsupported" | "released";

export interface Awake {
  status(): WakeStatus;
  release(): void;
}

/**
 * Keeps the screen from auto-locking (iOS stops the microphone when it locks). iOS drops the lock whenever
 * the page is hidden, so it is asked for again each time the page becomes visible, until released.
 */
export function keepAwake(onChange?: (status: WakeStatus) => void): Awake {
  const api = (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock;
  let status: WakeStatus = api ? "pending" : "unsupported";
  let sentinel: WakeLockSentinel | null = null;
  let released = false;
  let asking = false;

  const set = (s: WakeStatus) => {
    status = s;
    onChange?.(s);
  };

  const request = async () => {
    if (!api || released || asking || (sentinel && !sentinel.released)) return;
    asking = true;
    try {
      const s = await api.request("screen");
      if (released) return void s.release().catch(() => {});
      sentinel = s;
      s.addEventListener?.("release", () => {
        if (!released) set("lost");
      });
      set("held");
    } catch {
      set("refused");
    } finally {
      asking = false;
    }
  };

  const onVisible = () => {
    if (document.visibilityState === "visible") void request();
  };

  if (api) {
    document.addEventListener("visibilitychange", onVisible);
    void request();
  }

  return {
    status: () => status,
    release() {
      if (released) return;
      released = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => {});
      sentinel = null;
      if (status !== "unsupported") set("released");
    },
  };
}

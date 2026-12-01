export interface WordAt {
  surah: number;
  ayah: number;
  /** 0-based word in the ayah. */
  word: number;
}
export interface AyahAt {
  surah: number;
  ayah: number;
}

export interface RetryGate {
  /** A confirmed mistake. */
  mistake(id: string, at: WordAt): void;
  /** A mistake taken back by the engine (self-correction). */
  resolved(id: string): void;
  /** A locked position. */
  position(at: WordAt): void;
  /** The ayah waiting to be recited again, if any. */
  target(): AyahAt | null;
  reset(): void;
}

/** Up to this word (0-based) counts as starting the ayah: the tracker can lock a word late. */
const START_WORDS = 1;

const cmp = (a: AyahAt, b: AyahAt) => a.surah - b.surah || a.ayah - b.ayah;

/**
 * "Beep, then wait for a retry": after a mistake the ayah must be recited again from its start, and finished
 * without a new mistake, before the gate clears. Carrying on without going back beeps a reminder at each new
 * ayah. Sits on the engine's position events, so the microphone never restarts (iOS would need a tap).
 */
export function createRetryGate(o: { onBeep(kind: "mistake" | "reminder"): void; onChange(target: AyahAt | null): void }): RetryGate {
  let target: AyahAt | null = null;
  let ids = new Set<string>();
  let restarted = false;
  let lastAyah: AyahAt | null = null;

  const clear = () => {
    target = null;
    ids = new Set();
    restarted = false;
    o.onChange(null);
  };

  return {
    mistake(id, at) {
      const ayah = { surah: at.surah, ayah: at.ayah };
      o.onBeep("mistake");
      ids.add(id);
      if (!target || cmp(ayah, target) < 0) {
        target = ayah;
        o.onChange(target);
      }
      if (cmp(ayah, target) === 0) restarted = false;
      // Confirmation can come after the reciter has entered the next ayah: that ayah is not a new one to remind on.
      if (!lastAyah || cmp(ayah, lastAyah) > 0) lastAyah = ayah;
    },
    resolved(id) {
      if (!ids.delete(id)) return;
      if (ids.size === 0) clear();
    },
    position(at) {
      const ayah = { surah: at.surah, ayah: at.ayah };
      const moved = !lastAyah || cmp(ayah, lastAyah) !== 0;
      lastAyah = ayah;
      if (!target) return;
      const c = cmp(ayah, target);
      if (c < 0 || (c === 0 && at.word <= START_WORDS)) restarted = true;
      else if (c > 0) {
        if (restarted) clear();
        else if (moved) o.onBeep("reminder");
      }
    },
    target: () => target,
    reset() {
      target = null;
      ids = new Set();
      restarted = false;
      lastAyah = null;
    },
  };
}

/**
 * The mistakes a take keeps, for the session. A mistake stays once it has been reported (and beeped), even when the
 * reciter goes back and corrects it: it was still a mistake, worth a look later. Only the engine taking back a call it
 * wasn't sure of (uncertain) removes one. Erasing (clear) forgets everything so far, for good: later news about those
 * mistakes is ignored.
 */

export interface WordAt {
  surah: number;
  ayah: number;
  /** 1-based reference word, as Tilawa reports it. */
  word: number;
}

export interface Logged {
  id: string;
  errorClass: string;
  location: WordAt;
}

const same = (a: WordAt, b: WordAt) => a.surah === b.surah && a.ayah === b.ayah && a.word === b.word;

export class MistakeLog {
  private readonly kept = new Map<string, Logged>();
  private readonly cleared = new Set<string>();

  /** A mistake reported (suspected or confirmed), or reported again on another word. False if it was erased. */
  note(id: string, errorClass: string, location: WordAt): boolean {
    if (this.cleared.has(id)) return false;
    this.kept.set(id, { id, errorClass, location: { surah: location.surah, ayah: location.ayah, word: location.word } });
    return true;
  }

  /** The reciter corrected it: it stays. */
  corrected(_id: string): void {}

  /** The engine wasn't sure after all: it goes. Returns what it was, if kept. */
  unsure(id: string): Logged | null {
    const m = this.kept.get(id) ?? null;
    this.kept.delete(id);
    return m;
  }

  /** Erases every mistake so far. Returns them. */
  clear(): Logged[] {
    const all = this.list();
    for (const m of all) this.cleared.add(m.id);
    this.kept.clear();
    return all;
  }

  isCleared(id: string): boolean {
    return this.cleared.has(id);
  }

  /** Whether a kept mistake other than `except` sits on this word. */
  onWord(w: WordAt, except: string): boolean {
    for (const m of this.kept.values()) if (m.id !== except && same(m.location, w)) return true;
    return false;
  }

  get(id: string): Logged | undefined {
    return this.kept.get(id);
  }

  /** In the order first reported. */
  list(): Logged[] {
    return [...this.kept.values()];
  }
}

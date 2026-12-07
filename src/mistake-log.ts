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
  /** The model's sounds: what the word should have been, and what was heard instead (when the engine says). */
  expected?: string;
  heard?: string;
  /** For a Hafs reading: the rule that makes the difference. */
  rule?: string;
}

export class MistakeLog {
  private readonly kept = new Map<string, Logged>();
  private readonly cleared = new Set<string>();

  /** A mistake reported (suspected or confirmed), or reported again on another word. False if it was erased. */
  note(id: string, errorClass: string, location: WordAt, said: { expected?: string; heard?: string; rule?: string } = {}): boolean {
    if (this.cleared.has(id)) return false;
    const before = this.kept.get(id);
    this.kept.set(id, {
      // What an earlier report heard stays when this one doesn't say.
      ...(before?.expected ? { expected: before.expected } : {}), ...(before?.heard ? { heard: before.heard } : {}), ...(before?.rule ? { rule: before.rule } : {}),
      id, errorClass, location: { surah: location.surah, ayah: location.ayah, word: location.word },
      ...(said.expected ? { expected: said.expected } : {}), ...(said.heard ? { heard: said.heard } : {}), ...(said.rule ? { rule: said.rule } : {}),
    });
    return true;
  }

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

  /** In the order first reported. */
  list(): Logged[] {
    return [...this.kept.values()];
  }
}

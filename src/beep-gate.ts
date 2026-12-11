/**
 * Tilawati: when a mistake beeps (the user's decision, 2026-12-11). The red shows as soon as a mistake is suspected,
 * but the beep waits until it is sure: confirmed, or still standing after SURE_MS. A mistake the engine takes back
 * as unsure before then never beeps (it used to: the red gone, the beep heard). Once per mistake.
 */
export const SURE_MS = 1500;

export class BeepGate {
  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly done = new Set<string>();

  constructor(private readonly beep: (id: string) => void) {}

  suspected(id: string): void {
    if (this.done.has(id) || this.waiting.has(id)) return;
    this.waiting.set(id, setTimeout(() => this.fire(id), SURE_MS));
  }

  confirmed(id: string): void {
    if (!this.done.has(id)) this.fire(id);
  }

  takenBack(id: string): void {
    clearTimeout(this.waiting.get(id));
    this.waiting.delete(id);
  }

  /** The take is over: nothing waiting beeps after it. */
  clear(): void {
    for (const t of this.waiting.values()) clearTimeout(t);
    this.waiting.clear();
  }

  private fire(id: string) {
    this.takenBack(id);
    this.done.add(id);
    this.beep(id);
  }
}

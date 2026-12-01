export interface BeepOptions {
  /** 0 to 1. 0 plays nothing. */
  volume: number;
  /** Hz. Default 880 (A5): clear, and away from the voice's fundamental. */
  frequency?: number;
  /** Seconds. Default 0.18. */
  duration?: number;
  /** Default "square": at the same level it sounds far louder than a sine, which matters on an iPhone while the
   * microphone is open (iOS plays at a lower level then). */
  wave?: OscillatorType;
}

const ATTACK = 0.01;
const RELEASE = 0.03;

/**
 * A short tone on an existing AudioContext. On iOS the context must have been created or resumed inside a user's
 * tap. Never throws: a missed beep must not stop the recitation.
 */
export function beep(ctx: AudioContext, { volume, frequency = 880, duration = 0.18, wave = "square" }: BeepOptions): void {
  const peak = Math.max(0, Math.min(1, volume));
  if (peak === 0) return;
  try {
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + ATTACK);
    gain.gain.setValueAtTime(peak, t + duration - RELEASE);
    gain.gain.linearRampToValueAtTime(0, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  } catch {
    // The context is closed or the platform refused: skip this beep.
  }
}

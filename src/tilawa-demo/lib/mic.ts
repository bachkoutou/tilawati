import type { PreparedMicrophone } from "@tilawa/core/web";

/**
 * `prepareMicrophone()` from @tilawa/core/web, available before the SDK chunk loads. Call it synchronously in the
 * Start tap: iOS Safari only runs audio created or resumed inside the gesture, and the first download can take long
 * enough to lose it. Null without a microphone API; `listen()` then reports why. Same constraints as the SDK.
 */
export function prepareMic(after?: Promise<unknown>): PreparedMicrophone | null {
  if (typeof AudioContext === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return null; // too many contexts open (iOS): listen() opens its own
  }
  void context.resume().catch(() => {});
  // Tilawati: `after`: the microphone is asked for once the take before has let its own go (if it never does, the
  // stream is never asked for). On iOS, a stream opened
  // while the old one is still live goes silent when the old one stops, and stays so until the app is reopened.
  // Only the context needs the tap; the stream doesn't.
  const ask = () =>
    navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  // Once the old capture is gone, iOS may have interrupted the new context (made while it was live): resume it again.
  const stream = after
    ? after.then(() => {
        if (context.state !== "running") void context.resume().catch(() => {});
        return ask();
      })
    : ask();
  stream.catch(() => {});
  let released = false;
  return {
    context,
    stream,
    release() {
      if (released) return;
      released = true;
      void stream.then((s) => s.getTracks().forEach((t) => t.stop()), () => {});
      void context.close().catch(() => {});
    },
  };
}

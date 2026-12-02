import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareMic } from "../src/tilawa-demo/lib/mic";

class FakeContext {
  state = "running";
  resumed = 0;
  resume() { this.resumed++; this.state = "running"; return Promise.resolve(); }
  close() { this.state = "closed"; return Promise.resolve(); }
}

describe("prepareMic", () => {
  const gum = vi.fn(() => Promise.resolve({ getTracks: () => [] } as unknown as MediaStream));
  vi.stubGlobal("AudioContext", FakeContext);
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: gum }, configurable: true });
  afterEach(() => gum.mockClear());

  it("asks for the microphone at once, in the tap", () => {
    prepareMic();
    expect(gum).toHaveBeenCalledTimes(1);
  });

  it("with a take before, asks only once that take has let its microphone go, and resumes an interrupted context", async () => {
    let free!: () => void;
    const prepared = prepareMic(new Promise<void>((r) => (free = r)))!;
    const ctx = prepared.context as unknown as FakeContext;
    await Promise.resolve();
    expect(gum).not.toHaveBeenCalled();
    ctx.state = "interrupted"; // iOS, as the old capture stops
    free();
    await prepared.stream;
    expect(gum).toHaveBeenCalledTimes(1);
    expect(ctx.state).toBe("running");
  });

  it("never asks if the take before never lets go, and can still be released", async () => {
    const prepared = prepareMic(new Promise<void>(() => {}))!;
    prepared.release();
    await Promise.resolve();
    expect(gum).not.toHaveBeenCalled();
    expect((prepared.context as unknown as FakeContext).state).toBe("closed");
  });

  it("is null, not a throw, when no more audio contexts can be opened (iOS)", () => {
    vi.stubGlobal("AudioContext", class { constructor() { throw new Error("too many"); } });
    expect(prepareMic()).toBeNull();
    expect(gum).not.toHaveBeenCalled();
    vi.stubGlobal("AudioContext", FakeContext);
  });
});

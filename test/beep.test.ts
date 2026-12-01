import { describe, expect, it, vi } from "vitest";
import { beep } from "../src/feedback/beep";

function fakeContext(state: AudioContextState = "running") {
  const gainCalls: [string, number, number][] = [];
  const osc = {
    type: "",
    frequency: { value: 0 },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const gain = {
    gain: {
      setValueAtTime: (v: number, t: number) => gainCalls.push(["set", v, t]),
      linearRampToValueAtTime: (v: number, t: number) => gainCalls.push(["ramp", v, t]),
    },
    connect: vi.fn(),
  };
  const ctx = {
    state,
    currentTime: 10,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: vi.fn(() => osc),
    createGain: vi.fn(() => gain),
  };
  return { ctx: ctx as unknown as AudioContext, osc, gain, gainCalls, raw: ctx };
}

describe("beep", () => {
  it("plays a short tone through a gain envelope to the speakers", () => {
    const f = fakeContext();
    beep(f.ctx, { volume: 0.5 });
    expect(f.osc.connect).toHaveBeenCalledWith(f.gain);
    expect(f.gain.connect).toHaveBeenCalledWith(f.raw.destination);
    expect(f.osc.start).toHaveBeenCalledWith(10);
    const [stopAt] = f.osc.stop.mock.calls[0];
    expect(stopAt - 10).toBeGreaterThan(0.1);
    expect(stopAt - 10).toBeLessThan(0.3);
    const peak = Math.max(...f.gainCalls.map((c) => c[1]));
    expect(peak).toBeCloseTo(0.5);
    expect(f.gainCalls.at(-1)![1]).toBe(0);
  });

  it("uses a square wave by default: much louder than a sine at the same level", () => {
    const f = fakeContext();
    beep(f.ctx, { volume: 1 });
    expect(f.osc.type).toBe("square");
  });

  it("resumes a suspended context first", () => {
    const f = fakeContext("suspended");
    beep(f.ctx, { volume: 1 });
    expect(f.raw.resume).toHaveBeenCalled();
  });

  it("plays nothing at volume 0", () => {
    const f = fakeContext();
    beep(f.ctx, { volume: 0 });
    expect(f.raw.createOscillator).not.toHaveBeenCalled();
  });

  it("never throws, even if the context is closed or broken", () => {
    const f = fakeContext();
    f.raw.createOscillator.mockImplementation(() => {
      throw new Error("closed");
    });
    expect(() => beep(f.ctx, { volume: 1 })).not.toThrow();
  });
});

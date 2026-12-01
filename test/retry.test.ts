import { describe, expect, it, vi } from "vitest";
import { createRetryGate } from "../src/retry";

const w = (surah: number, ayah: number, word: number) => ({ surah, ayah, word });

function setup() {
  const onBeep = vi.fn();
  const onChange = vi.fn();
  const gate = createRetryGate({ onBeep, onChange });
  return { gate, onBeep, onChange };
}

describe("retry gate", () => {
  it("beeps on a mistake and waits on that ayah", () => {
    const { gate, onBeep, onChange } = setup();
    gate.mistake("m1", w(1, 5, 2));
    expect(onBeep).toHaveBeenCalledWith("mistake");
    expect(onChange).toHaveBeenLastCalledWith({ surah: 1, ayah: 5 });
    expect(gate.target()).toEqual({ surah: 1, ayah: 5 });
  });

  it("reminds once per new ayah while the reciter carries on without going back", () => {
    const { gate, onBeep } = setup();
    gate.mistake("m1", w(1, 5, 2));
    gate.position(w(1, 5, 3)); // still finishing the faulty ayah: no reminder
    gate.position(w(1, 6, 0));
    gate.position(w(1, 6, 1));
    gate.position(w(1, 6, 2));
    gate.position(w(1, 7, 0));
    expect(onBeep.mock.calls).toEqual([["mistake"], ["reminder"], ["reminder"]]);
  });

  it("clears once the ayah is recited again from its start and finished without a mistake", () => {
    const { gate, onBeep, onChange } = setup();
    gate.mistake("m1", w(1, 5, 2));
    gate.position(w(1, 6, 0)); // reminder
    gate.position(w(1, 5, 0)); // goes back
    gate.position(w(1, 5, 4));
    expect(gate.target()).toEqual({ surah: 1, ayah: 5 });
    gate.position(w(1, 6, 0)); // finished the retry
    expect(gate.target()).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(onBeep.mock.calls).toEqual([["mistake"], ["reminder"]]);
  });

  it("does not remind straight away when the mistake is confirmed after the next ayah began", () => {
    const { gate, onBeep } = setup();
    gate.position(w(1, 6, 0)); // already in the next ayah
    gate.mistake("m1", w(1, 5, 4)); // last word of 1:5, confirmed on the next word
    gate.position(w(1, 6, 1));
    expect(onBeep.mock.calls).toEqual([["mistake"]]);
    gate.position(w(1, 7, 0));
    expect(onBeep.mock.calls).toEqual([["mistake"], ["reminder"]]);
  });

  it("counts going back to an earlier ayah as starting over", () => {
    const { gate } = setup();
    gate.mistake("m1", w(2, 10, 5));
    gate.position(w(2, 9, 0));
    gate.position(w(2, 10, 3));
    gate.position(w(2, 11, 0));
    expect(gate.target()).toBeNull();
  });

  it("accepts a lock on the second word as the start (the first word can be missed)", () => {
    const { gate } = setup();
    gate.mistake("m1", w(1, 5, 2));
    gate.position(w(1, 5, 1));
    gate.position(w(1, 6, 0));
    expect(gate.target()).toBeNull();
  });

  it("needs a fresh start after another mistake during the retry", () => {
    const { gate, onBeep } = setup();
    gate.mistake("m1", w(1, 5, 2));
    gate.position(w(1, 5, 0));
    gate.mistake("m2", w(1, 5, 3));
    gate.position(w(1, 6, 0));
    expect(gate.target()).toEqual({ surah: 1, ayah: 5 });
    expect(onBeep.mock.calls).toEqual([["mistake"], ["mistake"], ["reminder"]]);
  });

  it("keeps the earliest faulty ayah when a later one also goes wrong", () => {
    const { gate } = setup();
    gate.mistake("m1", w(1, 5, 2));
    gate.mistake("m2", w(1, 6, 1));
    expect(gate.target()).toEqual({ surah: 1, ayah: 5 });
  });

  it("clears when the awaited mistake is resolved by a self-correction", () => {
    const { gate, onChange } = setup();
    gate.mistake("m1", w(1, 5, 2));
    gate.resolved("m1");
    expect(gate.target()).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("ignores positions and resolutions while nothing is awaited", () => {
    const { gate, onBeep, onChange } = setup();
    gate.position(w(1, 1, 0));
    gate.resolved("x");
    expect(onBeep).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("resets", () => {
    const { gate } = setup();
    gate.mistake("m1", w(1, 5, 2));
    gate.reset();
    expect(gate.target()).toBeNull();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { enterPocket } from "../src/pocket";

const tap = (el: Element) => {
  el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  el.dispatchEvent(new Event("pointerup", { bubbles: true }));
};

beforeEach(() => {
  document.body.replaceChildren();
  vi.useFakeTimers();
});

describe("enterPocket", () => {
  it("covers the screen with a black layer", () => {
    enterPocket(document.body, { onExit: () => {} });
    const layer = document.querySelector<HTMLElement>("[data-pocket]");
    expect(layer).not.toBeNull();
    expect(layer!.style.background).toMatch(/#000|rgb\(0, 0, 0\)/);
    expect(layer!.style.position).toBe("fixed");
  });

  it("ignores a single tap", () => {
    const onExit = vi.fn();
    enterPocket(document.body, { onExit });
    const layer = document.querySelector("[data-pocket]")!;
    tap(layer);
    vi.advanceTimersByTime(1000);
    expect(onExit).not.toHaveBeenCalled();
    expect(document.querySelector("[data-pocket]")).not.toBeNull();
  });

  it("exits on a double tap", () => {
    const onExit = vi.fn();
    enterPocket(document.body, { onExit });
    const layer = document.querySelector("[data-pocket]")!;
    tap(layer);
    vi.advanceTimersByTime(200);
    tap(layer);
    expect(onExit).toHaveBeenCalledOnce();
    expect(document.querySelector("[data-pocket]")).toBeNull();
  });

  it("does not count two slow taps as a double tap", () => {
    const onExit = vi.fn();
    enterPocket(document.body, { onExit });
    const layer = document.querySelector("[data-pocket]")!;
    tap(layer);
    vi.advanceTimersByTime(600);
    tap(layer);
    expect(onExit).not.toHaveBeenCalled();
  });

  it("exits on a one-second long press", () => {
    const onExit = vi.fn();
    enterPocket(document.body, { onExit });
    const layer = document.querySelector("[data-pocket]")!;
    layer.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    vi.advanceTimersByTime(1000);
    expect(onExit).toHaveBeenCalledOnce();
  });

  it("can be closed by code", () => {
    const onExit = vi.fn();
    const pocket = enterPocket(document.body, { onExit });
    pocket.exit();
    expect(document.querySelector("[data-pocket]")).toBeNull();
    expect(onExit).toHaveBeenCalledOnce();
  });

  it("swallows the click that follows the exiting tap, so it can't press a button underneath", () => {
    const under = document.createElement("button");
    const pressed = vi.fn();
    under.addEventListener("click", pressed);
    document.body.append(under);
    enterPocket(document.body, { onExit: () => {} });
    const layer = document.querySelector("[data-pocket]")!;
    tap(layer);
    vi.advanceTimersByTime(200);
    tap(layer);
    under.click();
    expect(pressed).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    under.click();
    expect(pressed).toHaveBeenCalledOnce();
  });
});

describe("exit(false): left by the app, not by a finger (the review, 2026-12-13)", () => {
  it("lets the next click through", () => {
    const p = enterPocket(document.body, { onExit: () => {} });
    p.exit(false);
    const click = vi.fn();
    document.body.addEventListener("click", click);
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(click).toHaveBeenCalled();
  });
});

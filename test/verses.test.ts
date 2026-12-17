import { describe, expect, it } from "vitest";
import { endsSlide, packSlides, plan, slideFor, wordsFit } from "../src/tilawa-demo/verses";

// The user, 2026-12-17: the phone turned sideways shows two or three verses in big letters, sliding sideways as the
// recitation goes on: easier to read from a distance.
describe("the verses' slides", () => {
  // Ayahs 0..5: surah 1 is 0..2, surah 2 starts at 3. Word counts per ayah.
  const counts = [4, 5, 3, 30, 6, 7];
  const surahStart = (i: number) => i === 0 || i === 3;
  const slides = packSlides(counts.length, (i) => counts[i], surahStart, 12);
  it("puts whole verses together up to the words that fit", () => {
    expect(slides[0]).toEqual([{ i: 0, from: 0, to: 4 }, { i: 1, from: 0, to: 5 }, { i: 2, from: 0, to: 3 }]);
  });
  it("starts each surah on a slide of its own, and splits a verse too long for one into even parts", () => {
    expect(slides[1]).toEqual([{ i: 3, from: 0, to: 10 }]);
    expect(slides[2]).toEqual([{ i: 3, from: 10, to: 20 }]);
    expect(slides[3]).toEqual([{ i: 3, from: 20, to: 30 }]);
    expect(slides[4]).toEqual([{ i: 4, from: 0, to: 6 }]); // 6 + 7 > 12
    expect(slides[5]).toEqual([{ i: 5, from: 0, to: 7 }]);
    expect(slides.length).toBe(6);
  });
  it("finds the slide of a word", () => {
    expect(slideFor(slides, 1, 2)).toBe(0);
    expect(slideFor(slides, 3, 0)).toBe(1);
    expect(slideFor(slides, 3, 15)).toBe(2);
    expect(slideFor(slides, 3, 29)).toBe(3);
    expect(slideFor(slides, 5, 0)).toBe(5);
  });
  it("fits as many words as the lines hold at the size chosen", () => {
    // 844 × 300 for the text at 44px: 3 lines of 8 words, kept a little short of full.
    expect(wordsFit(844, 300, 44)).toBe(21);
    expect(wordsFit(600, 200, 44)).toBeGreaterThanOrEqual(6); // never fewer than a short verse's words
  });
});

describe("the sideways view in the app", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("shows on a phone held sideways only (not a tablet or a computer), in place of the page", () => {
    expect(css).toMatch(/@media \(orientation: landscape\) and \(max-height: 500px\) \{[^@]*\.reader-track \{ opacity: 0; pointer-events: none; \}[^@]*body\.reader-ui \.verse-strip\.ready \{ display: block; \}/);
    expect(reader).toMatch(/matchMedia\(SIDEWAYS\)/);
    expect(reader).toMatch(/export const SIDEWAYS = "\(orientation: landscape\) and \(max-height: 500px\)";/);
  });
  it("lets the app turn sideways (home-screen and iPhone app)", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    expect(manifest.orientation).toBe("any");
    const plist = readFileSync("ios/App/App/Info.plist", "utf8");
    const iphone = plist.match(/<key>UISupportedInterfaceOrientations<\/key>\s*<array>([\s\S]*?)<\/array>/)![1];
    expect(iphone).toMatch(/LandscapeLeft/);
    expect(iphone).toMatch(/LandscapeRight/);
  });
  it("draws the take's words as the page does: green said, red mistakes, orange warnings, hidden in hifz", () => {
    const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
    expect(v).toMatch(/hidden\(l, \{ k, end: false \}\) \? "veiled" : l\.marks\.has\(k\) \|\| l\.pasts\.has\(k\) \? "heat"/);
    expect(css).toMatch(/\.verse-word\.said \{ color: var\(--verse-green\); \}/);
    expect(css).toMatch(/\.verse-word\.veiled \{ visibility: hidden; \}/);
  });
});

describe("the sideways view, quicker (the user's report on the phone, 2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("slides on to the next verses once the last word on the screen is reached (it came after the reader had read on)", () => {
    const slides = [[{ i: 0, from: 0, to: 4 }, { i: 1, from: 0, to: 5 }], [{ i: 2, from: 0, to: 3 }]];
    expect(endsSlide(slides, 0, 1, 4)).toBe(true);
    expect(endsSlide(slides, 0, 1, 3)).toBe(false);
    expect(endsSlide(slides, 0, 0, 3)).toBe(false);
    expect(v).toMatch(/const AHEAD_MS = 300;/);
  });
  it("is laid out before the phone turns: the size from the screen's own (sideways: its long side across)", () => {
    expect(plan(402, 874)).toEqual(plan(874, 402)); // either way round, the sideways size
    expect(plan(390, 844).fs).toBe(47);
    expect(v).toMatch(/prepare\(\) \{/);
    expect(reader).toMatch(/requestIdleCallback/);
  });
  it("the page underneath is not drawn again at the sideways size (only kept in place)", () => {
    expect(reader).toMatch(/\.verse-strip\.ready"\)\) \{ if \(W !== r\.width\) \{ W = r\.width; jump\(at\); \} return; \}/);
  });
});

describe("the sideways view slides only under the finger (the user's report, 2026-12-17: after 3 or 4 swipes it ran on by itself)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  it("a move the finger didn't make (the browser snapping again) is put back, never taken as the reader's", () => {
    expect(v).toMatch(/track\.addEventListener\("touchstart", \(\) => \{ handled = true; touching = true;/);
    expect(v).toMatch(/else if \(!handled\) restore\(\);/);
  });
  it("keeps the slide in view in the document, adding and removing only at the edges, and only near them", () => {
    expect(v).not.toMatch(/track\.replaceChildren\(before, \.\.\.kept, after\)/);
    expect(v).toMatch(/if \(!wide && c - win\[0\] >= EDGE && win\[1\] - c >= EDGE\) return;/);
  });
});

describe("the sideways view, the release review (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("slides on from the last word only while reciting, and never past a mistake on it", () => {
    expect(v).toMatch(/if \(anchor === key && d\.reading\(\) && !lastLights\?\.marks\.has\(key\)/);
    expect(reader).toMatch(/reading: \(\) => readingOn,/);
  });
  it("shows the page until the verses are ready (never a blank screen), and asks for the text again", () => {
    expect(css).toMatch(/body\.reader-ui \.verse-strip\.ready \{ display: block; \}/);
    expect(css).toMatch(/body\.reader-ui \.reader:has\(\.verse-strip\.ready\) \.reader-track \{ opacity: 0; pointer-events: none; \}/);
    expect(v).toMatch(/performance\.now\(\) - askedAt > 5000/);
  });
  it("a slide of the reader's own during a recitation stays until the next word is heard", () => {
    expect(v).toMatch(/if \(l\.current && l\.current === held && !l\.marks\.has\(l\.current\) && !l\.warns\.has\(l\.current\)\) \{ \/\* the reader's own slide stays \*\/ \}/);
  });
  it("fills the slides again at a new size, and keeps the prepared slides for a nearby count", () => {
    expect(v).toMatch(/if \(at >= 0\) around\(\);/);
    expect(v).toMatch(/if \(!packed \|\| Math\.abs\(packed - p\.max\) > Math\.max\(2, packed \* 0\.2\)\) pack\(p\.max\);/);
  });
});

describe("the sideways view, the release review round 2 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("finds its place again after a turn or a new packing, a slide of the reader's own forgotten", () => {
    expect(v).toMatch(/const again = \(\) => \{ anchor = ""; at = -1; held = null;/);
    expect(v).toMatch(/at = -1; anchor = ""; drawn = -1; packed = max; held = null;/);
    expect(v).toMatch(/if \(at < 0\) \{ anchor = key; held = null; goTo\(want\); \}\n\s*else if \(key !== anchor && stays\) anchor = key;\n\s*else if \(l\.current && l\.current === held/);
  });
  it("lays the page out sideways while the verses aren't showing yet", () => {
    expect(reader).toMatch(/if \(matchMedia\(SIDEWAYS\)\.matches && root\.querySelector\("\.verse-strip\.ready"\)\) \{/);
  });
  it("writes the basmala as the page does (the Warsh and Qalun builds)", () => {
    expect(reader).toMatch(/basmala: forFont\(BASMALA\)/);
  });
  it("a tap that moved nothing, or a move of the app's, is not the finger's", () => {
    expect(v).toMatch(/if \(!p \|\| Math\.hypot\(e\.clientX - p\.x, e\.clientY - p\.y\) > 10 \|\| performance\.now\(\) - p\.t > 500\) return;\n\s*handled = false;/);
    expect(v).toMatch(/at = k;\n\s*handled = false; \/\/ the app's move/);
  });
});

describe("the sideways view, the release review round 3 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  it("measures a slide's exact width (fractional on many Android phones), never past the last slide", () => {
    expect(v).not.toMatch(/track\.clientWidth/);
    expect(v).toMatch(/const slideW = \(\) => track\.getBoundingClientRect\(\)\.width \|\| 1;/);
    expect(v).toMatch(/Math\.min\(slides\.length - 1, Math\.round\(Math\.abs\(track\.scrollLeft\) \/ slideW\(\)\)\)/);
  });
  it("a browser's bars coming or going keep the slide in view; only a turn of the phone finds the place again", () => {
    expect(v).toMatch(/media\.addEventListener\("change", again\);\n\s*addEventListener\("resize", \(\) => \{ resized = true; \}\);/);
    expect(v).toMatch(/resized && at >= 0\) \{ resized = false; around\(\); restore\(\); \}/);
  });
  it("goes back to the word recited once a mistake or a warning lands on it", () => {
    expect(v).toMatch(/else if \(want !== at && l\.current && l\.current !== held && \(l\.marks\.has\(l\.current\) \|\| l\.warns\.has\(l\.current\)\)\) goTo\(want\);/);
    expect(v).toMatch(/!lastLights\?\.marks\.has\(key\) && !lastLights\?\.warns\.has\(key\)/);
  });
});

describe("the sideways view, the release review round 4 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  it("a pause (no word recited any more) keeps the verses just recited in view", () => {
    expect(v).toMatch(/const stays = !l\.current && at >= 0 && \(target !== null/);
    expect(v).toMatch(/else if \(key !== anchor && stays\) anchor = key;/);
  });
  it("a slide is settled only once the finger has lifted", () => {
    expect(v).toMatch(/if \(touching && !lifted.*\) return arm\(\);/);
    expect(v).toMatch(/for \(const t of \["touchend", "touchcancel"\]\) addEventListener\(t, \(e\) => \{ if \(touching/);
  });
  it("the microphone's dot shows over the verses", () => {
    expect(css).toMatch(/\.reader::after \{[^}]*z-index: 2;/);
  });
});

describe("the sideways view never shows a blank slide under a quick swipe (the user's report, 2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  it("writes the slides around the one passing under the finger while it slides, from a wider window", () => {
    expect(v).toMatch(/const WINDOW = 8;/);
    expect(v).toMatch(/const EDGE = 4;/);
    expect(v).toMatch(/track\.addEventListener\("scroll", \(\) => \{ ahead\(scrolled\(\)\); arm\(\); \}, \{ passive: true \}\);/);
    expect(v).toMatch(/function ahead\(c: number\) \{ grow\(c\); for \(let k = c - 3; k <= c \+ 3; k\+\+\) if \(els\.has\(k\) && !filled\.has\(k\)\) \{ fill\(k\); if \(lastLights\) paint\(k, lastLights\); \} \}/);
  });
});

describe("the sideways view, the release review round 5 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  it("the finger is followed by its touches (the browsers cancel the pointer once a slide begins); a wheel is no finger", () => {
    expect(v).toMatch(/track\.addEventListener\("touchstart", \(\) => \{ handled = true; touching = true; lifted = false; lastTouch = performance\.now\(\); \}, \{ passive: true \}\);/);
    expect(v).toMatch(/for \(const t of \["touchend", "touchcancel"\]\) addEventListener\(t, \(e\) => \{ if \(touching && \(e as TouchEvent\)\.touches\.length === 0\) \{ lifted = true; arm\(\); \} \}, \{ passive: true \}\);/);
    expect(v).toMatch(/if \(touching && !lifted.*\) return arm\(\);\n\s*const wasTouch = touching;\n\s*touching = lifted = false;/); // the app's moves wait until the slide has settled
    expect(v).toMatch(/track\.addEventListener\("wheel", \(\) => \{ handled = true; \}, \{ passive: true \}\);/);
    expect(v).not.toMatch(/"pointercancel"/);
  });
  it("nothing of the app's moves the verses while the finger is on them", () => {
    expect(v).toMatch(/if \(touching\) \{ \/\* the finger's: the app's moves wait \*\/ \}\n\s*else if \(at < 0\)/);
  });
});

describe("the sideways view, the release review round 6 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  it("the slide on from the last word waits for the finger too", () => {
    expect(v).toMatch(/if \(touching\) return; \/\/ the finger's/);
  });
  it("the window grows ahead while the finger slides (adding slides only), so a run of swipes never leaves it", () => {
    expect(v).toMatch(/function grow\(c: number\)/);
    expect(v).toMatch(/function ahead\(c: number\) \{ grow\(c\);/);
  });
  it("a lifted finger is heard wherever its touch ends (a slide rebuilt under it), and a turn forgets it", () => {
    expect(v).toMatch(/for \(const t of \["touchend", "touchcancel"\]\) addEventListener\(t, \(e\) => \{ if \(touching && \(e as TouchEvent\)\.touches\.length === 0\) \{ lifted = true; arm\(\); \} \}, \{ passive: true \}\);/);
    expect(v).toMatch(/const again = \(\) => \{ anchor = ""; at = -1; held = null; touching = lifted = resized = false; \};/);
  });
  it("after a resize, the move to the recited word still comes", () => {
    expect(v).toMatch(/if \(!touching && resized && at >= 0\) \{ resized = false; around\(\); restore\(\); \}\n\s*if \(touching\) \{ \/\* the finger's: the app's moves wait \*\/ \}\n\s*else if \(at < 0\)/);
  });
});

describe("the sideways view, the release review round 7 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  it("a window grown under the finger is trimmed back once settled", () => {
    expect(v).toMatch(/const wide = win\[1\] - win\[0\] > 2 \* WINDOW;/);
    expect(v).toMatch(/if \(!wide && c - win\[0\] >= EDGE && win\[1\] - c >= EDGE\) return;/);
  });
  it("a slide of the finger's always turns the page under it, however soon after one of the app's", () => {
    expect(v).not.toMatch(/performance\.now\(\) - auto > 900/);
  });
  it("the full text arriving keeps the verse in view (and the slides are written again in its words)", () => {
    expect(v).toMatch(/const keep = at >= 0 \? slides\[at\]\[0\] : null, was = \{ anchor, held \};/);
    expect(v).toMatch(/if \(keep\) \{ goTo\(slideFor\(slides, keep\.i, keep\.from\)\); anchor = was\.anchor; held = was\.held; \}/);
    expect(v).toMatch(/for \(const k of \[\.\.\.filled\.keys\(\)\]\) \{ el\(k\)\.replaceChildren\(\); filled\.delete\(k\); \}\n\s*if \(at >= 0\) around\(\);\n\s*\}/);
  });
});

describe("the sideways view, the release review round 8 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  it("nothing rebuilds the slides under the finger: the text arriving or a new size waits until the slide has settled", () => {
    expect(v).toMatch(/if \(touching\) \{ pendingReset = true; return; \}/);
    expect(v).toMatch(/if \(pendingReset\) \{ pendingReset = false; api\.reset\(\); \}/);
    expect(v).toMatch(/if \(!media\.matches \|\| touching \|\| !build\(\)\) \{ if \(touching && slides\.length\) lastLights = l; return; \}/);
  });
  it("the page stays for screen readers and the keyboard sideways (only hidden from the eye)", () => {
    expect(css).toMatch(/\.reader:has\(\.verse-strip\.ready\) \.reader-track \{ opacity: 0; pointer-events: none; \}/);
    expect(css).not.toMatch(/\.reader-track \{ visibility: hidden; \}/);
  });
});

describe("the sideways view, the release review round 9 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("a surah's first slide keeps room for its title and basmala; the real margins (a notch) are counted", () => {
    const counts = [4, 5, 3];
    expect(packSlides(3, (i) => counts[i], (i) => i === 0, 12, 4)).toEqual([[{ i: 0, from: 0, to: 4 }], [{ i: 1, from: 0, to: 5 }, { i: 2, from: 0, to: 3 }]]); // 4 + 4 + 5 > 12
    expect(plan(390, 844, 120, 72).max).toBeLessThan(plan(390, 844).max);
    expect(v).toMatch(/const pad = padding\(\);/);
  });
  it("the finger's slide is taken before a waiting rebuild; only the last finger lifting ends the touch", () => {
    expect(v).toMatch(/d\.onView\(p\);\n\s*\}\n\s*if \(pendingReset\) \{ pendingReset = false; api\.reset\(\); \}/);
    expect(v).toMatch(/addEventListener\(t, \(e\) => \{ if \(touching && \(e as TouchEvent\)\.touches\.length === 0\) \{ lifted = true; arm\(\); \} \}/);
  });
  it("a new packing drops the timer of the old; a settled touch draws again at once", () => {
    expect(v).toMatch(/clearTimeout\(aheadTimer\);[^\n]*\n\s*track\.replaceChildren\(\);/);
    expect(v).toMatch(/d\.wake\(\); \/\/ what waited for the finger/);
  });
  it("goes to the verse the app opens (a mistake from the sessions), not its page's first", () => {
    expect(reader).toMatch(/strip\.target\(move && indexes\.length \? indexes\[0\] : null\);/);
    expect(reader).toMatch(/open\(i\) \{ api\.survey\(\); strip\.target\(i\); void show\(i\); \}/);
    expect(v).toMatch(/\} else if \(target !== null\) \{\n\s*key = `t:\$\{target\}`; want = slideFor\(slides, target, 0\);/);
  });
});

describe("the sideways view, the release review round 10 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("a verse the app opened is forgotten once the reader slides (it pulled every swipe back)", () => {
    expect(v).toMatch(/target = null; \/\/ the reader's own place now/);
    expect(reader).toMatch(/\{ strip\.target\(null\); api\.onUser\?\.\(\); \} \/\/ the reader's own page now/);
  });
  it("a surah opening on a long verse keeps the room for its title and basmala", () => {
    expect(packSlides(1, () => 15, () => true, 18, 6)).toEqual([[{ i: 0, from: 0, to: 5 }], [{ i: 0, from: 5, to: 15 }]]);
    expect(packSlides(2, (i) => [4, 14][i], (i) => i === 0, 18, 6)).toEqual([[{ i: 0, from: 0, to: 4 }], [{ i: 1, from: 0, to: 14 }]]);
  });
});

describe("the sideways view, the release review round 11 (2026-12-17)", async () => {
  const { readFileSync } = await import("node:fs");
  const v = readFileSync("src/tilawa-demo/verses.ts", "utf8");
  const css = readFileSync("src/tilawa-demo/reader.css", "utf8");
  const reader = readFileSync("src/tilawa-demo/reader.ts", "utf8");
  it("a long press on a word selects nothing (the page never did)", () => {
    expect(css).toMatch(/\.verse-strip \{[^}]*user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;/);
  });
  it("a touch whose end never came is given up (the app hidden, or silent for 3 s)", () => {
    expect(v).toMatch(/if \(touching && !lifted && performance\.now\(\) - lastTouch < 3000\) return arm\(\);/);
    expect(v).toMatch(/addEventListener\("visibilitychange", \(\) => \{ if \(document\.hidden\) \{ touching = lifted = false; \} \}\);/);
  });
  it("a mistake on the word recited brings the strip back, even from the reader's own slide", () => {
    expect(v).toMatch(/else if \(l\.current && l\.current === held && !l\.marks\.has\(l\.current\) && !l\.warns\.has\(l\.current\)\)/);
  });
  it("pages turned with the arrow keys are the reader's own (the opened verse forgotten)", () => {
    expect(reader).toMatch(/e\.preventDefault\(\);\n\s*strip\.target\(null\);/);
  });
});

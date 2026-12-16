import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

/** An 8-bit RGB or RGBA PNG, not interlaced, decoded: its width and its rows of pixels. */
function decode(file: string): { w: number; h: number; px: (x: number, y: number) => string } {
  const b = readFileSync(file);
  let at = 8, w = 0, h = 0, ch = 4;
  const idat: Buffer[] = [];
  while (at < b.length) {
    const len = b.readUInt32BE(at), type = b.toString("ascii", at + 4, at + 8), body = b.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") { w = body.readUInt32BE(0); h = body.readUInt32BE(4); ch = body[9] === 6 ? 4 : 3; expect(body[8]).toBe(8); expect(body[12]).toBe(0); }
    if (type === "IDAT") idat.push(body);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? out[y * stride + x - ch] : 0, up = y ? out[(y - 1) * stride + x] : 0, c = x >= ch && y ? out[(y - 1) * stride + x - ch] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f];
      out[y * stride + x] = (row[x] + pred) & 255;
    }
  }
  return { w, h, px: (x, y) => [...out.subarray((Math.round(y * (h - 1)) * w + Math.round(x * (w - 1))) * ch, (Math.round(y * (h - 1)) * w + Math.round(x * (w - 1))) * ch + 3)].map((v) => v.toString(16).padStart(2, "0")).join("") };
}

describe("the app's icon (the user, 2026-12-16: not green, as Riwayat's with ت)", () => {
  it("is cream with the reader's gold, at both sizes", () => {
    for (const f of ["public/icon-512.png", "public/icon-192.png"]) {
      const { px } = decode(f);
      for (const [x, y] of [[0.02, 0.02], [0.5, 0.5], [0.97, 0.6]]) {
        const [r, g, b] = [0, 2, 4].map((i) => parseInt(px(x, y).slice(i, i + 2), 16));
        expect([r, g, b].every((v) => v >= 0xc8) && r >= g && g >= b, `${f} ${x},${y}: ${px(x, y)}`).toBe(true); // cream: light and warm
      }
    }
  });
  it("shows its ت in the install steps as the icon does", () => {
    expect(readFileSync("src/tilawa-demo/reader.css", "utf8")).toMatch(/body\.reader-ui \.install-app \{ background: #f5edd9; color: #a67a22;/);
  });
});

describe("the iPhone app's own launch screen and icon (the release review, 2026-12-16: still the old green)", () => {
  it("opens on the reader's page colour, and its icon is the cream one with no transparency (Apple refuses it)", () => {
    const files = ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"].map((f) => `ios/App/App/Assets.xcassets/Splash.imageset/${f}`);
    for (const f of files) for (const [x, y] of [[0.02, 0.02], [0.5, 0.5]]) expect(decode(f).px(x, y), f).toBe("fcfaf4");
    const icon = "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png";
    expect(readFileSync(icon)[25], "RGB, no alpha").toBe(2);
    const { px } = decode(icon);
    for (const [x, y] of [[0.02, 0.02], [0.5, 0.5], [0.97, 0.6]]) {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(px(x, y).slice(i, i + 2), 16));
      expect([r, g, b].every((v) => v >= 0xc8) && r >= g && g >= b, `${x},${y}: ${px(x, y)}`).toBe(true);
    }
  });
});

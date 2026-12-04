// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fetchJson } from "../src/tilawa-demo/lib/fetch-progress";

/** A response sent in pieces, as a slow network does. */
function slow(body: string, length: boolean) {
  const bytes = new TextEncoder().encode(body);
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += 4) c.enqueue(bytes.slice(i, i + 4));
      c.close();
    },
  });
  return new Response(stream, { headers: length ? { "content-length": String(bytes.length) } : {} });
}

describe("fetchJson: Warsh's and Qalun's reference (~8.5 MB), with its progress", () => {
  it("reports how much has come, then the JSON", async () => {
    const seen: number[] = [];
    const v = await fetchJson("/r.json", { onProgress: (f) => seen.push(f), fetch: async () => slow(JSON.stringify({ a: [1, 2, 3, 4, 5] }), true) });
    expect(v).toEqual({ a: [1, 2, 3, 4, 5] });
    expect(seen.length).toBeGreaterThan(2);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.at(-1)).toBe(1);
  });

  it("without a length, still the JSON, and 1 at the end", async () => {
    const seen: number[] = [];
    expect(await fetchJson("/r.json", { onProgress: (f) => seen.push(f), fetch: async () => slow("[1]", false) })).toEqual([1]);
    expect(seen.at(-1)).toBe(1);
  });

  it("says which file failed", async () => {
    await expect(fetchJson("/qalun/r.json", { onProgress: () => {}, fetch: async () => new Response("", { status: 404 }) })).rejects.toThrow("404 fetching /qalun/r.json");
  });
});

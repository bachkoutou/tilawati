/** Fetches a JSON file and reports how much of it has come (0 to 1), for Warsh's and Qalun's reference (~8.5 MB),
 * which the app fetches itself before Tilawa loads (main.ts): without it, the loading bar would sit still. */
export async function fetchJson(
  url: string,
  { onProgress, signal, fetch: get = (u, o) => fetch(u, o) }: { onProgress: (fraction: number) => void; signal?: AbortSignal; fetch?: (u: string, o?: RequestInit) => Promise<Response> },
): Promise<unknown> {
  const res = await get(url, { signal });
  if (!res.ok) throw new Error(`${res.status} fetching ${url}`);
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body || !total) {
    const v = await res.json();
    onProgress(1);
    return v;
  }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onProgress(Math.min(1, got / total));
  }
  const all = new Uint8Array(got);
  let at = 0;
  for (const p of parts) (all.set(p, at), (at += p.length));
  onProgress(1);
  return JSON.parse(new TextDecoder().decode(all));
}

"""Experiment (the reader, 2026-12-14, the user's yes): the King Fahd Complex's page fonts of the 1405 Madinah print
(QCF v1, one font a page) and each word's glyph code in them.

- The fonts: from quran.com's public repository, into public/qcf/v1/p{n}.woff2 (not in git: .gitignore; served by the
  test bench only).
- The codes: from the public quran.com API (the same source as public/mushaf.json's lines, mushaf=2), into
  public/qcf/v1-codes.json: {"surah:ayah": [word codes..., the ayah end's code]}.

Run: python3 -I tools/fetch-qcf.py
"""
import json, os, sys, time, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FONTS = os.path.join(ROOT, "public", "qcf", "v1")
FONT_URL = "https://raw.githubusercontent.com/quran/quran.com-frontend-next/production/public/fonts/quran/hafs/v1/woff2/p{}.woff2"
API = "https://api.quran.com/api/v4/verses/by_page/{}?words=true&word_fields=code_v1&fields=&per_page=50&mushaf=2"
UA = {"User-Agent": "tilawati-build"}


def get(url, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            if k == tries - 1:
                raise
            time.sleep(2 * (k + 1))


def main():
    os.makedirs(FONTS, exist_ok=True)
    codes = {}
    for p in range(1, 605):
        f = os.path.join(FONTS, f"p{p}.woff2")
        if not os.path.exists(f):
            data = get(FONT_URL.format(p))
            if data[:4] != b"wOF2":
                sys.exit(f"page {p}: not a woff2 font")
            open(f, "wb").write(data)
        for v in json.loads(get(API.format(p)))["verses"]:
            codes[v["verse_key"]] = [w["code_v1"] for w in sorted(v["words"], key=lambda w: w["position"])]
        if p % 50 == 0:
            print(p, flush=True)
    out = os.path.join(ROOT, "public", "qcf", "v1-codes.json")
    json.dump(codes, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("ayahs", len(codes), "codes", os.path.getsize(out))


main()

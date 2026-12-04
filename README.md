# تلاوتي · Tilawati

A personal, Arabic-first web app for reciting the Quran from memory on an iPhone. It follows the
recitation word by word on a mushaf, marks a missed or wrong word in red the moment it happens, and beeps.

Built on [Tilawa](https://tilawa.dev) (`@tilawa/core`): the speech model runs **on the device**. Audio
never leaves the phone, and there is no backend.

> تلاوتي عونٌ على المراجعة، لا يُغني عن القراءة على شيخ متقن مشافهةً.
> Tilawati is a help for revising: it is no substitute for reciting to a qualified sheikh, face to face.

## Features

- **Live mistakes:** a missed, extra or different word turns red on the mushaf with a beep; a self-correction
  takes the red back off.
- **Focus mode:** while reciting, the whole mushaf page fills the screen, with a small player (start over, stop,
  pocket mode). The page turns on its own at the last word.
- **Pocket mode:** a black screen that keeps listening (the screen stays awake; locking the phone stops the
  microphone on iOS).
- **Sessions:** each recitation is saved on the device. Resume where you stopped (earlier mistakes in a softer
  red), or start a new one; rename and delete them.
- **Three mushafs:** Hafs (the default), Warsh from Nafi‘ by way of al-Azraq, or Qalun from Nafi‘ by way of Abu
  Nashit, chosen in Settings. Warsh and Qalun are **experimental**: their rules are drafts until reciters review them
  (they come from the [Riwayat](https://github.com/bachkoutou/riwayat) project).
- **In beta:** a «تجريبي» label under the name and in the bar above the page says so, whatever the mushaf.
- **A welcome:** on first open, what the app does and doesn't; again from About.
- **Installable:** add it to the home screen (PWA).

## Develop

Needs Node 22+ and pnpm (through corepack).

```sh
corepack pnpm install
corepack pnpm dev        # http://localhost:5173 (and on the local network, for the phone)
corepack pnpm test       # Vitest
corepack pnpm typecheck
corepack pnpm build      # dist/
```

The speech model and its runtime are fetched the first time and cached by the browser. They come from Tilawati's own
copy of Tilawa's v2 files (a Cloudflare R2 bucket, `src/asset-base.ts`), unchanged and checked by size and sha256; a
build can point elsewhere with `VITE_TILAWA_ASSET_BASE`. They are not part of this repository or of the build.

## Deploy

Static files on Cloudflare Workers (`wrangler.jsonc`): `corepack pnpm build && corepack pnpm exec wrangler deploy`.

## Project docs

- Design: [`docs/superpowers/specs/2026-12-01-tilawati-design.md`](docs/superpowers/specs/2026-12-01-tilawati-design.md)
- Plans: [`docs/superpowers/plans/`](docs/superpowers/plans/)

## Author

Made by Anis Berejeb ([@bachkoutou](https://github.com/bachkoutou)).

## Credits and licence

- Speech recognition: [Tilawa](https://github.com/yazinsai/tilawa) (© yazinsai). Code MIT, model weights
  CC BY 4.0. The mushaf view and recitation UI in `src/tilawa-demo/` are forked from Tilawa's `web/frontend`;
  see [`LICENSE.tilawa`](LICENSE.tilawa).
- Fonts: Amiri Quran, IBM Plex Sans Arabic and Bricolage Grotesque (SIL Open Font License).
- Tilawati: [MIT](LICENSE).

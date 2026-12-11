# Tilawati

Personal Arabic-first PWA for one user: recite the Quran from memory on an iPhone, get word-level
mistake detection with a beep (checking, the beep and stopping at a mistake switched from the player). Built on Tilawa
(`@tilawa/core`, github.com/yazinsai/tilawa, MIT code / CC BY 4.0 weights); the mushaf UI is forked
from Tilawa's `web/frontend`.

## Where to look

- Design: `docs/superpowers/specs/2026-12-01-tilawati-design.md`
- Plans: `docs/superpowers/plans/`. Checkboxes and `git log` are the source of truth for progress;
  don't keep status in this file.

## Hard rules

- Never create, modify, or delete anything outside this repository. `/Users/aberejeb/zaytouna` is a
  read-only reference: never write there.
- Never install global tools, runtimes, or system software without the user's explicit approval.
- Audio never leaves the device. No analytics, no backend, no Tilawa problem reports unless the user
  opts in.
- Keep forked Tilawa code close to upstream and keep its license and attribution.
- Production deploys only after the user says yes to that specific deploy.

## How to work

- Work in a git worktree under `.worktrees/`, not in the main checkout.
- Failing test first for behavior changes; one focused commit per plan task.
- Verify on the real iPhone early: features that touch the microphone, audio, or wake lock are
  not done until the user has tried them on the device.
- Lightness matters: no UI framework; check the bundle size when adding a dependency.
- Run `/code-review` on a phase branch before merging it to `main`.

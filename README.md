# Runnel

A free daily water puzzle by Spry. Drip, a water drop, rolls downhill. Place stones so the water reaches and puts out every campfire. Everyone gets the same three maps each day.

Play: https://runnel.ryqeun.workers.dev

## Rules

- Water flows from Drip to the lowest square next to it, and keeps going.
- If two neighbouring squares are equally low, the water splits and goes both ways.
- Water can roll across flat ground but never goes uphill.
- A stone blocks a square, so the water takes the next lowest way.
- Grey rocks block water too and can't be moved. Holes swallow the water.

## Each day

| Level | Size | Stones | Fires | Tries | Arrows |
|---|---|---|---|---|---|
| Beginner | 5×5 | 2 | 3 | 4 | yes |
| Intermediate | 7×7 with rocks | 2 | 3 | 4 | no |
| Pro | 8×8 with rocks and holes | 3 | 4 | 3 | no |

From 2026-12-16 the three maps climb like real levels (`CURVE_FROM`, `CURVE` in `core.js`): Beginner 2 stones for 3 fires with arrows; Intermediate 2 stones for 3 fires on a bigger map with no arrows; Pro 3 stones for 4 fires with holes and exactly one answer. On Intermediate and Pro the dry fires sit away from the bare water and the first stone you'd think of never wins; Pro starts with at most 1 fire wet. Holes are explained the first time they appear. Finishing a level opens the next: put out every fire, or run out of tries. A lost level stays lost (it shows the answer and doesn't count as cleared), but you still get to play the rest of the day. The leaderboard ranks most fires out first, then fewest tries.

## How it's built

- `index.html`, `style.css`, `app.js`: the game (no framework, works offline as a PWA via `sw.js`).
- `core.js`: the water rules and the map maker, shared by the game, the server and the tests.
- `maps/`: ready-made daily maps, made by `node tools/build-maps.js FROM TO` (e.g. `2026-12 2028-12`). The phone loads these; if it can't, `worker-gen.js` builds the map in the background. The files carry no answer: the phone works it out with `solveMap` only when a hint or the answer is shown. After any rebuild, check nothing changed with `node tools/dev/compare-maps.js OLD_DIR maps`.
- `functions/api/[[path]].js` + `worker.js`: the leaderboard API on Cloudflare Workers with a D1 database. Scores are checked by replaying the water on the day's map.
- Tests: `node tests/core.test.js`, and `node tests/api.test.mjs` (needs the local dev server).

## Documentation

- `tools/dev/`: the local server and Playwright test scripts used.

## Open-source pieces

- [canvas-confetti](https://github.com/catdad/canvas-confetti) (ISC): the celebration.
- [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT): sound effects.
- iPhone haptics technique from [ios-haptics](https://github.com/tijnjh/ios-haptics) (MIT).

Licences are in `vendor/`.

## Brand colours

Exact values, taken from the app icon. They live as `--brand-*` variables at the top of `style.css`; use them and nothing close to them.

| Colour | Hex | Used for |
| --- | --- | --- |
| Maroon | `#731D27` | Sheet titles and the wordmark in light, accent fills, the install splash |
| Cream | `#FFF4E6` | Page background in light, text, titles and the wordmark in dark |
| Brown ink | `#3A1A12` | Text and outlines in light, the icon tiles |
| Gold | `#F5A623` | Small highlights only (stars, gold days) |
| Water | `#2F80D1` | The river, primary buttons, Drip |
| Deep water | `#1B5E9E` | Links and the river's edge |
| Night | `#1E0F0C` | Page background in dark |

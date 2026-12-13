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
| Beginner | 5×5 | 1 | 2 | 4 | yes |
| Intermediate | 7×7 with rocks | 2 | 3 | 4 | no |
| Pro | 8×8 with rocks and holes | 3 | 4 | 3 | no |

Pro has 3 stones and 4 fires from 2026-12-15 (`PRO_FROM` in `core.js`); every Pro map has one or two answers and can't be won by just blocking the water you can see. Finishing a level opens the next: put out every fire, or run out of tries. A lost level stays lost (it shows the answer and doesn't count as cleared), but you still get to play the rest of the day. From 2027-01-01 Intermediate has 4 fires and 3 stones, and Pro has 5 fires and 4 stones with one answer, and its water reaches at most 2 fires before you place a stone. The leaderboard ranks most fires out first, then fewest tries.

## How it's built

- `index.html`, `style.css`, `app.js`: the game (no framework, works offline as a PWA via `sw.js`).
- `core.js`: the water rules and the map maker, shared by the game, the server and the tests.
- `maps/`: ready-made daily maps, made by `node tools/build-maps.js FROM TO` (e.g. `2026-12 2028-12`). The phone loads these; if it can't, `worker-gen.js` builds the map in the background.
- `functions/api/[[path]].js` + `worker.js`: the leaderboard API on Cloudflare Workers with a D1 database. Scores are checked by replaying the water on the day's map.
- Tests: `node tests/core.test.js`, and `node tests/api.test.mjs` (needs the local dev server).

## Documentation

- `docs/REFERENCE.md`: every element, setting, saved key, function, badge, sound, style token and API route (generated: `node tools/gen-docs.mjs`).
- `docs/PROCESS.md`: how it was built: timeline, decisions, tester prompts, measurements, research.
- `docs/HANDOFF.md`: status and next steps.
- `tools/dev/`: the local server and Playwright test scripts used.

## Open-source pieces

- [canvas-confetti](https://github.com/catdad/canvas-confetti) (ISC): the celebration.
- [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT): sound effects.
- iPhone haptics technique from [ios-haptics](https://github.com/tijnjh/ios-haptics) (MIT).

Licences are in `vendor/`.

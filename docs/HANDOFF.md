# Runnel: status and next steps (handoff, 2026-12-12)

Live: https://runnel.ryqeun.workers.dev (Cloudflare Workers, auto-deploys on push to `main`). Current service-worker version: `runnel-v39`.

## The game now
- Drip (a water drop) sits on a fixed square. Tap squares to place stones, press **Pour** (or tap Drip). Water rolls to the lowest neighbour, splits on ties, crosses flat ground, never goes uphill. Goal: reach every campfire (put it out).
- Daily trail, shown to players as Beginner, Intermediate and Pro (internally `b`, `i`, `p`): Beginner (5×5, 1 stone, 2 fires, 4 tries, arrows shown), Intermediate (7×7 + rocks, 2 stones, 3 fires, 4 tries, no arrows), Pro (8×8 + rocks + holes, 3 stones, 4 fires, 3 tries, no arrows; 2 stones and 3 fires before 2026-12-15).
- The guided intro ends with a second tiny map that shows water splitting on a tie.
- Finishing a map (win or out of tries) opens the next. Leaderboard: most fires out, then fewest tries.
- Share text: Wordle-style squares per try + solve time + 💡 if a hint was used.

## Map generation (core.js)
- `GARDEN` config, `gardenFor`, `makeGarden`, `makeDaily`.
- From 2026-12-13: Map 1 is guess-resistant (`maxGuess 0.12`); Maps 2–3 are "deep" (long bare path, no stone beside Drip, a stone only the rerouted water reaches) and **anti-greedy** (`greedyWins` must fail: "block what you see" can't win).
- Anti-greedy maps are slow (Map 3 ≈ 23 s avg). Only **2026-12-13 … 2027-01-31** are rebuilt (`AG_TO = '2027-01-31'` in core.js). Later months in `maps/` are older, easier maps.
- **Pro from 2026-12-15 (`PRO_FROM`, `PRO` in core.js):** 3 stones, 4 fires, at most 2 answers, a real reroute, and anti-greedy on every day with no end date. Uses `riverSets` (only stone sets that touch the water), so a Pro map takes about 1 s to build. Pro is built through 2028-12: `node tools/build-maps.js 2026-12 2028-12 p` rebuilds only Pro and keeps the other levels from the files.
- **To extend Intermediate:** run `node tools/build-maps.js 2027-02 2027-02` (one month ≈ 15 min; run two months in parallel on 2 cores), then raise `AG_TO`, commit `maps/` and `core.js`.
- Phones load ready-made maps from `maps/YYYY-MM.json`; if that fails, `worker-gen.js` builds them off the main thread.

## Server (functions/api/[[path]].js)
- D1 tables `players`, `gscores`, `gtries` (old river tables kept, unused).
- Scores replayed against the day's map; tries limit is one atomic upsert; earlier map must be finished first.

## Tester scores (AI testers, strict 0–100)
| Round | Player | Engineer |
|---|---|---|
| 1 | 64 | 58 |
| 2 | 59 (crash) | 56 (crash) |
| 3 | 66 | 73 |
| 4 | 64 | 73 |
| 5 | 70 | 78 |
| 6 | stopped (usage limit) | stopped |

Full history, verbatim tester prompts and all measurements: `docs/PROCESS.md`. Every element/setting/key/function: `docs/REFERENCE.md`.

Goal is 95+. AI testers solve every map on the first try, which caps "fun and challenge" near 58. Real human testers would give a truer read on difficulty.

## Next steps, by impact
1. Rebuild maps beyond Jan 2027 with the anti-greedy rule (see above).
2. Difficulty for strong solvers: use more of the 7×7/8×8 board (fires spread out), vary fire counts by day, make holes/rocks decide the answer on Map 3.
3. Code health (engineer's top deduction): split `app.js` (≈2,360 lines, one closure) into ES modules; delete dead features (`lwShow`, `lwRules`, `menuAtlas`/atlas, `btnChallenge`, field guide/DNA, fog, `btnTheme`/`btnNums` handlers); tokenise CSS (colours, type scale), remove the appended "Round N" overrides.
4. Accessibility: rem-based type, 44px targets everywhere, splash as a real dialog.
5. Replace remaining UI emoji (⭐🔒 on result tiles) with SVG; one `<picture>` logo.
6. Rate-limit player creation (Cloudflare Rate Limiting binding).
7. Speed up `tests/core.test.js` (now ≈16 min because it builds anti-greedy maps): test with ready-made maps or dates outside the anti-greedy window.

## Testing setup used
- Local server: `node devserver2.mjs` (static + API on node:sqlite), env `ROOT`, `PORT` (default 8767).
- Playwright scripts: first visit/return (`g_first.py`), full trail (`g_trail.py`), tutorial (`g_tut.py`), layouts (`g_land.py`), sound-while-hidden (`g_hide.py`).
- Tests: `node tests/api.test.mjs` (9 pass), `node tests/core.test.js` (30 pass, slow).

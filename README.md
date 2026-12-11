# Runnel

A daily river puzzle by Spry. Place two stones, pour water, carve the longest river. Everyone gets the same map each day (UTC).

## Rules

- Water starts on the square you pour on (it counts as 1).
- Each step, water moves to every up/down/left/right neighbour that is dry, not a stone, no higher than where it is, and tied for the lowest such height. Ties split the river.
- All moves in a step are chosen together, so the result never depends on order. Rivers that meet merge; every wet square scores once.
- You can't pour on a stone. You get 5 tries a day; most of the map starts in fog and each pour clears it around the river. Your best counts. Moving stones is free.
- Ranks by share of the perfect score: Delta 100%, River 85%+, Stream 65%+, Brook 40%+, Trickle below.

## Files

| File | What it is |
| --- | --- |
| `core.js` | Rules, solver, daily map generator, ranks, share card. Shared by the game and the tests. |
| `app.js` | The game screen: board, stones, pours, tutorial, practice maps, stats. |
| `index.html`, `style.css` | Page and Spry-palette styles (light and dark). |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable app and offline play. |
| `fonts/` | Fredoka (SIL Open Font License, see `fonts/OFL-LICENSE.txt`). |
| `og.png` | Link-preview image for chats and social posts. |
| `_headers`, `404.html` | Cloudflare Pages caching/security headers and the not-found page. |
| `tests/core.test.js` | Rule and solver tests, including a full brute-force check of the solver. |

## Develop

No build step and no dependencies.

```
node tests/core.test.js
```

Before launch, set `EPOCH` in `core.js` to launch day so it becomes puzzle #1. On every release, bump `VERSION` in `sw.js`.

## Deploy

Cloudflare Pages, connected to this repo: framework preset "None", build command empty, output directory `/`.

## Hosting on Cloudflare Workers (free, no card)

`wrangler.jsonc` + `worker.js` serve the game files and send `/api/*` to the leaderboard code
(`functions/api/[[path]].js`). `.assetsignore` keeps code, tests and tools private.

1. Workers & Pages → the `runnel` Worker is connected to this repo; every push to `main` deploys.
2. D1 database bound as `DB` (Settings → Bindings). If none is bound, Cloudflare creates one on the first deploy.
   Tables create themselves on first use.

How scores stay fair: the server replays every pour on the published map in `maps/`
(built by `node tools/build-maps.js`; regenerate before 2029). Accounts are a name plus a secret
key stored on the phone; no email or password. Tests: `node tests/core.test.js`, `node tests/api.test.mjs`.
Local run: `npx wrangler dev`.

# Runnel

A daily river puzzle by Spry. Place two stones, pour water, carve the longest river. Everyone gets the same map each day (UTC).

## Rules

- Water starts on the square you pour on (it counts as 1).
- Each step, water moves to every up/down/left/right neighbour that is dry, not a stone, no higher than where it is, and tied for the lowest such height. Ties split the river.
- All moves in a step are chosen together, so the result never depends on order. Rivers that meet merge; every wet square scores once.
- You can't pour on a stone. You get 3 pours a day; your best counts. Moving stones is free.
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

## Leaderboards and names (free, no card)

The game works fully without this; leaderboards switch on once it is set up.

1. Cloudflare dashboard → **Workers & Pages** → **D1** → **Create database**, name it `runnel`.
2. Open the Runnel Pages project → **Settings** → **Bindings** → **Add** → **D1 database**: variable name `DB`, database `runnel`.
3. Redeploy (push any commit, or **Deployments → Retry deployment**). Tables are created automatically on first use.

How it works: `functions/api/[[path]].js` replays every submitted pour on the published map in `maps/`
(built by `node tools/build-maps.js`; regenerate before 2029), so scores can't be faked. Accounts are a
name plus a secret key stored on the phone; no email or password. Test locally with `node tests/api.test.mjs`.

# How we work on Runnel (read this first in a new chat)

The owner builds from a phone only, in cloud sessions with tight usage limits. Read `docs/HANDOFF.md` (status) and this file (method) before doing anything.

## The owner's rules
- Keep replies short. Work one step at a time.
- **No need to ask first** (owner, Dec 15 2026): go ahead on this project, including merging and deploying, and tell them afterwards. Say plainly when something is blocked; never work around a block.
- Always make it better than the brief. Play-test it yourself like a first-time player and fix your own mistakes before reporting.
- Keep it simple, easy and fun. Nothing cheap-looking or "vibe-coded".
- Save usage (see the end of this file).

## Shipping a change
1. Branch off `main`. Never commit straight to main: merging to main deploys live (Cloudflare Workers Builds).
2. Make the change. Bump `VERSION` in `sw.js` (`runnel-vNN`), and `BUILD` to the same number in `core.js`, `app.js` and the `runnel-build` meta tag in `index.html`.
3. Test locally:
   - `ROOT=$PWD PORT=8771 setsid nohup node tools/dev/devserver.mjs &`. The dev server sends the live Content-Security-Policy from `_headers`, so inline scripts break here the same way they would live. It also runs the real `/api` on SQLite.
   - Chrome is at `/usr/bin/google-chrome`. Playwright's own browser downloads are blocked, so pass `executable_path` when launching.
   - Run `node tests/api.test.mjs` (21 tests) and `node tests/core.test.js` (34 tests, slow).
   - Run the browser checks in `tools/dev/g_*.py` (first visit, tutorial, full trail, lose a level, landscape, small screen). They target port 8767, so change the port, and use only `['chromium']`.
   - Run `python3 tools/dev/review/smoke.py`, which covers the mode picker, Rush, a Practice win, the menu and Badges.
   - Look at screenshots yourself with the Read tool.
4. Push. Open the PR with `gh api repos/ryqeun/runnel/pulls -f title=… -f head=BRANCH -f base=main -F body=@file`, then merge with `gh api -X PUT repos/ryqeun/runnel/pulls/N/merge -f merge_method=squash`. Plain `gh pr` and `git push --delete` may be refused by the session proxy; deleting branches is blocked, so ask the owner to do it.
5. Wait for the Cloudflare check: `gh api repos/ryqeun/runnel/commits/main/check-runs`. Then confirm the new `VERSION` at `https://runnel.ryqeun.workers.dev/sw.js?x=NN` in the browser (WebFetch caches for 15 minutes).
6. Before/after screenshots for PRs: run `tools/dev/review/before_after.py PORT OUTDIR` against a `git worktree` of main and against the branch. Put the pairs in `docs/screens/DATE/`; that folder is in `.assetsignore`, so it isn't deployed.

## Review rounds (strict AI testers)
This is how quality was pushed up (round 1 averaged 74, round 2 78, round 3 74.5 when blind). The goal is every tester in the high 80s.
1. Freeze the build under test: `mkdir /tmp/snapRN && git archive HEAD | tar -x -C /tmp/snapRN`, then serve it on its own port (8781, 8782, 8783 and so on) with `tools/dev/devserver.mjs`. Testers never see your edits mid-round.
2. Copy the toolkit: `mkdir -p /tmp/rt && cp tools/dev/review/h.py /tmp/rt/`. Set `RUNNEL_URL` in it to the round's port. Copy `tools/dev/review/brief.md` to `/tmp/rt/brief.md` and fill in PORT and snapRN.
3. Launch the four roles in `tools/dev/review/roles.md` as background agents at the same time. Add the auditor if a score looks off.
4. **Keep it blind:** never tell testers their previous scores or what you changed. That anchors them upward. Testers must cite evidence (a screenshot, quoted text or file:line).
5. While they run, fix what you already know. As each report lands, fix every [BUG] first, then the "To reach 90" items, re-test locally, and ship.
6. Tell the owner the scores honestly (blind rounds score lower) and what was fixed, in a few lines.
7. Limits to remember: AI testers can't hear sound or feel haptics, they solve puzzles far too easily, and they share the builder's blind spots. Real players beat any score: suggest 3–5 real people when it matters.

## Share card and preview image
- The share text is built in `share()` (app.js; `shareText()` sends it): `Runnel #N  x/y 🔥`, one row of squares per level followed by the level name, the brag line, then `host/?N`. The `?N` gives each day a new address, so chat apps fetch a fresh preview.
- `og.jpg` comes from a real board. Run `python3 tools/og/capture_board.py` (it solves today's Beginner on the local server and screenshots `#board` with the fires out), copy the result to `tools/og/board.png`, then run `python3 tools/og/render.py` to render `tools/og/og.html` into `og.jpg`. Bump `og.jpg?v=N` in `index.html` whenever the image changes.

## Saving usage (owner's request)
- Testers are the big cost: about 110–160k tokens each. Use 4 merged roles, not 7, and the shared toolkit so they don't write browser boilerplate. Cap them at about 25 tool calls and 300-word reports.
- After a round, re-check only what changed (your own smoke run, or one tester on the changed area) instead of a full round.
- Start a fresh chat once a chat gets long. Everything needed is in this file, `HANDOFF.md`, `PROCESS.md` and Graphify memory.
- Batch many actions into one script per tool call. Take small screenshots (device_scale_factor 1) and look only at what you need.

## Where things are
- Game: `index.html`, `style.css` (patch layers are added at the end; newest wins), `app.js` (one IIFE), `core.js` (maps and engine, shared with the server), `worker-gen.js` (builds maps off the main thread).
- Server: `functions/api/[[path]].js` (scores, names, board, transfer/claim/rotate/check). D1 tables are created on cold start (the SCHEMA list).
- Pre-built daily maps: `maps/YYYY-MM.json`. Extend them with `node tools/build-maps.js YYYY-MM YYYY-MM` (about 15 minutes a month), then raise `AG_TO` in `core.js`.
- Docs: `HANDOFF.md` (status and open items), `PROCESS.md` (history and the old tester prompts), `REFERENCE.md` (generated by `node tools/gen-docs.mjs`), this file.

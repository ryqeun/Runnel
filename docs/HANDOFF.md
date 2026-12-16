# Runnel: status and next steps

> **New chat? Read `docs/WORKFLOW.md` first** (how we ship, test and run the strict tester rounds), then the newest dated section at the bottom of this file (latest status, now `runnel-v64`). The sections below it are older history.

## Handoff, 2026-12-12

Live: https://runnel.ryqeun.workers.dev (Cloudflare Workers, auto-deploys on push to `main`). Current service-worker version: `runnel-v46`.

## The game now
- Drip (a water drop) sits on a fixed square. Tap squares to place stones, press **Pour** (or tap Drip). Water rolls to the lowest neighbour, splits on ties, crosses flat ground, never goes uphill. Goal: reach every campfire (put it out).
- Daily trail, shown to players as Beginner, Intermediate and Pro (internally `b`, `i`, `p`): Beginner (5×5, 1 stone, 2 fires, 4 tries, arrows shown), Intermediate (7×7 + rocks, 2 stones, 3 fires, 4 tries, no arrows), Pro (8×8 + rocks + holes, 3 stones, 4 fires, 3 tries, no arrows; 2 stones and 3 fires before 2026-12-15).
- The guided intro ends with a second tiny map that shows water splitting on a tie.
- Finishing a map (every fire out, or all its tries used) opens the next. A lost map shows its answer and counts as not cleared, but the later levels still open (owner's call, Dec 14; client `mapOpen`/`trailState`, server `PREV` check). Leaderboard: most fires out, then fewest tries.
- Share text: Wordle-style squares per try + solve time + 💡 if a hint was used.

## Menu and settings (v1.1, branch ui/menu-settings-polish)
- The header's right button is **Menu** (three lines). It opens a short list: Stats, Leaderboard, Collection, More to play, Settings, How to play. Stats and Settings open only when tapped (sub-screens in the same sheet, with a back arrow; Escape goes back).
- Settings: 7 real switches (`role="switch"`) in three groups (Sound and touch, Display, Comfort) plus Auto/Light/Dark and Normal/Fast/Instant option buttons; leaderboard name and back up/restore under Your data. Every change applies at once.
- Desktop side panels no longer show stats (countdown + today's best; Rush + practice).
- Results: new badges show under the verdict; tries distribution moved to Stats. Win line varies by map and tries (`winLine`).
- Leaderboard rows read "8 fires · 3 tries"; unnamed players show a stand-in like "Swift Otter" (`aliasFor` in the API, from the player id). Top ten badge needs 10+ players.
- Toast is a popover at the top, so it shows above sheets and never covers bottom buttons.

## Map generation (core.js)
- `GARDEN` config, `gardenFor`, `makeGarden`, `makeDaily`.
- From 2026-12-13: Map 1 is guess-resistant (`maxGuess 0.12`); Maps 2–3 are "deep" (long bare path, no stone beside Drip, a stone only the rerouted water reaches) and **anti-greedy** (`greedyWins` must fail: "block what you see" can't win).
- Intermediate is anti-greedy for every day through **2028-12-31** (`AG_TO` in core.js), the end of `maps/`. An Intermediate map takes about 3 s to build now that Pro has its own faster rule.
- **Pro from 2026-12-15 (`PRO_FROM`, `PRO` in core.js):** 3 stones, 4 fires, at most 2 answers, a real reroute, and anti-greedy on every day with no end date. Uses `riverSets` (only stone sets that touch the water), so a Pro map takes about 1 s to build. Pro is built through 2028-12: `node tools/build-maps.js 2026-12 2028-12 p` rebuilds only Pro and keeps the other levels from the files.
- **Level curve from 2026-12-16 (`CURVE_FROM`, `CURVE`, `curveDaily` in core.js):** Beginner 5×5, 2 stones, 3 fires, arrows, guess-resistant and deep 4; Intermediate 7×7, 2 stones, 3 fires; Pro 8×8, 3 stones, 4 fires, exactly one answer, at most 1 fire wet before any stone. (Round H player on a 1-stone Beginner: Beginner 2/10, Intermediate 5, Pro 6, so Beginner got a second stone and Pro one answer.) Curve maps skip the old river solver (`quick`), so a full rebuild takes about 3 minutes. Intermediate and Pro are deep, anti-greedy and `far: 2` (every dry fire is at least 2 squares from the bare water, so you can't just nudge the stream over). A day with no such map relaxes step by step and then tries `seed~1`, `~2`. This replaced the Dec 17 `HARD` maps (4 and 5 stones), which the user found too hard while the old maps were too easy. Phones keep curve maps as `pz:v5:`, and the app fetches `maps/*.json?v=BUILD` so no stale month file is used. Rebuild: `node tools/build-maps.js 2026-12 2028-12` in 4 parallel ranges.
- **To extend past 2028:** raise `AG_TO`, then run `node tools/build-maps.js 2029-01 2029-12` (about 2 min a month; run months in parallel), and commit `maps/` and `core.js`.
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
| A (Dec 14, jsdom only) | 63 | 57 (UI/a11y 61) |
| B (Dec 14, jsdom only) | 68 | 67 (UI/a11y 64) |
| C (Dec 14, jsdom only) | 67 | 68 (UI/a11y 66) |
| D (Dec 14, jsdom only) | 60 | 71 (UI/a11y 65) |
| E (Dec 15, jsdom) | 68 | 65 (UI 68) |
| F (Dec 15, real browser) | 68 | 70 (UI 67) |
| H (Dec 15, real browser, 1-stone Beginner) | 66 | – |
| I (Dec 15, real browser, curve) | 68 | 74 (combined engineer/UI) |

Full history, verbatim tester prompts and all measurements: `docs/PROCESS.md`. Every element/setting/key/function: `docs/REFERENCE.md`.

Rounds A and B ran with a jsdom harness (/home/claude/harness), because a real browser download was blocked in this sandbox; testers could not see pixels, animation or touch. Rounds C and D used fresh testers each time. Scores stalled in the mid 60s, so work stopped there.

Still open from round D (not fixed): water path contrast on mid heights (under 3:1), focus not moved after the start screen, no "See the answer" button on the board after a loss, Yesterday building Pro on the main thread, the countdown wrapping to 23:59 with results open at midnight, a tap on Drip pours at once, the "water skips wet squares" rule isn't taught, and the CSS override layers / dead features. A tester also found Beginner's live arrows give the answer away.

Goal is 95+. AI testers solve every map on the first try, which caps "fun and challenge" near 58. Real human testers would give a truer read on difficulty.

## Next steps, by impact
1. Done 2026-12-12: Intermediate and Pro hard maps now run through 2028-12 (see above).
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

## Dec 14 update (branch improve/high-80s)
- A loss no longer blocks the day: the next level opens, the lost one shows ✗ and its answer, and the results open on the answer once every level is finished.
- Tries are saved before the water animation; scores wait in an outbox and resend when back online; the solve clock pauses on the start screen, dialogs and hidden tabs; rank ties use fewest tries.
- Saved data is checked on load (wrong kinds fall back, stones on Drip/fires dropped, each try recounted).
- Stones can't be dragged onto Drip or a fire. Midnight waits until you finish a try. Stats never build maps.
- Server: others' stones only sent once you've finished that map; bad JSON is a 400.
- Look: drawn icons instead of emoji on results/start, stronger contrast (arrows, rings, water edge, dark outlines, height-3 numbers), focus vs selection distinct.
- Still open, by points lost: maps too easy for strong solvers (needs map regeneration); results screen carries too many reward systems (drops, levels, badges, skins); dead code and Round-N CSS layers; no rate limit on player creation.

## Dec 15 update (rounds E and F)
- Harder Intermediate and Pro maps now start on 2026-12-17 (`HARD_FROM` in core.js; maps/2026-12.json rebuilt for i and p, days before the 17th unchanged). Map files run out at the end of 2028: rebuild before then.
- Round F testers played in a real browser (remote cloud browser) on a public test copy of the branch (raw.githack.com, pinned to a commit; no leaderboard there). The browser is shared, so testers ran one at a time and later ones arrive as returning players.
- Round E (jsdom only): player 68, engineer 65, UI 68. Round F (real browser): player 68, UI 67, engineer 70.
- Still open, by impact:
  1. Rate limits on POST /api/score and /api/name, and no anonymous account per score (a bot can fill the board). Needs a Workers rate-limit binding or a small D1 table.
  2. Idempotent accounts: client-made id so a lost first reply doesn't create a second player; 401 on a bad token.
  3. Versioned asset URLs in the service worker shell so a slow load never mixes versions.
  4. A bigger win moment, a 3-card help, one icon set with a key, one word ("maps") everywhere, desktop layout with the status above the board.
  5. Dead code: fog, bonus goals, challenge links, BLOCK, winNeed, unused core exports.

## Dec 15 evening update (rounds G to I, PR #5, live as build 58)
- Owner said the shared link looked cheap and the levels were "a no brainer" then "so hard". PR #5 shipped: new share preview (`og.jpg`, title, description), plain share text, the level curve from 2026-12-16 (see Map generation), spam limits, and many copy fixes.
- Round I player (real browser, curve maps): 68, "these now feel like real levels"; Beginner 2, Intermediate 4, Pro 6 to 8 out of 10 for difficulty. Round I engineer/UI: 74 (visual 80, interaction 78, perf 85, a11y 74, responsive 77, copy 66, code 62).
- Fixed after round I: the wet-square rule is now taught, a toast explains holes the first time, "Not a drop wasted" removed, the copy toast shows the share line, the status row waits for the water to finish.
- Still open, by impact:
  1. Results screen is crowded (trim to verdict, tiles, share, next).
  2. Accessibility: decorative mini boards are focusable, rocks are buttons, a stray "▾" text node, two h1s, hint highlight vs focus outline.
  3. Trail dots may still show a result before the water finishes; stale arrows on Beginner after a stone; desktop shows the countdown twice.
  4. Code health: split app.js, remove dead features (see Next steps 3).
- Test copies: branches `preview/curve` and `preview/curve2` are throwaway test branches for raw githack links (not merged). Safe to delete once no tester needs them.
- Check on 2026-12-16 that the first curve day plays fine on the live site.

## Ideas for later: sharing (from the "Contagious" reel, Dec 15)
People share what makes them look good, and the shared part has to look great. Round K puts this into the share text (a clear brag such as "Perfect day" or "Pro on the first try", plus the streak) and the picture card (the streak in place of the date). Not built yet, kept simple on purpose:
- A monthly recap card ("Runnel December": days played, longest streak, Pro first-try count, your most common river shape), in the spirit of Spotify Wrapped.
- A one-picture day card with all three levels, as an option beside the single-level postcard.
- Show a friend's streak next to yours when you open their challenge link.

## Pro difficulty rules (round K, Dec 15)
- From `HOLE_FROM` (2026-12-17) a Pro map's bare water, or a near miss, falls into a hole, and the answer steers clear (`holeTrap` in `gardenFor`).
- From `HOLE_FROM` to `DEEP_TO` (2027-03-31) the answer also needs two stones on squares the bare water never reaches (`hidden: 2`) and a river that splits at least twice (`forks: 2`). About 3 in 4 days meet both; the rest step down the ladder in `curveDaily`.
- Maps after `DEEP_TO` were built without the deep rule. To extend: move `DEEP_TO`, then rebuild those days with a per-day script (about 6 s a Pro day, 4 in parallel). `tools/build-maps.js` with `p` rebuilds whole months.

## Dec 15 update (branch polish/river-stones, PR not merged yet)
Built on `next/results-a11y` (the unmerged results/a11y + water/stones work) with `main` merged in, so it carries the live content policy. Service-worker version `runnel-v60`.
- **River:** one SVG stroke grows square by square from Drip (no bars or joint dots); slimmer so arrows and numbers stay visible; Drip gets a cream edge on water; the leftover water-front dot is cleared when the pour ends.
- **Stones:** pebble art; a placed stone drops in with a small squash (`land`), a picked-up one floats up and fades (`liftOff()` in app.js, `.s.liftoff` in style.css). Fire-out: the flame sinks over 0.65 s, steam rises over 1.3 s.
- **Numbers:** sized from the square (`--cs`, set on the board by `drawRiver`): about 30% of a square, 13 px minimum; tutorial boards too.
- **No layout jumps:** the message line always holds two lines, the stone row keeps its height when the tray empties. Messages were shortened to fit two lines (tries left now live only on the dots, labelled "3 tries").
- **Landscape/tablet:** the status row switches to the short "0/2" whenever its column is narrow (container query); tablet portrait caps the board so Pour and the stones fit without scrolling.
- **Dev:** `tools/dev/devserver.mjs` now sends the same Content-Security-Policy as `_headers`; the Playwright scripts seed the current "seen the intro" keys. Before/after screenshots: `docs/screens/2026-12-15/` (not deployed, see `.assetsignore`).
- Stale test branches `preview/csp`, `preview/curve`, `preview/curve2` still need deleting by hand: this session's GitHub access refused branch deletion.
- **Share (Dec 15, later):** the link preview `og.jpg` is now made from a real board screenshot (`tools/og/board.png` + `tools/og/og.html`; image URL carries `?v=2` so apps re-fetch it). The result text is Wordle-style: `Runnel #N  x/y 🔥`, one row of squares per level, the brag line, then the bare domain.

## Dec 16 status (branch fix/modes-and-polish, not merged yet)
Rounds of strict AI testers (prompts in /tmp only; recreate from this list): R1 avg 74 (eng 80, player 78, puzzle 72, UI 70, QA 70); R2 avg 78 (QA 83, player 80, fun 79, eng 77, UI 76, motion 76, puzzle 74). R3 runs blind (no prior scores in the brief) with 4 merged roles: player+fun, puzzle, UI+motion, engineer+QA, plus an auditor.
Done on this branch:
- **Modes:** the level chip opens one picker: Today (3 levels), Rush, Practice. Rush/Practice removed from the menu, help, results and the side panel. "Yesterday's answer" removed from the menu.
- **Practice:** a ladder by wins (`practiceStep`): 5x5 → 7x7 → 7x7 with rocks → 8x8 with rocks and holes; arrows stop after 3 wins; a win gets a win card and "Next map". `R.makePractice(seed, size, tier)`.
- **Rush:** strict clock (+2 s per perfect map, max +30 s); harder maps as the run goes (`rushStep`); combo ×10 with a "Combo ×n!" pop; an empty pour costs 3 s; 3-2-1 countdown on a scrim, Pour shows "Get ready…" and input is locked; each run has its own id (no double countdowns); score bands 400/900/1400; badges at 600/1200.
- **Maps off the main thread:** `worker-gen.js` also builds Practice/Rush maps; `premake()` builds the next map while you play, `takeMap()` falls back to building in place.
- **Accounts:** backup codes never contain the secret key. "Move to another phone" makes a one-time ticket (`/api/transfer`, 24 h); `/api/claim` moves the name, and the phone sends the new key it picked (`next`), so a lost reply can be retried. Each phone rotates its key once (`/api/rotate`), which retires keys inside old backup codes. Restore keeps this phone's account unless a ticket is claimed. Nicknames get a number ("Clever Otter 42").
- **Look and motion:** sheets transition in and out (`@starting-style`); Back closes the top sheet (one history entry); menu pages slide; stone drop with squash and a float-away on pick-up; the flame sinks, then steam and a smoke curl (same on every square); a near-miss fire flares; the win card springs in; one confetti burst; no hover lift (it flickered under a resting pointer); numbers sized from the square (`--cs`, grid rows `minmax(0,1fr)`); dark board dimmed.
- **Screens:** rewards and rank shown on the results card; Badges page (menu) with 16 curated badges on 4 shelves, Lucide icons (vendor/LUCIDE-LICENSE.txt), progress bars, sticky details; leaderboard name card, ties "=2", top-3 colours; tries chart with labels; start screen offers Rush once the day is done; "How to play" opens the rules.
- **Share:** a new link each day (`/?N`) so chat apps fetch a fresh preview; "Save to phone" for the picture; the picture uses the real grid size, "Perfect!" only for first-try wins; og.jpg is a real board with put-out fires.
- **Splash/PWA:** manifest background #731D27 (matches the icon plate), transparent board icon for "any".
- Tests: 21 API tests (move codes, rotation), 34 core tests.
Still open (from testers): split app.js and dedupe CSS layers; shared radius/type tokens; graded hints that name the missed fire; share picture covering all three levels.

## Dec 16 night: hardest-of-several maps (build 65)
- **Generator:** from `GEN_FROM` (2026-12-17) to `GEN_TO` (2028-12-31), `curveDaily` calls `pickHardest`: one pass over the land collects several valid maps (`GEN`: Beginner 16, Intermediate 10, Pro 8) and keeps the best by `hardness()`. Intermediate and Pro first require `together` (no stone-by-stone route to the answer that never loses a fire, `stepwise()`), then fall back to the old ladder. `DEEP_TO` (Pro's two hidden stones and two splits) now runs to 2028-12-31.
- **`hardness()`** measures `space` (stone setups that change the water), `sols`, `hidden` (answer stones the bare water never touches), `forks`, `weak` (stone-by-stone solvable), `hill` (exact win chance of a player who keeps any stone that puts out one more fire), `greedy`. Score = ln(space+1) + 0.6·hidden + 0.3·forks − 6·hill − 4·weak − 0.8·(extra answers) − 3·greedy. Check a day: `node -e "R=require('./core.js');console.log(R.makeDaily('2027-01-05','p').hard)"`.
- **All 746 days from 2026-12-17, old → new:** Beginner hill-climber win 55% → 21%, "block what you see" wins 643 → 97 days (still the gentle level, arrows on). Intermediate setups to think through 33 → 55, stone-by-stone solvable 354 → 0 days. Pro stone-by-stone 558 → 0 days, greedy wins 15 → 0, always one answer.
- **Speed:** `wetOf()` is a buffer-reusing copy of `simulate()` that returns only the wet squares (identical on 7,400 checked cases); `riverSets` uses number keys and returns each set's water. About 3× faster. A Pro day ~5.5 s; a full rebuild (`node tools/build-maps.js 2026-12 2027-12` and `2028-01 2028-12` in parallel) ~45 min on 2 cores.
- Days before 2026-12-17 are byte-identical in `maps/`. Phones keep the new maps under `pz:v6:`.
- **Win card redone:** soft layered card, a check badge that draws itself, the board dims gently behind it, smoother spring in and lift out, no gold ring flashing round the board (softer glow while Next waits). Toast: frosted pill with a small spring. Dark mode and reduced motion covered.

## Dec 16 morning: owner's bug reports + tester round 4 (build 66)
- Tutorial / hint glow no longer sits above the water layer (`.cell.glow` had z-index 2 over `.river`): the glowing square now shows the water running through it. The intro sheet fits its content (no empty bottom), and its last page is a real summary: check badge, the three levels as cards, three tips.
- Water sound redone: `flowSound(n, stepMs, lead)` lays the whole pour out on the audio clock at once (a soft running-water bed lasting exactly as long as the water runs, plus one rising bubble per step), measured within ~20 ms of each square lighting. Used by the pour, the tutorial and the replay; `stopFlow()` cuts it when a pour is interrupted.
- Win card sits in the upper part of the board with a lighter wash so the water path stays visible; shows 1.45 s; badge and check start together. Miss messages are shorter and kinder. Results say "first try on every level" / "N tries in total".
- Testers (2, Sonnet, capped at 25 calls each, ~93k tokens each): puzzle expert/engineer 80, casual player/designer 80. The expert could not solve Pro 2026-12-17 in 3 tries and had to look up the answer; it called Pro "clearly harder" but slightly guessy.

## Dec 16 morning: board art pass (build 66)
- How to play / board: Drip's old "water starts here" disc (`.cell.src .w`, with a cream ring) still drew under the SVG river, so the river poked out behind Drip. It is hidden on SVG-river boards; `drawRiver` now draws a pool under Drip (`.river .pool`) so the river runs out from under it. The water front is a glossy bead (per-SVG radial gradient, `riverIds`); the water's end shows ripple rings.
- Fire (`FIRE_SVG`): three flame layers flickering out of step, glow, sparks, log ends. Put out: the flame is pressed down, steam bursts (4 puffs), embers fade, then smoke puffs keep rising and drifting (`.fx-smoke` circles, looping) instead of a static white curl.
- Stones larger (116%) with a squash landing and a dust puff (`.cell.settle::before`). Rocks: a faceted boulder pair (SVG data URI) on stony ground. Holes: earthy rim, deep centre, a water swirl when wet (`.sk::before`).
- The newest art lives in the last block of `style.css` ("board art pass"); earlier layers are overridden there.

## Dec 16 late morning: profiles, sheets, leaderboard, start screen (build 67)
- **Profile pictures:** 20 Open Peeps avatars (Pablo Stanley, CC0; generated with DiceBear, SVGO-optimised) in `icons/av/`, licence in `vendor/LICENSE-open-peeps`. Server: `players.av` column added once (meta `av1`), `postName` takes `av` (0-19), board rows return `av` (default `avFor(uid)`, same hash in app.js). The name sheet is now "Your profile": picture grid + name + a dice that rolls a fresh random nickname each press (the old "Use a nickname instead" always gave the same per-phone alias, which looked broken). Save shows a busy state; the sheet closes before the board reloads (no flicker).
- **Leaderboard:** the old list stays dimmed while the new one loads (no shrinking sheet), skeleton rows on first load, rows rise in, an empty state with your picture, medals for the top 3, a sliding pill on the tabs (`segSlide`). Stale responses are ignored (`loadBoard.n`).
- **Sheets:** hairline border, soft shadow, grab handle, blurred backdrop, spring slide-up; close buttons draw a true centred X (two bars) instead of the "×" letter. Menu groups lost their heavy outline.
- **Start screen:** opaque from the first frame (the game no longer shows through while it fades in), terrain-line background, staggered arrival, the three levels joined by a dashed trail.
- Tray stones are drawn a little lower so they sit level with Undo/Reset (owner saw them "sitting high"; not reproduced exactly).

## Dec 16 midday: no more sheet flash, About page, player IDs (build 68)
- **The flash on every sheet open/close:** the browser's own close transition (overlay/display allow-discrete) dropped the sheet out of the top layer for a frame, so it rendered at the bottom of the page with a broken layout. Now `closeDlg` adds `.closing` (keyframe slide-out while still open) and calls `close()` after 230 ms; Esc goes through the same path (`cancel` handler); `openDlg` cancels a pending close. All dialog transitions are off; motion is keyframes only (`dlgIn`/`dlgOut`, `bdIn`/`bdOut`). Always close sheets with `closeDlg`, never `d.close()`.
- **Player ID:** `pidOf(uid)` (app.js and the API, identical) gives a short public ID like `41RH-J2V0`, shown in the profile (with Copy), under your name on the leaderboard, and when you tap a Day-total row. Board rows carry `pid`. It can't be turned back into the private uid.
- **About (tap the logo or RUNNEL):** socials (Instagram, YouTube, TikTok, X, email; fill `SOCIAL` in app.js, empty ones say "Coming soon"), Terms of use, Privacy, Credits as expandable cards (`DOCS` in app.js, dated 16 December 2026). Not legal advice: have someone check them before the game grows.
- **Text:** level description is now chips (fires in red, stones, rocks/arrows, holes, tries); new rocks/holes get a heads-up card (`headsUp`) instead of a toast; How to play is a goal card, 3 numbered steps and tip cards; short labels never wrap (names ellipsis, "You appear as" removed); leaderboard fire counts are red. Buttons, chips and the board got depth (bevel, press-in).

## Next up (Dec 16)
1. ~~Deeper daily puzzles~~ done (above). Have 3–5 real people play Dec 17+ Pro: AI testers can't judge difficulty. If Pro proves too hard, lower `GEN.p.want` or drop `together` for Pro and rebuild from the next unplayed day.
2. **A share picture of the whole day**, covering all three levels (`drawPostcard`).
3. **Code health:** split `app.js` into modules and merge the CSS patch layers into shared radius and type tokens.
Then run a blind review round (docs/WORKFLOW.md) and aim for every tester in the high 80s.

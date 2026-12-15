# How Runnel was built

This is the full record of how Runnel was made: who asked for what, what was decided and why, how it was tested, the exact prompts given to the AI testers, the measurements that drove changes, and the open-source pieces used.

- Every element, setting, saved key, function, badge, sound, style token and API route is listed in **`docs/REFERENCE.md`** (generated from the code with `node tools/gen-docs.mjs`).
- Current status and next steps are in **`docs/HANDOFF.md`**.

The owner (Spry studio) builds from a phone only; all code was written, tested and shipped by Claude in a cloud workspace, with the owner directing. Standing rules from the owner throughout:

- Keep everything simple, easy to understand and fun. Never annoying.
- Ask before anything public or irreversible; say plainly when something is blocked.
- Play-test it yourself like a real newcomer and fix your own mistakes before reporting.

---

## 1. Timeline

### Phase 1: the original river game (before 2026-12-12)
The owner asked for an original, unique free daily puzzle web game. The first version, "Runnel", was a river puzzle: pick where water starts, place up to two stones, make the longest river. Built over many requests:

- **Core:** a plan doc, brand colours, a beginner-friendly tutorial, difficulty levels, grades, ranks, river "shapes" (DNA), fog of war, bonus goals.
- **Retention:** rewards (drops, levels, skins, badges), a collection, leaderboards with usernames, sharing, light/dark mode, a desktop layout.
- **Hosting:** a public GitHub repo `ryqeun/Runnel` and Cloudflare Workers + D1 at `runnel.ryqeun.workers.dev`.

Reviews by Gemini and GPT were requested with a test prompt. Neither actually played: GPT couldn't load the site and Gemini read only the text. Their verified points were fixed: the flat-ground rule wording, grade wording, server-side tries cap and unlock order, and the countdown placeholder.

### Phase 2: "a think game" and the daily trail
The owner said it no longer felt like "a think game" and that results were cluttered. Fog was removed, because a simulation showed fog plus 3 tries made random players win only 2–4% on the bigger maps, which is luck, not skill. A **daily trail** of three maps (Easy, Medium, Hard) was added: win one to unlock the next.

### Phase 3: second visits, desktop, vibration
- **"Opens and does nothing" on a second visit:** a start screen (splash) was added for returning players, with Play / Continue / See results.
- **"Desktop mode looks blank and cheap":** a wide-portrait layout was added.
- **"Vibration doesn't work":** vibration pulses were lengthened, and a note explains that in-app browsers block it.

### Phase 4: "I still don't understand the game" → water the flowers
The owner asked for a "dumb" tester and permission to change the whole structure. The game was redesigned:

- Drip sits on a **fixed square**, there are targets to reach, and you place stones and Pour.
- **Why:** "pick a start + longest river" needed explanation. "Get water to every target" is understood instantly.
- A new generator (`GARDEN`, `gardenFor`, `makeGarden`) makes every map need stones, with only 1–3 answers.
- A naive tester understood it within 30 seconds but found Maps 2–3 luck-based. Fixes:
  - same setup twice doesn't cost a try
  - hints place a correct stone
  - consistent counts
  - Map 1 got a live preview

### Phase 5: flowers → fires
The owner said flowers felt "too feminine" and wanted something everyone likes. Asked to pick "the absolute best", Claude chose **campfires to put out**:

- Everyone knows water beats fire.
- A fire fizzling into steam is a satisfying payoff.
- 🔥 reads well in a shared result.

The fire is an SVG with a flickering flame on crossed logs. When the water reaches it, it snuffs out into a steam puff and the logs char.

### Phase 6: sound bug, "looks vibe-coded", GitHub libraries
- **Sound kept playing after leaving the browser.** Fix: `hushAudio()` on `visibilitychange`, `pagehide`, `blur` and `freeze`. It stops the music timer and suspends the AudioContext, and `tone()` refuses to play while `document.hidden`. Verified with a test that counts sounds created while hidden (0).
- **Open-source pieces were added** (see section 5):
  - iPhone haptics (switch trick from tijnjh/ios-haptics)
  - ZzFX sound effects
  - canvas-confetti
- **QA agent fixes:**
  - losing a map no longer ends the day
  - one-tap Wordle share
  - tries chart
  - real Skip button
  - tap Drip to pour
  - cleaner header and results
  - fire wording everywhere
  - landscape fit

### Phase 7: "too easy" → make it think
Research plus measurement showed two problems:
- Arrows updated live as you placed stones, which gave you the answer for free.
- Guessing on Map 1 won 87% of the time.

Fixes:
- Arrows show the bare land only.
- Map 1 is guess-proof: at most 1 in 8 path squares works (`maxGuess 0.12`).
- Maps 2–3 are "deep": a bare path of 6+ squares, no stone beside Drip, and a stone that only the rerouted water reaches.
- Map 3 has 3 tries.
- Hints point instead of place.
- 💡 marks hint use in the share.
- Phones load ready-made maps.

### Phase 8: scoring rounds toward 95 (see section 3)
Six rounds of fresh, brutally honest testers: a new player and a principal engineer/designer, each scoring 0–100. Between rounds, Claude fixed everything they found. Key changes:

- **Round 2:**
  - maps load from files or a Worker, so there are no freezes
  - no arrows on Map 3
  - live fire counter
  - SVG fire icon
  - split rule in the tutorial
  - one primary colour
  - 44px targets
- **Hotfix:** a self-reference crash (`var M = opt.map || { w: M.w …}`) in the tutorial-picture code blocked the intro, the start screen and offline install. It was fixed, and errors are no longer swallowed by the map-loading promise.
- **Round 3:**
  - arrows only on Map 1
  - atomic tries limit on the server
  - win moment before Next
  - floating greeting
  - landscape two-column layout
  - Wordle-style stats
  - README rewrite
- **Round 4:** anti-greedy generator (section 4), global `[hidden]` rule, bigger readable heights, slimmer water, focus rings, per-map legend.
- **Round 5:**
  - one continuous water stream (each square draws its own half of every link)
  - "All fires out!" headline
  - solve times
  - streak on the start screen
  - help pictures with fires
  - calendar shows only your weeks
- **Round 6:**
  - honest solve clock (from opening the map, paused off screen)
  - tutorial uses the real Pour button
  - Map 1 arrows show a blocked square's new way
  - "Shared!" confirmation
  - exact Rush rules
  - inert main behind the start screen
  - confetti loaded on demand
  - unified wording
  - whole-word name filter

Round 6 testers were stopped because of the usage limit.

---

## 2. How each problem was found and fixed (method)

1. **Reproduce:** a Playwright script plays the game exactly like a person (phone viewport 390×844, touch) and takes screenshots that Claude looks at.
2. **Measure:** for difficulty, Node scripts run the engine over many days (guess-win rates, greedy-win rates, solution counts, generation time).
3. **Fix in the smallest place:** each change is a targeted edit, checked with `node --check`.
4. **Re-run the checks:**
   - first visit and return in Chromium, Firefox and WebKit (`g_first.py`)
   - full 3-map trail (`g_trail.py`, also on a future date)
   - losing a map (`g_lose.py`)
   - tutorial (`g_tut.py`)
   - layouts (`g_land.py`)
   - sound-while-hidden (`g_hide.py`)
   - main-thread freezes (`g_perf.py`)
   - API tests
   - engine tests
5. **Ship:**
   1. bump `VERSION` in `sw.js`, and the matching `BUILD` number in `core.js`, `app.js` and the `runnel-build` meta tag in `index.html` (a mismatch reloads the page once)
   2. commit and push to `main` (Cloudflare builds and deploys automatically)
   3. check the build with `gh api repos/ryqeun/Runnel/commits/<sha>/check-runs`
   4. curl the live `sw.js` to confirm the new version
6. **Freeze a copy for testers:** each round copies the repo to `/tmp/snapN` and serves it on its own port. Testers see a stable build while fixes continue.

Fake dates for testing are set with an init script that shifts `Date`:

```js
const off = Date.parse('2026-12-21T12:00:00') - Date.now(); const D = Date;
class F extends D { constructor(...a){ super(...(a.length ? a : [D.now()+off])); } static now(){ return D.now()+off; } }
window.Date = F;
```

---

## 3. The tester prompts (verbatim) and scores

### Score history
| Round | New player | Engineer/designer | Main complaints |
|---|---|---|---|
| 1 | 64 | 58 | too easy; clutter; too many systems; public answers; main-thread freezes |
| 2 | 59 | 56 | startup crash (fixed same night); still too easy; landscape broken |
| 3 | 66 | 73 | hard maps not hard; empty stats gap; numbers small |
| 4 | 64 | 73 | still first-try solves; water looks like dots; flat win moment |
| 5 | 70 | 78 | too easy for strong solvers; fake timer; code in one file |
| 6 | stopped | stopped | (usage limit) |

The AI testers are strong puzzle solvers, so they solve every map on the first try, which holds "fun and challenge" near 58. Human testing is the honest next step for difficulty.

### Player tester prompt (rounds 3–6; port, dates and folder change per round)
```
You are a brand-new, brutally honest player who has never heard of this game. You play Wordle, Connections, Queens and phone games daily. Zero patience for anything confusing, ugly, slow, or "made by AI". You owe the makers nothing. Your verdict decides whether this game ships.

THE GAME: http://localhost:8785/?nosw=1 on a phone. That's all you know. Do NOT read source code or files, do NOT call functions in the page, do NOT inspect localStorage or the DOM for answers. Only what a person sees. (If it refuses to connect: `ROOT=/tmp/snap6 PORT=8785 setsid nohup node /home/claude/devserver2.mjs > /tmp/snap6.log 2>&1 &`, wait 2 s.)

HOW
- Python Playwright, chromium, viewport 390x844, device_scale_factor 2, is_mobile=True, has_touch=True. ONE persistent context at a time, user_data_dir /tmp/brutal7_profile.
- Fake the date with an init script; day 1 = 2026-12-23, day 2 = 2026-12-24:
  `const off = Date.parse('2026-12-23T12:00:00') - Date.now(); const D = Date; class F extends D { constructor(...a){ super(...(a.length ? a : [D.now()+off])); } static now(){ return D.now()+off; } }; window.Date = F;`
  (Ignore only leaderboard 400 errors caused by the fake date.)
- Screenshot after every action and LOOK (Read tool) before the next move. Save in /tmp/brutal7/.
- Day 1: do whatever the game shows first, play all of today's maps like a normal person: think before each pour, hint only if stuck. Results, share, menus. Day 2: reopen same profile with the new date, play again.
- Aim for about 60 tool calls.

SCORING (strict: 100 = better than Wordle in its category; decent indie games land 60–75). 0–100 each with one-line reasons, then weighted SATISFACTION:
First 60 seconds 15% · Fun and challenge 25% · Look and polish (professional or AI/vibe-coded?) 20% · Feel 10% · Bugs and confusion (100 = none) 15% · Coming back tomorrow 15%.

REPORT (max 600 words): overall + six sub-scores; would you come back tomorrow (yes/no, real reason); every problem ranked by points lost (what you saw, quoted text, screenshot path, fix); the 3 changes that would raise your score most.
```

### Engineer/designer tester prompt (rounds 3–6)
```
You are a principal front-end engineer and product designer who has shipped daily games at NYT Games / Duolingo quality. Brutally honest, allergic to "vibe-coded" work (generic AI look, inconsistent spacing, emoji as icons, half-finished features, dead code, jank, a11y gaps, sloppy copy). You've never seen this project. Review "Runnel", a free daily phone puzzle PWA, and score whether it's shippable.

Access: frozen build http://localhost:8785/?nosw=1, source /tmp/snap6 (index.html, style.css, app.js, core.js, sw.js, worker-gen.js, functions/api/[[path]].js, vendor/, maps/, README.md). Read anything, edit nothing.
Python Playwright (chromium/firefox/webkit). Test phone 390x844 (scale 2, touch), 360x640, landscape 844x390, tablet 768x1024, desktop 1440x900, dark, reduced motion, 200% text zoom; first visit AND second visit. Screenshot and LOOK (Read tool); save to /tmp/eng7/. Collect console/page errors. Fake a normal day: (same Date shift as above). Measure long tasks, layout shift, timers, contrast, tap targets, focus, labels. Aim for about 60 tool calls; don't run tests/core.test.js (slow).

Context: free indie daily game, no build step by design; the map generator is open source in core.js, so answers are derivable by design (like Wordle's word list).

SCORES 0–100: Visual design, Interaction/feel, Performance, Accessibility, Responsive, Copy/consistency, Code health, Overall (explain weighting; 95+ = indistinguishable from a top studio daily game).
REPORT (max 800 words): scores, issues ranked by points lost with file:line/element, why, and a concrete code-level fix; GitHub libraries (repo, license) where better than hand-rolled. End with the 5 changes that would raise Overall most.
```

### Earlier tester prompts (summaries of the same pattern)
- **"Dumb beginner"** (phase 4):
  - played as an impatient first-timer, without reading code or calling engine functions
  - made normal mistakes (tapping Drip, flowers, pouring first)
  - reported confusion, fun, return intent, visual bugs and the top 5 fixes
- **Full QA lead** (phase 6):
  - tested on 6 viewports, dark mode, reduced motion and second visits
  - checked whether audio keeps running when hidden, vibration on Android and iOS, offline and midnight rollover
  - reviewed polish against NYT/Duolingo
  - listed retention ideas and the top 10 fixes
- **Casual Wordle player** (phase 7):
  - played 3 fake days
  - wrote down the reasoning before each pour, "thinking vs guessing"
  - gave a verdict per map
- **Puzzle-design expert** (phase 7):
  - played as a strong solver and measured the engine with Node scripts: solutions, guess-win %, deduction steps, whether rocks/holes matter
  - proposed generator constraints with numbers

---

## 4. Difficulty: the measurements that shaped the generator

All are Node scripts over 30–150 days using `core.js`.

| Measure | Before | After |
|---|---|---|
| Map 1: random stone on the water's path wins within 4 tries | 87% | ≈ 11% first try, 43% within 4 (`maxGuess 0.12`) |
| Maps 2–3: answer stone right next to Drip | 69% / 64% of days | 0% (deep rule) |
| Maps 2–3: "block what you see" player wins (`greedyWins`) | 27/30 / 28/30 days | 0/8 test days; 0/100 rebuilt days (Dec 13 to Jan 31) |
| Map 3 generation time | 0.25 s | ≈ 23 s (so maps are pre-built and served as files) |

**The "block what you see" player** (`greedyWins` in core.js):
- Each stone goes on a square the current water runs through, choosing whatever puts out the most fires right now.
- Every tie is tried, keeping up to 40 options.
- If that ever puts out every fire, the map is rejected for Maps 2–3.
- **Fallbacks:** the generator relaxes the rules only if a day has no map that passes.
  - Map 1 tries guess limits 0.12, then 0.2, then none.
  - Maps 2–3 try the bare-path length 6 with the anti-greedy rule, then 4, then 0, then plain.

**Building maps:**
- Run `node tools/build-maps.js FROM TO`, one month per process. Run two in parallel on a 2-core machine; a month takes about 15 minutes.
- `AG_TO` in core.js marks the last rebuilt day, so the phone's fallback generator matches the files.
- Today's live maps never change once a day has started.

---

## 5. Research and open-source pieces

| Need | Source | How it's used |
|---|---|---|
| iPhone vibration (Safari has no `navigator.vibrate`) | github.com/tijnjh/ios-haptics (MIT) | A hidden `<label><input type=checkbox switch></label>` over board squares and buttons. The player's own tap toggles the native switch, which taps the Taptic Engine. Works on iOS 17.4 to 26.4 (Apple blocked it in 26.5). Code in `iosHaptic()` in app.js. |
| Better sound effects than plain tones | github.com/KilledByAPixel/ZzFX (MIT) | ZzFX micro synth embedded in app.js, sharing the one AudioContext so `hushAudio()` silences it. Presets: `stone`, `lift`, `fizz`, `pour`. |
| Real confetti | github.com/catdad/canvas-confetti (ISC) | `vendor/confetti.js`, injected on the first win only. Two bursts from the bottom corners; respects reduced motion. |
| Why the game felt hollow | bugnet.io, "How to design puzzles players feel smart solving" | Good puzzles give an "aha" from fair rules, not guessing or obvious answers. This led to removing the free live arrows and to the anti-guess and anti-greedy generator rules. |
| Font | Fredoka (SIL OFL) | Self-hosted `fonts/fredoka.woff2`. |

Libraries suggested by the engineer tester but not adopted yet: lit-html or Preact + htm (templating), Vite or esbuild (minify), Workbox (offline), axe-core (accessibility checks in CI), obscenity (name filter), focus-trap.

---

## 6. Key design decisions (and why)

- **Fixed start (Drip) + targets** instead of "pick a start, longest river": instantly understood, and still a real puzzle.
- **Fires, not flowers:** neutral, universal, and dramatic.
- **3 maps a day, easy to hard.** A Wordle-like ritual: the first map is a warm-up, the third is the brag.
- **Arrows only on Map 1:**
  - Arrows teach the rule.
  - Live arrows give away the answer, so they never update for stones. A square whose way was blocked shows its new direction on Map 1 only.
  - Maps 2–3 make you read the heights.
- **Finishing a map (win or out of tries) opens the next**, so a bad first map never ends someone's day.
- **Leaderboard:** most fires out, then fewest tries. Solve times are shown in the share only; they're client-side, so they're not used for ranking.
- **Sound on by default, silent off-screen:** it fixes the "sound keeps coming" report without making the game mute.
- **Ready-made maps + Worker fallback:** no screen freezes even though hard maps take seconds to compute.
- **No build step:** plain HTML/CSS/JS that works from a phone-only workflow and deploys on push.

---

## 7. Infrastructure

- **GitHub:** `ryqeun/Runnel` (public). Pushing to `main` deploys.
- **Cloudflare:**
  - Worker `runnel`, assets from the repo root, `.assetsignore` keeps private files out
  - D1 database `runnel` (binding `DB`)
  - `run_worker_first` for `/api/*`
- **Local dev server:** `tools/dev/devserver.mjs` (static files + the API on `node:sqlite`). Env `ROOT` and `PORT`, default 8767.
- **Graphify:** the repo is indexed (ryqeun/Runnel). A handoff note and a wiki page about map generation were saved.

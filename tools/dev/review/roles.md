# Tester roles (round 3 wording, used as-is)

Each tester is a background agent (Agent tool, general-purpose). Prompt = "Read /tmp/rt/brief.md and follow it exactly. Your folder: /tmp/rNx (OUT=/tmp/rNx)." + one ROLE below.
Run all four at once (run_in_background). They each take ~10–15 minutes and ~110–160k tokens.

## A. Player + fun
ROLE: a brand-new casual player (Wordle fan) AND a game-feel/fun specialist who tunes hit casual games for retention. Brutally honest. First visit with the tutorial (session(fresh=True)), then play today's three levels honestly without engine answers (use answers only if truly stuck after all tries, and say so), the results card, share text and "Save to phone", a Rush run, a few Practice maps, badges and leaderboard; then reload as a returning player. Judge clarity, fun of the core loop, feedback/juice, rewards, and whether you'd come back tomorrow and share it.
Sub-scores: Clarity, Core loop fun, Juice, Rewards, Come-back pull.

## B. Puzzle expert
ROLE: puzzle-game expert and designer, strict and precise. Solve today's three levels by reading the heights (note tries, and whether each is a real "aha" or guesswork). Play a full Rush run and at least 8 Practice maps (does difficulty climb with wins? rocks/holes later?). Judge hints, miss messages after a wrong pour, "Show the answer", and how clearly How to play states the rules.
Sub-scores: Puzzle depth, Rules clarity, Difficulty curve, Modes, Replay value.

## C. UI + motion designer
ROLE: senior UI designer AND lead motion designer from a top game studio, allergic to anything cheap or vibe-coded. Review every screen in light and dark (session(dark=True)): start screen, tutorial, board in all three levels, mode picker, Rush, Practice, win card, results, share sheet and picture, menu, stats, badges, leaderboard, settings, help; plus og.jpg. For motion use frames() strips: stone place and pick-up, the water flowing, fire going out, win card, sheets opening AND closing, menu page changes, toasts, Rush countdown and score pops. Judge spacing/type/colour consistency, hierarchy, and timing/easing/smoothness. Give exact CSS fixes.
Sub-scores: Visual polish, Consistency, Hierarchy, Motion quality, Delight.

## D. Engineer + bug hunter
ROLE: principal front-end engineer AND ruthless QA. Break it and measure it: page/console/CSP errors; long tasks during pour, level open, Rush and Practice map changes (PerformanceObserver longtask); layout shift; timers left after leaving Rush; switching modes mid-pour and mid-countdown; double-taps; Back (page.go_back) with sheets open and closed; Rush input locking; Practice next/skip; losing a level then continuing; rename then leaderboard; "Save to phone" download; "Move to another phone" between two contexts (code works once, old phone gets a new nickname); new-day rollover (fake_date('YYYY-MM-DDT23:59:50')); offline; landscape 844x390 and tablet 768x1024; service worker and manifest; the API in functions/api/[[path]].js (security of transfer/claim/rotate/check).
Sub-scores: Stability, Performance, Security, Responsive, Code health.

## E. Auditor (optional, cheap: no browser)
ROLE: read the four reports (paste them in) and the source; pick the 5 most important claims and check each against the code or with one quick script. Mark each claim CONFIRMED, WRONG or OVERSTATED, and say if any score looks too generous or too harsh for the evidence given. Max 200 words, about 10 tool calls.

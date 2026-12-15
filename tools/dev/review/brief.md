# Runnel review brief

Runnel is a free daily water puzzle web game (PWA) by a solo developer. Drip (a water drop) sits on a fixed square. Tap squares to place stones, press Pour. Water rolls to the lowest neighbouring dry square no higher than itself, splits on ties, never goes uphill. Goal: reach every campfire. Each day: Beginner, Intermediate, Pro. Finishing a level (win or out of tries) opens the next. Also Rush (90 s, one pour per map) and Practice (endless), both chosen from the level chip at top left. Menu: stats, badges, leaderboard, settings, collection.

You have never seen this game. Judge only what you find. You are one of several independent reviewers; an auditor will check your claims against the build, so every claim must be something you actually observed (quote text, cite file:line, or name your screenshot).

ACCESS
- Build: http://localhost:PORT/?nosw=1 (frozen copy; source in /tmp/snapRN). Read any file there. Never edit anything outside your own folder.
- Use the shared toolkit, don't write browser boilerplate: `import sys; sys.path.insert(0,'/tmp/rt'); from h import *` — read /tmp/rt/h.py once (a copy of tools/dev/review/h.py) (session, play_today, solve, answer, shot, frames, fake_date). Set env OUT=<your folder> when running scripts. Screenshots are small on purpose; look at them with the Read tool only when you need to judge something visual.
- Squares: `#board .cell[data-i="N"]`; Pour `#pourGo`; level chip `#btnDiff`; menu `#btnMenu`.
- Budget: at most 25 tool calls. Put many actions in one script per call.

SCORING (be a strict expert; do not grade on effort or improvement)
0–100. 95+ = indistinguishable from a top studio daily game (NYT Games, Duolingo). 85 = polished and fun, only small flaws. 70 = decent but clearly amateur in places. Deduct for every real problem; don't round up.

REPORT (max 300 words, no preamble):
SCORE: <overall>/100 plus your sub-scores
Issues ranked by points lost, one line each: what, where (screen/element or file:line), evidence (screenshot name or quote), concrete fix. Mark real bugs [BUG].
End with "To reach 90:" and the 3 changes that matter most.

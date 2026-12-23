# Runnel handoff: strict testing round (paused Dec 23, 12:38 UTC)

Owner's goal (Dec 22): every tester score at 85 or more, judged extremely strictly, with Beginner still friendly.
Paused at the owner's ask (usage limit). Resume at 3:22 PM Dhaka on Dec 24 (09:22 UTC).

## Live
- Build 135 on main (PR 73, 713aa13), deploy passed. Nothing merged since.

## Latest scores
- Round 5, after their own fixes: engineer 87, wording 87.
- Round 6, on live build 135: player 79, UI 80, Android phone 81.

## Branches (none merged)
- `round/r7` (this branch): main plus the build number bumped to 136, plus this file.
- `fix/play7` (7cc772c): round 7 gameplay fixes. They were checked by reading the code only, not in a browser. They cover:
  - the Rush clock pausing during a pour, and the final score showing at once
  - the fire count updating live
  - one rank reading everywhere
  - one arrow per square, hidden after a clear
  - a gentler Practice ramp
  - scrolling to the top on map load
  - tips shown at the top
  - a message when a locked level is tapped
  - controls staying in place during a pour
  - the tutorial's "Flat" copy
  - the Practice infinity icon
  - Weekly chips
  - the profile name
- `fix/look7` (7e7bfaf, "wip2"): round 7 look fixes. The agent was cut off partway through, so this is untested. Review the diff before using it. Its brief:
  - the page fits the screen on every phone and board size
  - a stable scrollbar gutter, and hidden scrollbars in sheets
  - a smaller switch knob
  - a dark segment trough with a border
  - more contrast on the disabled Undo
  - darker gold and orange text
  - the profile row aligned
  - one set of level-icon colours
  - focus rings only for :focus-visible
  - light tile rims as deep as dark's
- `test/*` branches shift the game to tomorrow's maps (devOffset=1) for testing. Never merge them.

## Round 6 findings still open (beyond the branches above)
- Undo costs a count even when it removes a stone you just placed (left alone: the owner set Undo limits of 5/4/3).
- The Results "week" section shows no week content; rename it or add the content.
- Pro maps introduce holes but never need them.

## Resume plan
1. Review and finish `fix/look7`, then merge `fix/play7` and `fix/look7` into `round/r7`.
2. Run the tests:
   - `node tests/contrast.test.js`
   - `node tests/api.test.mjs`
   - `node tests/core.test.js` (slow, 10+ minutes).
3. Make a test copy: cherry-pick `origin/test/b131` onto a test branch and open `https://raw.githack.com/ryqeun/runnel/<sha>/index.html?nosw=1`.
4. Browser-check with ONE browser agent at a time, because agents share a single window.
5. Merge live as build 136, then rescore player, UI and Android phone. Repeat until every score is 85+.

## Rules kept during testing
- Testers use pinned githack copies only. They never play on the live site, never enter a nickname and never post a score.
- The build number lives in four places: app.js `var BUILD`, core.js `BUILD:`, index.html `runnel-build` meta, and sw.js `VERSION`.
- Dark mode colours the owner approved:
  - page #170306
  - board #4D0A12 with a cream ring, a 1.30 contrast step off the page, matching light's
  - switches: a tan #A8826A ring, a 1.5px gap and the track
  - light switches: an ink #3A1A12 ring, a 1.5px #FFFAF3 gap and a #731D27 track

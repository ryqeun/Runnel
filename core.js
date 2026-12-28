/* Runnel core: rules, solver, daily puzzle. Shared by the game and the tests. */
(function (root) {
  'use strict';

  var N = 7;                       // daily board is N x N
  var EPOCH = '2026-12-11';        // puzzle #1 (UTC). Set to launch day before launch.
  var PAR_MIN = 18, PAR_MAX = 35, STONELESS_MAX = 0.7;

  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /*
   * The one rule set, used by the game, the solver and the tests.
   * - Water starts on the pour cell (it counts). The pour cell cannot hold a stone.
   * - Each step, every cell that got wet in the previous step looks at its up/down/left/right
   *   neighbours that are in bounds, dry, not a stone and no higher than itself.
   *   It flows into ALL of those tied at the lowest height (ties split the river).
   * - All targets of a step are chosen against the board as it was before that step,
   *   then become wet together, so the result never depends on processing order.
   * - Branches that reach the same cell merge; every cell scores once.
   * - The river stops when no new cell can be reached.
   */
  function simulate(h, w, ht, pour, stones) {
    var size = w * ht;
    var wet = new Uint8Array(size), st = new Uint8Array(size);
    var inc = new Uint8Array(size);              // directions water arrived from: 1 up, 2 down, 4 left, 8 right
    var born = new Int16Array(size).fill(-1);    // step in which each cell got wet
    for (var k = 0; k < stones.length; k++) st[stones[k]] = 1;
    var feat = h.feat, sink = feat && feat.sink;
    if (feat && feat.rock) for (k = 0; k < feat.rock.length; k++) st[feat.rock[k]] = 1;
    if (st[pour]) return { wet: wet, inc: inc, steps: [], count: 0 };
    wet[pour] = 1; born[pour] = 0;
    var frontier = [pour], steps = [[pour]], count = 1;
    var nb = [0, 0, 0, 0];
    while (frontier.length) {
      var targets = [], from = [];
      for (var f = 0; f < frontier.length; f++) {
        var c = frontier[f], r = (c / w) | 0, col = c % w, n = 0;
        if (sink && sink.indexOf(c) >= 0) continue;          // water drops into the sinkhole here
        if (r > 0) nb[n++] = c - w;
        if (r < ht - 1) nb[n++] = c + w;
        if (col > 0) nb[n++] = c - 1;
        if (col < w - 1) nb[n++] = c + 1;
        var best = 99;
        for (var j = 0; j < n; j++) {
          var x = nb[j];
          if (!wet[x] && !st[x] && h[x] <= h[c] && h[x] < best) best = h[x];
        }
        if (best === 99) continue;
        for (j = 0; j < n; j++) {
          x = nb[j];
          if (!wet[x] && !st[x] && h[x] === best) { targets.push(x); from.push(c); }
        }
      }
      frontier = [];
      var step = steps.length;
      for (var t = 0; t < targets.length; t++) {
        var y = targets[t], c2 = from[t];
        var bit = c2 === y - w ? 1 : c2 === y + w ? 2 : c2 === y - 1 ? 4 : 8;
        if (!wet[y]) { wet[y] = 1; born[y] = step; frontier.push(y); count++; inc[y] |= bit; }
        else if (born[y] === step) inc[y] |= bit;    // a second branch merging in this same step
      }
      if (frontier.length) steps.push(frontier);
    }
    return { wet: wet, inc: inc, steps: steps, count: count };
  }

  /* Same water as simulate(), only the wet squares, with reused buffers: the generator calls this
     hundreds of thousands of times. Returns a fresh Uint8Array (safe to keep). */
  var FW = { st: new Uint8Array(0), fa: new Int16Array(0), fb: new Int16Array(0) };
  function wetOf(h, w, ht, pour, stones) {
    var size = w * ht, i;
    if (FW.st.length < size) FW = { st: new Uint8Array(size), fa: new Int16Array(size), fb: new Int16Array(size) };
    var st = FW.st, wet = new Uint8Array(size), feat = h.feat, sink = feat && feat.sink, rock = feat && feat.rock;
    st.fill(0, 0, size);
    for (i = 0; i < stones.length; i++) st[stones[i]] = 1;
    if (rock) for (i = 0; i < rock.length; i++) st[rock[i]] = 1;
    if (st[pour]) return wet;
    var cur = FW.fa, nxt = FW.fb, nc = 1, nn, t;
    cur[0] = pour; wet[pour] = 1;
    while (nc) {
      nn = 0;
      for (var f = 0; f < nc; f++) {                      // pick targets against the board before this step
        var c = cur[f], r = (c / w) | 0, col = c % w, hc = h[c], best = 99, x;
        if (sink && sink.indexOf(c) >= 0) continue;
        if (r > 0) { x = c - w; if (!wet[x] && !st[x] && h[x] <= hc && h[x] < best) best = h[x]; }
        if (r < ht - 1) { x = c + w; if (!wet[x] && !st[x] && h[x] <= hc && h[x] < best) best = h[x]; }
        if (col > 0) { x = c - 1; if (!wet[x] && !st[x] && h[x] <= hc && h[x] < best) best = h[x]; }
        if (col < w - 1) { x = c + 1; if (!wet[x] && !st[x] && h[x] <= hc && h[x] < best) best = h[x]; }
        if (best === 99) continue;
        if (r > 0) { x = c - w; if (!wet[x] && !st[x] && h[x] === best) nxt[nn++] = x; }
        if (r < ht - 1) { x = c + w; if (!wet[x] && !st[x] && h[x] === best) nxt[nn++] = x; }
        if (col > 0) { x = c - 1; if (!wet[x] && !st[x] && h[x] === best) nxt[nn++] = x; }
        if (col < w - 1) { x = c + 1; if (!wet[x] && !st[x] && h[x] === best) nxt[nn++] = x; }
      }
      var k = 0;
      for (i = 0; i < nn; i++) if (!wet[nxt[i]]) { wet[nxt[i]] = 1; nxt[k++] = nxt[i]; }
      t = cur; cur = nxt; nxt = t; nc = k;
    }
    return wet;
  }

  /*
   * Exact best score over every pour cell and every pair of stones.
   * A stone only changes the river if it sits on a cell that would otherwise get wet,
   * so the search only tries stones on the river (exact, and far faster than all pairs).
   */
  function solve(h, w, ht) {
    var size = w * ht, best = { par: -1, pour: 0, stones: [] }, bestNoStone = 0;
    for (var p = 0; p < size; p++) {
      var r0 = simulate(h, w, ht, p, []);
      if (r0.count > bestNoStone) bestNoStone = r0.count;
      if (r0.count > best.par) best = { par: r0.count, pour: p, stones: [] };
      for (var a = 0; a < size; a++) {
        if (a === p || !r0.wet[a]) continue;
        var r1 = simulate(h, w, ht, p, [a]);
        if (r1.count > best.par) best = { par: r1.count, pour: p, stones: [a] };
        for (var b = 0; b < size; b++) {
          if (b === p || !r1.wet[b]) continue;
          var r2 = simulate(h, w, ht, p, [a, b]);
          if (r2.count > best.par) best = { par: r2.count, pour: p, stones: [a, b] };
        }
      }
    }
    best.bestNoStone = bestNoStone;
    return best;
  }

  /* Smooth hills and valleys: coarse random grid, bilinear upscale, a little jitter, then
     rank the cells into heights 1-9 so every map uses the full range. */
  function genHeights(rng, w, ht) {
    var C = 4, g = [], i;
    for (i = 0; i < C * C; i++) g.push(rng());
    var v = [];
    for (var r = 0; r < ht; r++) for (var c = 0; c < w; c++) {
      var x = c / (w - 1) * (C - 1), y = r / (ht - 1) * (C - 1);
      var x0 = Math.floor(x), y0 = Math.floor(y);
      var x1 = Math.min(x0 + 1, C - 1), y1 = Math.min(y0 + 1, C - 1), fx = x - x0, fy = y - y0;
      var a = g[y0 * C + x0] * (1 - fx) + g[y0 * C + x1] * fx;
      var b = g[y1 * C + x0] * (1 - fx) + g[y1 * C + x1] * fx;
      v.push(a * (1 - fy) + b * fy + (rng() - 0.5) * 0.35);
    }
    var idx = v.map(function (_, k) { return k; }).sort(function (p, q) { return v[p] - v[q] || p - q; });
    var h = new Int8Array(w * ht);
    for (i = 0; i < idx.length; i++) h[idx[i]] = 1 + Math.floor(i * 9 / idx.length);
    return h;
  }

  function dateKeyUTC(d) { return (d || new Date()).toISOString().slice(0, 10); }
  /* The daily map follows the player's own calendar day (like Wordle): everyone gets the same
     map for the same date, and it arrives at their local midnight. */
  function dateKeyLocal(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function nextLocalMidnight(d) { d = d || new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); }

  /* Every distinct setup scoring at least minScore, best first: the pour square plus only the
     stones that touch the water (a stone off the river changes nothing, so those copies are
     not counted separately). allSolutions(h, w, ht, par) = every perfect way. */
  function setupsAtLeast(h, w, ht, minScore) {
    var size = w * ht, out = [], seen = {};
    var add = function (p, st, c) {
      if (c < minScore) return;
      var s2 = st.slice().sort(function (a, b) { return a - b; }), k = p + ':' + s2.join(',');
      if (!seen[k]) { seen[k] = 1; out.push({ pour: p, stones: s2, count: c }); }
    };
    for (var p = 0; p < size; p++) {
      var r0 = simulate(h, w, ht, p, []);
      add(p, [], r0.count);
      for (var a = 0; a < size; a++) {
        if (a === p || !r0.wet[a]) continue;
        var r1 = simulate(h, w, ht, p, [a]);
        add(p, [a], r1.count);
        for (var b = 0; b < size; b++) {
          if (b === p || !r1.wet[b]) continue;
          add(p, [a, b], simulate(h, w, ht, p, [a, b]).count);
        }
      }
    }
    out.sort(function (x, y) { return y.count - x.count || x.stones.length - y.stones.length || x.pour - y.pour; });
    return out;
  }
  function allSolutions(h, w, ht, par) { return setupsAtLeast(h, w, ht, par); }

  /*
   * Daily bonus goal: a second, optional mini-goal that changes every day. Only goals that are
   * actually achievable on that map are offered (checked by the same pruned search as the solver).
   */
  function bonusGoal(p) {
    var w = p.w, h = p.heights, size = w * w, par = p.par, none = 0, one = 0, shapes = {};
    var note = function (r, nStones) {
      if (nStones === 0 && r.count > none) none = r.count;
      if (nStones <= 1 && r.count > one) one = r.count;
      if (r.count >= Math.ceil(0.4 * par)) shapes[riverShape(r, w, w).key] = 1;
    };
    for (var q = 0; q < size; q++) {
      var r0 = simulate(h, w, w, q, []); note(r0, 0);
      for (var a = 0; a < size; a++) {
        if (a === q || !r0.wet[a]) continue;
        var r1 = simulate(h, w, w, q, [a]); note(r1, 1);
        for (var b = 0; b < size; b++) {
          if (b === q || !r1.wet[b]) continue;
          if (shapes.braided && shapes.fan && shapes.confluence && shapes.fork && shapes.meander) break;
          note(simulate(h, w, w, q, [a, b]), 2);
        }
      }
    }
    var c = [], brook = Math.ceil(0.4 * par), stream = Math.ceil(0.65 * par);
    if (none >= brook) c.push({ t: 'none', need: brook, text: 'Wet ' + brook + '+ squares with no stones' });
    if (one >= stream) c.push({ t: 'one', need: stream, text: 'Wet ' + stream + '+ squares with at most 1 stone' });
    ['fork', 'meander', 'confluence', 'fan', 'braided'].forEach(function (k) {
      if (shapes[k]) c.push({ t: 'dna', k: k, need: brook, text: PLAIN[k] + ' that wets ' + brook + '+ squares' });
    });
    if (!c.length) return null;
    return c[hashStr('bonus:' + p.key + ':' + (p.diff || 'i')) % c.length];
  }
  function bonusMet(g, r, stones, w) {
    if (!g || r.count < g.need) return false;
    if (g.t === 'none') return stones.length === 0;
    if (g.t === 'one') return stones.length <= 1;
    return riverShape(r, w, w).key === g.k;
  }
  /* How many legal setups exist: any pour square, with 0, 1 or 2 stones on the other squares. */
  function setupCount(n) { return n * (1 + (n - 1) + (n - 1) * (n - 2) / 2); }
  function cellName(i, w) { return String.fromCharCode(65 + i % w) + (((i / w) | 0) + 1); }
  function puzzleNumber(key) { return Math.round((Date.parse(key) - Date.parse(EPOCH)) / 864e5) + 1; }

  /* Tries up to 2,000 seeded attempts. The test suite sweeps two years of dates and requires every
     map to pass on the main filter; the documented fallback (par in range, stoneless ratio
     ignored, flagged fallback:true) exists only so the game can never fail to load. */
  /* Map elements: rocks (fixed, like stones you can't move) and sinkholes (water falls in and stops). */
  function addFeatures(rng, h, n, rocks, sinks) {
    if (!rocks && !sinks) return;
    var used = {}, pick = function (ok) {
      for (var t = 0; t < 200; t++) { var c = (rng() * n * n) | 0; if (!used[c] && ok(c)) { used[c] = 1; return c; } }
      return -1;
    };
    var f = { rock: [], sink: [] };
    for (var i = 0; i < rocks; i++) { var r = pick(function () { return true; }); if (r >= 0) f.rock.push(r); }
    for (i = 0; i < sinks; i++) { var k = pick(function (c) { return h[c] >= 3 && h[c] <= 6; }); if (k >= 0) f.sink.push(k); }
    h.feat = f;
  }
  function build(seed, n, min, max, ratio, rocks, sinks, quick) {
    if (quick) {                                       // level-curve maps: just the land; the fire rules below pick the puzzle
      var rq = mulberry32(hashStr(seed + ':0')), hq = genHeights(rq, n, n);
      addFeatures(rq, hq, n, rocks || 0, sinks || 0);
      return { attempt: 0, w: n, h: n, heights: hq, fallback: false };
    }
    var backup = null;
    for (var attempt = 0; attempt < 2000; attempt++) {
      var rng = mulberry32(hashStr(seed + ':' + attempt));
      var h = genHeights(rng, n, n);
      addFeatures(rng, h, n, rocks || 0, sinks || 0);
      var s = solve(h, n, n);
      var map = { attempt: attempt, w: n, h: n, heights: h, fallback: false,
                  par: s.par, pour: s.pour, stones: s.stones, bestNoStone: s.bestNoStone };
      if (s.par >= min && s.par <= max) {
        if (s.bestNoStone <= ratio * s.par) return map;
        if (!backup) backup = map;
      }
    }
    if (!backup) throw new Error('Runnel: no playable map for ' + seed);
    backup.fallback = true;
    return backup;
  }
  /* The daily map. The seed format must never change, or past days change. */
  function makePuzzle(key) {
    var p = build('runnel:' + key, N, PAR_MIN, PAR_MAX, STONELESS_MAX);
    p.key = key; p.number = puzzleNumber(key);
    return p;
  }
  /* Daily map per difficulty. Intermediate keeps the original seeds so past days never change.
     Beginner: small 5x5. Pro: 8x8 where stones matter more (best stoneless pour <= 60% of par). */
  var DIFFS = { b: { n: 5, min: 8, max: 15, ratio: 0.8, rocks: 0, sinks: 0 },
                i: { n: 7, min: 16, max: 32, ratio: 0.7, rocks: 2, sinks: 0 },
                p: { n: 8, min: 22, max: 40, ratio: 0.6, rocks: 3, sinks: 2 } };
  function makeDaily(key, diff) {
    diff = diff || 'i';
    var cfg = GARDEN[diff];
    // From 2026-12-13, Map 1 can't be won by guessing: at most 1 in 8 stone spots on the water's path works
    if (diff === 'b' && key >= '2026-12-13') cfg = { flowers: cfg.flowers, stones: cfg.stones, maxSol: cfg.maxSol, maxGuess: 0.12 };
    // From 2026-12-13, Maps 2 and 3 need a real two-step reroute: a long bare path (6+), no stone beside Drip, and a stone only the rerouted water reaches
    if (diff !== 'b' && key >= '2026-12-13') cfg = { flowers: cfg.flowers, stones: cfg.stones, maxSol: cfg.maxSol, deep: 6, antiGreedy: key <= AG_TO };
    // From PRO_FROM, Pro is its own puzzle: 3 stones and 4 fires, a real reroute, and "block what you see" never wins (every day, no end date)
    var seed = 'runnel-' + diff + ':' + key;
    if (diff === 'p' && key >= PRO_FROM) { cfg = PRO; seed = 'runnel-pro:' + key; }
    if (key >= CURVE_FROM) return curveDaily(key, diff);
    var d = DIFFS[diff], p = null, tries = cfg.maxGuess ? [cfg.maxGuess, 0.2, 0] : cfg.deep ? [6, 4, 0, -1] : [0];
    for (var g = 0; g < tries.length && !p; g++) {               // relax the limit only if a day has no such map
      var c2 = cfg.deep ? { flowers: cfg.flowers, stones: cfg.stones, maxSol: cfg.maxSol, deep: Math.max(0, tries[g]), antiGreedy: cfg.antiGreedy && tries[g] >= 0, pruned: cfg.pruned } : { flowers: cfg.flowers, stones: cfg.stones, maxSol: cfg.maxSol, maxGuess: tries[g] };
      try { p = makeGarden(seed, d.n, c2, d.min, d.max, d.ratio, d.rocks, d.sinks); } catch (e) { if (g === tries.length - 1) throw e; }
    }
    p.key = key; p.number = puzzleNumber(key); p.diff = diff;
    return p;
  }
  /* From CURVE_FROM the three maps climb like real levels: Beginner 2 stones for 3 fires on 5x5 with
     arrows; Intermediate 2 stones, no arrows, 7x7, dry fires away from the bare water (no "nudge it
     over" wins) and the first stone you'd think of never wins; Pro the same with 3 stones, holes,
     exactly one answer and at most 1 fire wet at the start. Days before keep their maps. */
  function curveDaily(key, diff, easy) {
    var cfg = CURVE[diff], d = DIFFS[diff], p = null, base = 'runnel-curve-' + diff + ':' + key;
    var tough = !easy && key >= TOUGH_FROM && TOUGH[diff];   // from TOUGH_FROM the early levels need one idea: a stone the bare water never reaches
    if (tough) { var tc = {}; for (var tx in cfg) tc[tx] = cfg[tx]; for (tx in TOUGH[diff]) tc[tx] = TOUGH[diff][tx]; cfg = tc; }
    if (diff === 'p' && key >= HOLE_FROM) { var hc = {}; for (var hx in cfg) hc[hx] = cfg[hx]; hc.holeTrap = true; if (key <= DEEP_TO) { hc.hidden = 2; hc.forks = 2; } cfg = hc; }
    var ladder = cfg.maxGuess ? [{ maxGuess: cfg.maxGuess }, { maxGuess: 0.2 }, { maxGuess: 0, flowers: 2 }]
                              : cfg.forks ? [{ deep: 6 }, { deep: 4 }, { deep: 0 }, { deep: 0, forks: 1 }, { deep: 0, forks: 0, hidden: 0 }, { deep: 0, forks: 0, hidden: 0, holeTrap: false }, { deep: 0, forks: 0, hidden: 0, antiGreedy: false, holeTrap: false }]
                              : cfg.holeTrap ? [{ deep: 6 }, { deep: 4 }, { deep: 0 }, { deep: 0, holeTrap: false }, { deep: 0, antiGreedy: false, holeTrap: false }]   // a shortcut-proof map beats a hole trap
                              : [{ deep: 6 }, { deep: 4 }, { deep: 0 }, { deep: 0, antiGreedy: false }];
    if (key >= GEN_FROM && key <= GEN_TO) {             // many good maps per day, keep the hardest (see hardness)
      var pick = GEN[diff];
      for (var g6 = 0; g6 < 2 * ladder.length && !p; g6++) {     // first every rung with stones that must work together (not Beginner), then without
        var c6 = {}; for (var x6 in cfg) c6[x6] = cfg[x6]; for (x6 in ladder[g6 % ladder.length]) c6[x6] = ladder[g6 % ladder.length][x6];
        if (g6 < ladder.length && diff !== 'b') c6.together = true;
        try { p = pickHardest('runnel-v6-' + diff + ':' + key + (g6 ? '~' + g6 : ''), d.n, c6, d, pick.want, pick.budget); } catch (e) { }
      }
    }
    for (var r = 0; r < 6 && !p; r++) for (var g = 0; g < ladder.length && !p; g++) {
      var c2 = {}; for (var x in cfg) c2[x] = cfg[x]; for (x in ladder[g]) c2[x] = ladder[g][x];
      try { p = makeGarden(base + (r ? '~' + r : ''), d.n, c2, d.min, d.max, d.ratio, d.rocks, d.sinks); } catch (e) { }
    }
    if (!p && tough) return curveDaily(key, diff, true);   // a day with no such map keeps the gentler kind
    if (!p) throw new Error('no curve map for ' + key + diff);
    p.key = key; p.number = puzzleNumber(key); p.diff = diff;
    return p;
  }
  /* Practice maps: small and gentle (5x5) or full size (7x7). Never scored. */
  /* Practice and Rush maps by tier: 0 small, 1 full size, 2 with rocks, 3 big with rocks and holes, 4 Pro-style with 3 stones (slow: background only). */
  /* The weekly challenge: one bigger map for the whole week (Monday to Sunday), Pro-style with 3 stones that work together.
     Ready-made in maps/weekly.json (tools/build-weekly.js) so the server can check scores; this makes the same map. */
  function weekKey(k) { var d = new Date(Date.parse(k + 'T12:00:00Z')), back = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - back); return d.toISOString().slice(0, 10); }
  function makeWeekly(k) {
    var p = makeGarden('weekly:' + weekKey(k), 8, PRO, 22, 40, 0.6, 3, 2);
    p.key = weekKey(k); p.diff = 'w'; return p;
  }
  function makePractice(seed, n, tier) {
    tier = tier === true ? 2 : tier || 0;
    if (n === 5) return makeGarden('practice5:' + seed, 5, GARDEN.b, 8, 15, 0.8);
    if (tier >= 4) return makeGarden('practice8x:' + seed, 8, PRO, 22, 40, 0.6, 3, 2);   // Pro-style: 3 stones that have to work together
    if (tier >= 3) return makeGarden('practice8:' + seed, 8, seed % 2 ? GARDEN.p : GARDEN.i, 22, 40, 0.6, 3, 2);
    if (tier >= 2) return makeGarden('practice7r:' + seed, 7, GARDEN.i, 16, 32, 0.7, 2, 0);
    return makeGarden('practice7:' + seed, 7, GARDEN.i, PAR_MIN, PAR_MAX, STONELESS_MAX);
  }

  /*
   * Garden puzzles: Drip (the spring) sits on a fixed square and a few flowers wait on the map.
   * You get 1 or 2 stones; water every flower to win. Each map is checked so that:
   *  - it can't be won without stones, and needs exactly the stones you're given,
   *  - only a handful of stone placements work (a real puzzle, never a coin flip),
   *  - flowers are spread out and not right next to the spring.
   */
  var GARDEN = { b: { flowers: 2, stones: 1, maxSol: 2 }, i: { flowers: 3, stones: 2, maxSol: 4 }, p: { flowers: 3, stones: 2, maxSol: 3 } };
  function wateredCount(r, flowers) { var k = 0; for (var i = 0; i < flowers.length; i++) if (r.wet[flowers[i]]) k++; return k; }
  function stoneSets(h, n, spring, maxStones) {
    var rock = (h.feat && h.feat.rock) || [], ok = [], sets = [[]];
    for (var i = 0; i < n; i++) if (i !== spring && rock.indexOf(i) < 0) ok.push(i);
    for (var a = 0; a < ok.length; a++) sets.push([ok[a]]);
    if (maxStones >= 2) for (a = 0; a < ok.length; a++) for (var b = a + 1; b < ok.length; b++) sets.push([ok[a], ok[b]]);
    return sets;
  }
  /* Only the stone sets that change the water: each stone sits on a square the water reaches once the
     stones before it are down (any other stone changes nothing). Exact, and fast enough for 3 stones. */
  function riverSets(h, w, spring, maxStones, wetsOut) {
    var out = [[]], seen = new Map();                              // number keys: much faster than strings
    if (wetsOut) wetsOut.length = 0;
    (function grow(st) {
      var wt = wetOf(h, w, w, spring, st);
      if (wetsOut) wetsOut.push(wt);
      if (st.length >= maxStones) return;
      for (var c = 0; c < w * w; c++) {
        if (!wt[c] || c === spring || st.indexOf(c) >= 0) continue;
        var s2 = st.concat(c).sort(function (a, b) { return a - b; }), k = 0;
        for (var i = 0; i < s2.length; i++) k = k * 97 + s2[i] + 1;
        if (seen.has(k)) continue;
        seen.set(k, 1); out.push(s2); grow(s2);
      }
    })([]);
    return out;
  }
  /* The "block what you see" player: each stone goes on a square the water currently runs through,
     choosing whatever puts out the most fires right now (every tie is tried). Hard maps must beat this player. */
  var PRO_FROM = '2026-12-15';  // first day of the harder Pro map (3 stones, 4 fires). Days before keep their maps.
  var PRO = { flowers: 4, stones: 3, maxSol: 2, deep: 6, antiGreedy: true, pruned: true };
  var CURVE_FROM = '2026-12-16';
  var DEEP_TO = '2028-12-31';     // last day whose ready-made Pro map also needs two stones found a step ahead and a river that splits twice (rebuild maps/ and move this on together)
  var HOLE_FROM = '2026-12-17';   // from here a Pro map's bare water (or a near miss) falls in a hole, and the answer steers clear
  var CURVE = { b: { flowers: 3, stones: 2, maxSol: 2, maxGuess: 0.12, deep: 4, quick: true },
                i: { flowers: 3, stones: 2, maxSol: 2, deep: 6, antiGreedy: true, pruned: true, far: 2, quick: true },
                p: { flowers: 4, stones: 3, maxSol: 1, deep: 6, antiGreedy: true, pruned: true, far: 2, dryMax: 1, quick: true } };
  var TOUGH_FROM = '2026-12-23';   // first day of the tougher Beginner and Intermediate (maps/ rebuilt from here; days before keep their maps)
  var TOUGH = { b: { dryMax: 1, minHill: 0.15 }, i: { dryMax: 1, minHill: 0.1 } };   // at most one fire wet before any stone (as on Pro); minHill keeps each level fair for normal players: Beginner wins often, Intermediate sits between it and Pro
  var GEN_FROM = '2026-12-17', GEN_TO = '2028-12-31';   // days whose maps are the hardest of several (pickHardest); maps/ is built to match
  var GEN = { b: { want: 16, budget: 2500 }, i: { want: 10, budget: 2500 }, p: { want: 8, budget: 4000 } };
  var AG_TO = '2028-12-31';   // last day whose ready-made Intermediate map was built with the anti-shortcut rule (maps/ runs to 2028-12; extend both together)
  function greedyWins(h, w, spring, flowers, stoneMax) {
    var n = w * w, rocks = (h.feat && h.feat.rock) || [], frontier = [[]];
    for (var k = 0; k < stoneMax; k++) {
      var best = -1, next = [];
      for (var f = 0; f < frontier.length; f++) {
        var st = frontier[f], r = { wet: wetOf(h, w, w, spring, st) };
        for (var c = 0; c < n; c++) {
          if (!r.wet[c] || c === spring || st.indexOf(c) >= 0 || rocks.indexOf(c) >= 0 || flowers.indexOf(c) >= 0) continue;
          var s2 = st.concat(c), got = wateredCount({ wet: wetOf(h, w, w, spring, s2) }, flowers);
          if (got > best) { best = got; next = [s2]; } else if (got === best) next.push(s2);
        }
      }
      if (best === flowers.length) return true;
      frontier = next.slice(0, 40);
    }
    return false;
  }
  /* Chrome's (V8's) Array.prototype.sort, step for step: TimSort with binary insertion and galloping.
     The map maker sorts with a random tie-breaker, so how many random numbers a sort uses depends on the sort itself.
     Every map was built in V8 (Node), so the maker uses this copy in every browser and Firefox and Safari make the same maps. */
  function v8sort(a, cmp) {
    var n = a.length; if (n < 2) return a;
    var runs = [], minGallop = 7;
    function c(x, y) { return cmp(x, y); }
    function minRun(m) { var r = 0; while (m >= 64) { r |= m & 1; m >>= 1; } return m + r; }
    function countRun(lo, hi) {
      var low = lo + 1; if (low === hi) return 1;
      var len = 2, prev = a[low], desc = c(a[low], a[low - 1]) < 0;
      for (var i = low + 1; i < hi; i++) { var cur = a[i], o = c(cur, prev); if (desc ? o >= 0 : o < 0) break; prev = cur; len++; }
      if (desc) { var l = lo, h = lo + len - 1; while (l < h) { var t = a[l]; a[l++] = a[h]; a[h--] = t; } }
      return len;
    }
    function binIns(low, st, high) {
      for (var s = low === st ? st + 1 : st; s < high; s++) {
        var l = low, r = s, piv = a[s];
        while (l < r) { var m = l + ((r - l) >> 1); if (c(piv, a[m]) < 0) r = m; else l = m + 1; }
        for (var p = s; p > l; p--) a[p] = a[p - 1];
        a[l] = piv;
      }
    }
    function gallopLeft(arr, key, base, len, hint) {
      var last = 0, ofs = 1, max, t;
      if (c(arr[base + hint], key) < 0) {
        max = len - hint;
        while (ofs < max) { if (c(arr[base + hint + ofs], key) >= 0) break; last = ofs; ofs = (ofs << 1) + 1; }
        if (ofs > max) ofs = max; last += hint; ofs += hint;
      } else {
        max = hint + 1;
        while (ofs < max) { if (c(arr[base + hint - ofs], key) < 0) break; last = ofs; ofs = (ofs << 1) + 1; }
        if (ofs > max) ofs = max; t = last; last = hint - ofs; ofs = hint - t;
      }
      last++;
      while (last < ofs) { var m = last + ((ofs - last) >> 1); if (c(arr[base + m], key) < 0) last = m + 1; else ofs = m; }
      return ofs;
    }
    function gallopRight(arr, key, base, len, hint) {
      var last = 0, ofs = 1, max, t;
      if (c(key, arr[base + hint]) < 0) {
        max = hint + 1;
        while (ofs < max) { if (c(key, arr[base + hint - ofs]) >= 0) break; last = ofs; ofs = (ofs << 1) + 1; }
        if (ofs > max) ofs = max; t = last; last = hint - ofs; ofs = hint - t;
      } else {
        max = len - hint;
        while (ofs < max) { if (c(key, arr[base + hint + ofs]) < 0) break; last = ofs; ofs = (ofs << 1) + 1; }
        if (ofs > max) ofs = max; last += hint; ofs += hint;
      }
      last++;
      while (last < ofs) { var m = last + ((ofs - last) >> 1); if (c(key, arr[base + m]) < 0) ofs = m; else last = m + 1; }
      return ofs;
    }
    function mergeLow(bA, lA, bB, lB) {
      var tmp = a.slice(bA, bA + lA), d = bA, ct = 0, cb = bB, k, mg, wa, wb, first;
      a[d++] = a[cb++];
      if (--lB === 0) return succ();
      if (lA === 1) return copyB();
      mg = minGallop;
      for (;;) {
        wa = 0; wb = 0;
        for (;;) {
          if (c(a[cb], tmp[ct]) < 0) { a[d++] = a[cb++]; wb++; lB--; wa = 0; if (lB === 0) return succ(); if (wb >= mg) break; }
          else { a[d++] = tmp[ct++]; wa++; lA--; wb = 0; if (lA === 1) return copyB(); if (wa >= mg) break; }
        }
        mg++; first = true;
        while (wa >= 7 || wb >= 7 || first) {
          first = false; mg = Math.max(1, mg - 1); minGallop = mg;
          wa = gallopRight(tmp, a[cb], ct, lA, 0);
          if (wa > 0) { for (k = 0; k < wa; k++) a[d + k] = tmp[ct + k]; d += wa; ct += wa; lA -= wa; if (lA === 1) return copyB(); if (lA === 0) return succ(); }
          a[d++] = a[cb++]; if (--lB === 0) return succ();
          wb = gallopLeft(a, tmp[ct], cb, lB, 0);
          if (wb > 0) { for (k = 0; k < wb; k++) a[d + k] = a[cb + k]; d += wb; cb += wb; lB -= wb; if (lB === 0) return succ(); }
          a[d++] = tmp[ct++]; if (--lA === 1) return copyB();
        }
        mg++; minGallop = mg;
      }
      function succ() { for (var q = 0; q < lA; q++) a[d + q] = tmp[ct + q]; }
      function copyB() { for (var q = 0; q < lB; q++) a[d + q] = a[cb + q]; a[d + lB] = tmp[ct]; }
    }
    function mergeHigh(bA, lA, bB, lB) {
      var tmp = a.slice(bB, bB + lB), d = bB + lB - 1, ct = lB - 1, ca = bA + lA - 1, k, mg, wa, wb, first;
      a[d--] = a[ca--];
      if (--lA === 0) return succ();
      if (lB === 1) return copyA();
      mg = minGallop;
      for (;;) {
        wa = 0; wb = 0;
        for (;;) {
          if (c(tmp[ct], a[ca]) < 0) { a[d--] = a[ca--]; wa++; lA--; wb = 0; if (lA === 0) return succ(); if (wa >= mg) break; }
          else { a[d--] = tmp[ct--]; wb++; lB--; wa = 0; if (lB === 1) return copyA(); if (wb >= mg) break; }
        }
        mg++; first = true;
        while (wa >= 7 || wb >= 7 || first) {
          first = false; mg = Math.max(1, mg - 1); minGallop = mg;
          k = gallopRight(a, tmp[ct], bA, lA, lA - 1); wa = lA - k;
          if (wa > 0) { d -= wa; ca -= wa; for (var q = wa; q >= 1; q--) a[d + q] = a[ca + q]; lA -= wa; if (lA === 0) return succ(); }
          a[d--] = tmp[ct--]; if (--lB === 1) return copyA();
          k = gallopLeft(tmp, a[ca], 0, lB, lB - 1); wb = lB - k;
          if (wb > 0) { d -= wb; ct -= wb; for (q = wb; q >= 1; q--) a[d + q] = tmp[ct + q]; lB -= wb; if (lB === 1) return copyA(); if (lB === 0) return succ(); }
          a[d--] = a[ca--]; if (--lA === 0) return succ();
        }
        mg++; minGallop = mg;
      }
      function succ() { for (var q = 0; q < lB; q++) a[d - (lB - 1) + q] = tmp[q]; }
      function copyA() { d -= lA; ca -= lA; for (var q = lA; q >= 1; q--) a[d + q] = a[ca + q]; a[d] = tmp[ct]; }
    }
    function mergeAt(i) {
      var bA = runs[i][0], lA = runs[i][1], bB = runs[i + 1][0], lB = runs[i + 1][1];
      runs[i] = [bA, lA + lB]; runs.splice(i + 1, 1);
      var k = gallopRight(a, a[bB], bA, lA, 0); bA += k; lA -= k; if (lA === 0) return;
      lB = gallopLeft(a, a[bA + lA - 1], bB, lB, lB - 1); if (lB === 0) return;
      if (lA <= lB) mergeLow(bA, lA, bB, lB); else mergeHigh(bA, lA, bB, lB);
    }
    function L(i) { return runs[i][1]; }
    function ok(m) { return m < 2 || L(m - 2) > L(m - 1) + L(m); }
    var low = 0, rem = n, mr = minRun(n);
    while (rem) {
      var cur = countRun(low, low + rem);
      if (cur < mr) { var f = Math.min(mr, rem); binIns(low, low + cur, low + f); cur = f; }
      runs.push([low, cur]);
      while (runs.length > 1) {
        var m = runs.length - 2;
        if (!ok(m + 1) || !ok(m)) { if (L(m - 1) < L(m + 1)) m--; mergeAt(m); }
        else if (L(m) <= L(m + 1)) mergeAt(m); else break;
      }
      low += cur; rem -= cur;
    }
    while (runs.length > 1) { var j = runs.length - 2; if (j > 0 && L(j - 1) < L(j + 1)) j--; mergeAt(j); }
    return a;
  }
  function gardenFor(h, w, rng, cfg) {
    var n = w * w, feat = h.feat || {}, rock = feat.rock || [], sink = feat.sink || [], best = null;
    var cand = [];
    for (var i = 0; i < n; i++) if (rock.indexOf(i) < 0 && sink.indexOf(i) < 0) cand.push(i);
    v8sort(cand, function (a, b) { return h[b] - h[a] || rng() - 0.5; });   // the same steps in every browser, so a map never depends on which one made it
    var springs = cand.slice(0, 7), sets = null;
    for (var si = 0; si < springs.length; si++) {
      var s = springs[si];
      var plain = wetOf(h, w, w, s, []);                           // check the bare water first: most springs stop here
      if (cfg.deep) { var bare = 0; for (var bi = 0; bi < n; bi++) if (plain[bi] && bi !== s) bare++; if (bare < cfg.deep) continue; }
      var wets = [];
      sets = cfg.pruned ? riverSets(h, w, s, cfg.stones, wets) : stoneSets(h, n, s, cfg.stones);
      if (!cfg.pruned) wets = sets.map(function (st, q) { return q ? simulate(h, w, w, s, st).wet : plain; });
      var exact = []; for (var q = 0; q < sets.length; q++) if (sets[q].length === cfg.stones) exact.push(q);
      for (var t = 0; t < 60; t++) {
        var sol = exact[(rng() * exact.length) | 0], wet = wets[sol], pool = [];
        for (i = 0; i < n; i++) if (wet[i] && i !== s && sink.indexOf(i) < 0 && Math.abs(i % w - s % w) + Math.abs((i / w | 0) - (s / w | 0)) >= 2) pool.push(i);
        if (pool.length < cfg.flowers) continue;
        var fl = [];
        while (fl.length < cfg.flowers) { var x = pool[(rng() * pool.length) | 0]; if (fl.indexOf(x) < 0) fl.push(x); }
        if (fl.every(function (f) { return plain[f]; })) continue;            // must need stones
        if (cfg.far && fl.some(function (f) {                                // a dry fire must sit away from the bare water, so you can't just nudge it over
          if (plain[f]) return false;
          for (var z = 0; z < n; z++) if (plain[z] && Math.abs(z % w - f % w) + Math.abs((z / w | 0) - (f / w | 0)) < cfg.far) return true;
          return false;
        })) continue;
        if (cfg.hidden && sets[sol].filter(function (c) { return !plain[c]; }).length < cfg.hidden) continue;   // stones you only find by thinking a step ahead
        if (cfg.forks && riverShape(simulate(h, w, w, s, sets[sol]), w, w).forks < cfg.forks) continue;           // the answer's water splits: more to trace
        if (cfg.holeTrap) {                                                  // holes matter: the answer steers clear of them, but the bare water or a near miss falls in
          if (sink.some(function (c) { return wet[c]; })) continue;
          var trap = sink.some(function (c) { return plain[c]; });
          for (q = 0; q < sets.length && !trap; q++) {
            if (sets[q].length !== cfg.stones || !sink.some(function (c) { return wets[q][c]; })) continue;
            var got = 0; for (k = 0; k < fl.length; k++) if (wets[q][fl[k]]) got++;
            if (got === fl.length - 1) trap = true;
          }
          if (!trap) continue;
        }
        if (cfg.dryMax != null && fl.filter(function (f) { return plain[f]; }).length > cfg.dryMax) continue;
        var count = 0, minSt = 9;
        for (q = 0; q < sets.length; q++) {
          var ok = true; for (var k = 0; k < fl.length; k++) if (!wets[q][fl[k]]) { ok = false; break; }
          if (ok) { count++; if (sets[q].length < minSt) minSt = sets[q].length; }
        }
        if (minSt !== cfg.stones || count > cfg.maxSol) continue;
        if (cfg.deep) {
          var shallow = false, sr = (s / w) | 0, sc = s % w;
          for (q = 0; q < sets.length && !shallow; q++) {
            var all = true; for (k = 0; k < fl.length; k++) if (!wets[q][fl[k]]) { all = false; break; }
            if (!all) continue;
            var st2 = sets[q];
            if (st2.some(function (c) { return Math.abs((c / w | 0) - sr) + Math.abs(c % w - sc) === 1; })) shallow = true;      // stone right next to Drip
            if (st2.every(function (c) { return plain[c]; })) shallow = true;                                                     // just blocks what you can already see
          }
          if (shallow) continue;
        }
        if (cfg.maxGuess) {
          // guess-proof: among stone spots the plain water passes through, few may work
          var onPath = 0, onWin = 0;
          for (q = 0; q < sets.length; q++) {
            if (sets[q].length !== cfg.stones || !sets[q].some(function (c) { return plain[c]; })) continue;
            onPath++;
            var ok2 = true; for (k = 0; k < fl.length; k++) if (!wets[q][fl[k]]) { ok2 = false; break; }
            if (ok2) onWin++;
          }
          if (!onPath || onWin / onPath > cfg.maxGuess) continue;
        }
        if (cfg.antiGreedy && greedyWins(h, w, s, fl, cfg.stones)) continue;
        if (cfg.minHill && hardness(h, w, s, fl, cfg.stones).hill < cfg.minHill) continue;   // a fair share of sensible tries still win
        if (cfg.together) {                                                  // stones must work together: no stone-by-stone route that never loses a fire
          var solsT = []; for (q = 0; q < sets.length; q++) { if (sets[q].length !== cfg.stones) continue; var okT = true; for (k = 0; k < fl.length; k++) if (!wets[q][fl[k]]) { okT = false; break; } if (okT) solsT.push(sets[q]); }
          if (solsT.some(function (so) { return stepwise(h, w, s, fl, so); })) continue;
        }
        var spread = 0; for (k = 0; k < fl.length; k++) for (var m = k + 1; m < fl.length; m++) spread += Math.abs(fl[k] % w - fl[m] % w) + Math.abs((fl[k] / w | 0) - (fl[m] / w | 0));
        var score = spread * 2 - count * 3 + rng();
        if (!best || score > best.score) best = { score: score, spring: s, flowers: fl.sort(function (a, b) { return a - b; }), stones: sets[sol].slice() };
      }
      if (best && si >= 2) break;
    }
    return best;
  }
  /* How hard a map really is, measured (used from GEN_FROM to pick the hardest of several good maps):
     space  = stone setups that change the water (what a player has to think through),
     sols   = setups that win, hidden = answer stones on squares the bare water never reaches,
     forks  = splits in the answer's river, weak = a stone-by-stone route to the answer that never loses a fire,
     hill   = chance that a player who keeps any stone that puts out one more fire (else any stone on the water) wins. */
  function stepwise(h, w, s, fl, sol) {                         // can the answer go down one stone at a time, each on wet ground, never losing a fire?
    var firesOf = function (st) { return wateredCount({ wet: wetOf(h, w, w, s, st) }, fl); };
    var walk = function (st, left, prev) {
      if (!left.length) return true;
      var wt = wetOf(h, w, w, s, st);
      for (var i = 0; i < left.length; i++) {
        if (!wt[left[i]]) continue;
        var st2 = st.concat(left[i]), k = firesOf(st2);
        if (k >= prev && walk(st2, left.slice(0, i).concat(left.slice(i + 1)), k)) return true;
      }
      return false;
    };
    return walk([], sol, firesOf([]));
  }
  function hardness(h, w, s, fl, K) {
    var sets = riverSets(h, w, s, K), memo = {}, sols = [], plain = simulate(h, w, w, s, []).wet;
    var firesOf = function (st) { return wateredCount({ wet: wetOf(h, w, w, s, st) }, fl); };
    for (var q = 0; q < sets.length; q++) if (sets[q].length === K && firesOf(sets[q]) === fl.length) sols.push(sets[q]);
    var space = 0; for (q = 0; q < sets.length; q++) if (sets[q].length === K) space++;
    var hill = function (st) {
      var key = st.slice().sort(function (a, b) { return a - b; }).join(',');
      if (key in memo) return memo[key];
      var cur = firesOf(st);
      if (cur === fl.length) return (memo[key] = 1);
      if (st.length >= K) return (memo[key] = 0);
      var r = { wet: wetOf(h, w, w, s, st) }, up = [], any = [];
      for (var c = 0; c < w * w; c++) {
        if (!r.wet[c] || c === s || fl.indexOf(c) >= 0 || st.indexOf(c) >= 0) continue;
        any.push(c); if (firesOf(st.concat(c)) > cur) up.push(c);
      }
      var pool = up.length ? up : any, sum = 0;
      for (var i = 0; i < pool.length; i++) sum += hill(st.concat(pool[i]));
      return (memo[key] = pool.length ? sum / pool.length : 0);
    };
    var weak = false;
    var walk = function (st, left, prev) {                        // place the answer's stones in some order, each on wet ground, never losing a fire
      if (!left.length) return true;
      var r = { wet: wetOf(h, w, w, s, st) };
      for (var i = 0; i < left.length; i++) {
        if (!r.wet[left[i]]) continue;
        var st2 = st.concat(left[i]), k = firesOf(st2);
        if (k >= prev && walk(st2, left.slice(0, i).concat(left.slice(i + 1)), k)) return true;
      }
      return false;
    };
    var base = firesOf([]);
    for (q = 0; q < sols.length && !weak; q++) weak = walk([], sols[q], base);
    var sol = sols[0] || [], hidden = sol.filter(function (c) { return !plain[c]; }).length;
    var forks = sol.length ? riverShape(simulate(h, w, w, s, sol), w, w).forks : 0;
    var out = { space: space, sols: sols.length, hidden: hidden, forks: forks, weak: weak, hill: hill([]), greedy: greedyWins(h, w, s, fl, K) };
    out.score = Math.log(space + 1) + 0.6 * hidden + 0.3 * Math.min(forks, 3) - 6 * out.hill - (weak ? 4 : 0) - 0.8 * (sols.length - 1) - (out.greedy ? 3 : 0);
    return out;
  }
  /* Several good maps for one day from one pass over the land (deterministic), then the hardest by hardness(). */
  function pickHardest(seed, n, cfg, d, want, budget) {
    var found = [];
    for (var a = 0; a < budget && found.length < want; a++) {
      var p = build(seed + '#' + a, n, d.min, d.max, d.ratio, d.rocks, d.sinks, true);
      var g = null;
      try { g = gardenFor(p.heights, n, mulberry32(hashStr('garden:' + seed + ':' + a)), cfg); } catch (e) { }   // a spring whose water goes nowhere
      if (!g) continue;
      p.pour = g.spring; p.spring = g.spring; p.flowers = g.flowers; p.stones = g.stones; p.stoneMax = cfg.stones; p.par = g.flowers.length;
      p.hard = hardness(p.heights, n, g.spring, g.flowers, cfg.stones);
      found.push(p);
    }
    if (!found.length) throw new Error('no map for ' + seed);
    found.sort(function (x, y) { return y.hard.score - x.hard.score; });
    return found[0];
  }
  function makeGarden(seed, n, cfg, min, max, ratio, rocks, sinks) {
    for (var a = 0; a < (cfg.cap || (cfg.quick ? 1500 : cfg.maxGuess ? 400 : cfg.antiGreedy ? 300 : cfg.deep ? 120 : 40)); a++) {
      var p = build(seed + (a ? '#' + a : ''), n, min, max, ratio, rocks, sinks, cfg.quick);
      var g = gardenFor(p.heights, n, mulberry32(hashStr('garden:' + seed + ':' + a)), cfg);
      if (!g) continue;
      p.pour = g.spring; p.spring = g.spring; p.flowers = g.flowers; p.stones = g.stones; p.stoneMax = cfg.stones; p.par = g.flowers.length;
      return p;
    }
    throw new Error('no garden for ' + seed);
  }

  /* You win the day at 65% of the perfect river (the Stream rank). Grades: S perfect, A, B (win), C, D. */
  function winAt(par) { return Math.ceil(0.65 * par); }
  function grade(score, par) {
    var f = par > 0 ? score / par : 0;
    return f >= 1 ? 'S' : f >= 0.85 ? 'A' : f >= 0.65 ? 'B' : f >= 0.4 ? 'C' : 'D';
  }
  /* Compact map form for the published daily-map files (used by the leaderboard server to check scores).
     No answer inside (build 123): the files are public, so the stones that win are worked out only when needed (solveMap). */
  function packMap(p) { return { w: p.w, h: Array.prototype.map.call(p.heights, function (x) { return x; }).join(''), rock: (p.heights.feat || {}).rock || [], sink: (p.heights.feat || {}).sink || [], par: p.par, spring: p.spring, flowers: p.flowers, k: p.stoneMax }; }
  function unpackMap(m) {
    var h = Int8Array.from(m.h.split('').map(Number));
    if ((m.rock && m.rock.length) || (m.sink && m.sink.length)) h.feat = { rock: m.rock || [], sink: m.sink || [] };
    return { w: m.w, heights: h, par: m.par, spring: m.spring, flowers: m.flowers, stoneMax: m.k };
  }
  /* The answer to a map, worked out on demand (a hint, the perfect river after a map is finished, a replay).
     Honest note: this only raises the bar. Before build 123 anyone could read the answer straight out of
     maps/YYYY-MM.json; now they have to write code (this solver, like the map maker, is public). That is all a
     game with no server-only maps and an offline copy can do, and it is enough to stop the casual peek.
     Searches only stone sets that change the water (as riverSets does), stopping at the first one that waters
     par fires: about 0.1 ms per map on a phone, a few ms at worst. Stones sorted, or null if none reaches par. */
  function solveMap(m) {
    var h = m.heights, w = m.w, s = m.spring, fl = m.flowers || [], max = m.stoneMax || 0, par = m.par, seen = new Map(), found = null;
    if (!h || !w || par == null) return null;
    (function grow(st) {
      var wt = wetOf(h, w, w, s, st), got = 0;
      for (var f = 0; f < fl.length; f++) if (wt[fl[f]]) got++;
      if (got >= par) { found = st; return; }
      if (st.length >= max) return;
      for (var c = 0; c < w * w && !found; c++) {
        if (!wt[c] || c === s || st.indexOf(c) >= 0) continue;
        var s2 = st.concat(c).sort(function (a, b) { return a - b; }), k = 0;
        for (var i = 0; i < s2.length; i++) k = k * 97 + s2[i] + 1;
        if (seen.has(k)) continue;
        seen.set(k, 1); grow(s2);
      }
    })([]);
    return found;
  }
  var RANKS = [
    { name: 'Delta', min: 1 }, { name: 'River', min: 0.85 }, { name: 'Stream', min: 0.65 },
    { name: 'Brook', min: 0.40 }, { name: 'Trickle', min: 0 }
  ];
  function rank(score, par) {
    var f = par > 0 ? score / par : 0;
    for (var i = 0; i < RANKS.length; i++) if (f >= RANKS[i].min) return RANKS[i].name;
    return 'Trickle';
  }

  /* Spoiler-free share card. pours = scores in order. */
  /* Cells still needed for the next rank up, or null at Delta. */
  function nextRank(score, par) {
    for (var i = RANKS.length - 1; i >= 0; i--) {
      var need = Math.ceil(RANKS[i].min * par);
      if (RANKS[i].min > 0 && need > score) return { name: RANKS[i].name, cells: need - score };
    }
    return null;
  }

  /* Wordle-style share: one square per try (yellow = short of a win, green = a win, star = every fire out).
     Words: "perfect" only when every fire went out on the first try, "cleared" when it took more tries. */
  function shareText(num, pours, par, url, tag, maxTries) {
    var best = Math.max.apply(null, pours), need = winAt(par);
    var row = pours.map(function (c) { return c >= par ? '\u2B50' : c >= need ? '\uD83D\uDFE9' : '\uD83D\uDFE8'; }).join('');
    var at = pours.indexOf(best) + 1, tries = maxTries || pours.length;
    var line = best + '/' + par + (best >= par ? (at === 1 ? ' perfect' : ' cleared') : best >= need ? ' win' : '') + ' on try ' + at + '/' + tries;
    return 'Runnel #' + num + (tag ? ' \u00B7 ' + tag : '') + '\n' + line + '\n' + row + '\n' + url;
  }

  /*
   * Flow arrows: for every square, where water poured there would go next on a dry board
   * (same rule as simulate's first step). Bits: 1 up, 2 down, 4 left, 8 right; 16 = a pool
   * (nowhere lower or level to go). Stones get 0.
   */
  /* Build 145: every way the water left square i on river r (a split has more than one; 0 where the water stops).
     The map's arrows on the water's own path come from here, so they can only ever point where the water really went. */
  function riverOuts(r, i, w) {
    var n = r.wet.length, col = i % w, m = 0;
    if (i - w >= 0 && r.wet[i - w] && (r.inc[i - w] & 2)) m |= 1;
    if (i + w < n && r.wet[i + w] && (r.inc[i + w] & 1)) m |= 2;
    if (col > 0 && r.wet[i - 1] && (r.inc[i - 1] & 8)) m |= 4;
    if (col < w - 1 && r.wet[i + 1] && (r.inc[i + 1] & 4)) m |= 8;
    return m;
  }
  function flowDirs(h, w, ht, stones) {
    var size = w * ht, st = new Uint8Array(size), out = new Uint8Array(size);
    for (var k = 0; k < stones.length; k++) st[stones[k]] = 1;
    var feat = h.feat;
    if (feat && feat.rock) feat.rock.forEach(function (x) { st[x] = 1; });
    for (var c = 0; c < size; c++) {
      if (st[c]) continue;
      if (feat && feat.sink && feat.sink.indexOf(c) >= 0) { out[c] = 16; continue; }
      var r = (c / w) | 0, col = c % w, nb = [], best = 99, m = 0;
      if (r > 0) nb.push([c - w, 1]);
      if (r < ht - 1) nb.push([c + w, 2]);
      if (col > 0) nb.push([c - 1, 4]);
      if (col < w - 1) nb.push([c + 1, 8]);
      nb.forEach(function (n) { if (!st[n[0]] && h[n[0]] <= h[c] && h[n[0]] < best) best = h[n[0]]; });
      nb.forEach(function (n) { if (!st[n[0]] && h[n[0]] === best) m |= n[1]; });
      out[c] = m || 16;
    }
    return out;
  }

  /*
   * River DNA: names a river's real shape from its flow graph (never at random).
   * forks = squares feeding 2+ squares, merges = squares fed by 2+, turns = bends on single
   * channels, ends = squares where water stops, reach = widest span in rows or columns.
   */
  var DNA = {
    braided: { name: 'Braided', line: 'It split and met again, weaving channels together.' },
    fan: { name: 'Fan', line: 'It spread into several mouths, like a delta.' },
    confluence: { name: 'Confluence', line: 'Separate channels joined into one.' },
    fork: { name: 'Fork', line: 'The water split into two channels.' },
    meander: { name: 'Meander', line: 'A single channel that bends and winds.' },
    straight: { name: 'Straight run', line: 'A single channel with at most one bend.' }
  };
  /* Bonus goals in plain words (no shape names to learn) */
  var PLAIN = { braided: 'Make a river that splits and joins back up', fan: 'Make a river that ends in 3 or more places', confluence: 'Make two streams that join into one',
    fork: 'Make a river that splits in two', meander: 'Make one winding river with no splits', straight: 'Make a river with at most one bend' };
  function riverShape(r, w, ht) {
    var size = w * ht, out = new Uint8Array(size), forks = 0, merges = 0, turns = 0, ends = 0, wet = [];
    var rmin = ht, rmax = -1, cmin = w, cmax = -1;
    var dirOf = function (m) { return m === 1 ? 'u' : m === 2 ? 'd' : m === 4 ? 'l' : m === 8 ? 'r' : ''; };
    var src = function (i, m) { return m === 1 ? i - w : m === 2 ? i + w : m === 4 ? i - 1 : i + 1; };
    for (var i = 0; i < size; i++) {
      if (!r.wet[i]) continue;
      wet.push(i);
      var row = (i / w) | 0, col = i % w;
      rmin = Math.min(rmin, row); rmax = Math.max(rmax, row); cmin = Math.min(cmin, col); cmax = Math.max(cmax, col);
      var m = r.inc[i], n = 0;
      [1, 2, 4, 8].forEach(function (b) { if (m & b) { n++; out[src(i, b)]++; } });
      if (n >= 2) merges++;
    }
    wet.forEach(function (i) {
      if (out[i] >= 2) forks++;
      if (!out[i]) ends++;
      var d = dirOf(r.inc[i]);
      if (d) { var p = src(i, r.inc[i]), pd = dirOf(r.inc[p]); if (pd && pd !== d) turns++; }
    });
    var reach = Math.max(rmax - rmin, cmax - cmin) + 1;
    var key = merges >= 2 ? 'braided' : merges === 1 ? 'confluence' : ends >= 3 ? 'fan'
      : forks >= 1 ? 'fork' : turns >= 2 ? 'meander' : 'straight';
    var traits = [];
    if (reach >= Math.max(w, ht) - 1) traits.push('Long reach');
    if (turns >= 6) traits.push('Twisty');
    if (forks + merges === 0 && r.count >= 12) traits.push('Single channel');
    return { key: key, name: DNA[key].name, line: DNA[key].line, trait: traits[0] || '',
      forks: forks, merges: merges, turns: turns, ends: ends, reach: reach };
  }

  /* Field note: a true, non-spoiler fact about today's terrain (where the high ground is). */
  function fieldNote(h, w, ht) {
    var sx = 0, sy = 0, n = 0, lx = 0, ly = 0, ln = 0;
    for (var i = 0; i < w * ht; i++) {
      var x = i % w - (w - 1) / 2, y = ((i / w) | 0) - (ht - 1) / 2;
      if (h[i] >= 8) { sx += x; sy += y; n++; }
      if (h[i] <= 2) { lx += x; ly += y; ln++; }
    }
    var where = function (x, y) {
      var t = 0.15 * w, ns = y < -t ? 'north' : y > t ? 'south' : '', ew = x < -t ? 'west' : x > t ? 'east' : '';
      return ns && ew ? ns + '-' + ew : ns || ew || 'middle';
    };
    var hi = where(sx / n, sy / n), lo = where(lx / ln, ly / ln);
    var at = function (p) { return p === 'middle' ? 'in the middle' : 'to the ' + p; };
    return 'High ground lies ' + at(hi) + (lo !== hi ? '; lowlands ' + at(lo) : '') + '.';
  }

  /* One tally of the daily maps, built from the per-map records, so every Stats number, the calendar and the tries chart
     agree. hist: { b, i, p } maps of day -> { b: best fires, p: fires on the map, h: hints }; rec(d, k): that map's saved
     record (its pours) or null; today: 'YYYY-MM-DD'; tries(d, k): tries the map allows. A map counts once it is finished
     (every fire out, or out of tries, or its day is over); today's unfinished maps show only as "so far" on their day. */
  function mapTally(hist, rec, today, tries) {
    var out = { maps: 0, won: 0, lost: 0, first: 0, hinted: 0, spread: { 1: 0, 2: 0, 3: 0, 4: 0, x: 0 }, known: 0, days: {}, allClear: 0 };
    ['b', 'i', 'p'].forEach(function (d) {
      var h = (hist && hist[d]) || {};
      Object.keys(h).forEach(function (k) {
        var e = h[k]; if (!e || typeof e !== 'object') return;
        var r = rec(d, k) || {}, ps = Array.isArray(r.pours) ? r.pours : [], par = +e.p || 0, won = (+e.b || 0) >= par;
        var at = 0; for (var j = 0; j < ps.length; j++) if (ps[j] && (+ps[j].c || 0) >= par) { at = j + 1; break; }
        var over = won || !!r.closed || (ps.length > 0 && ps.length >= tries(d, k)) || k < today;
        var day = out.days[k] || (out.days[k] = { played: 0, cleared: 0, open: 0 });
        day.played++;
        if (won) day.cleared++; else if (!over) day.open++;
        if (!over) return;
        out.maps++;
        if (+r.hints || +e.h) out.hinted++;
        if (won) {
          out.won++;
          if (at) { out.known++; out.spread[Math.min(4, at)]++; if (at === 1) out.first++; }   // a very old map kept no pours: it counts as won, its tries are unknown
        } else { out.lost++; out.known++; out.spread.x++; }
      });
    });
    out.allClear = Object.keys(out.days).filter(function (k) { return out.days[k].cleared >= 3; }).length;
    return out;
  }

  /* After the server answers 410 (this id was deleted), the phone's scores go under a brand-new id, which has no earlier
     maps on the server: an Intermediate or Pro score sent alone would be refused ("Clear the earlier map first") and lost.
     So each day waiting in the outbox is rebuilt from its first try, earlier levels first, from the tries the phone saved
     (rec(d, k) gives that map's record). A day whose saved tries don't cover what is waiting keeps just its waiting scores.
     off: a day the player deleted their data on, left exactly as it was. Every rebuilt score is marked re, so a second 410
     can't loop. The weekly map (d 'w') is one level of its own. */
  function resendFromStart(box, rec, off) {
    var top = {}, out = [], done = {}, ORD = ['b', 'i', 'p'];
    var gk = function (it) { return it.diff === 'w' ? 'w:' + it.date : off === it.date ? '' : 'd:' + it.date; };
    box.forEach(function (it) { var g = gk(it); if (g && it.diff !== 'w') top[g] = Math.max(top[g] || 0, ORD.indexOf(it.diff)); });
    box.forEach(function (it) {
      var g = gk(it);
      if (!g) { out.push(it); return; }
      if (done[g]) return;
      done[g] = 1;
      var lv = it.diff === 'w' ? ['w'] : ORD.slice(0, top[g] + 1), all = [];
      lv.forEach(function (d) { var r = rec(d, it.date); ((r && Array.isArray(r.pours)) ? r.pours : []).forEach(function (p, n) { all.push({ diff: d, date: it.date, stones: ((p && p.s) || []).slice(), t: n + 1, re: 1 }); }); });
      var waiting = box.filter(function (y) { return gk(y) === g; });
      var covered = waiting.every(function (y) { return all.some(function (z) { return z.diff === y.diff && z.t === y.t; }); });
      (covered ? all : waiting.map(function (y) { var c = JSON.parse(JSON.stringify(y)); c.re = 1; return c; })).forEach(function (z) { out.push(z); });
    });
    return out;
  }

  var api = { riverOuts: riverOuts, resendFromStart: resendFromStart, weekKey: weekKey, makeWeekly: makeWeekly, BUILD: 145, wetOf: wetOf, GEN_FROM: GEN_FROM, GEN_TO: GEN_TO, hardness: hardness, pickHardest: pickHardest, GARDEN: GARDEN, makeGarden: makeGarden, PRO: PRO, PRO_FROM: PRO_FROM, CURVE: CURVE, CURVE_FROM: CURVE_FROM, HOLE_FROM: HOLE_FROM, DEEP_TO: DEEP_TO, riverSets: riverSets, greedyWins: greedyWins, wateredCount: wateredCount, stoneSets: stoneSets, flowDirs: flowDirs, riverShape: riverShape, fieldNote: fieldNote, DNA: DNA, N: N, EPOCH: EPOCH, simulate: simulate, solve: solve, genHeights: genHeights, makePuzzle: makePuzzle, makeDaily: makeDaily, winAt: winAt, grade: grade, packMap: packMap, unpackMap: unpackMap, solveMap: solveMap, DIFFS: DIFFS, makePractice: makePractice, nextRank: nextRank,
    dateKeyUTC: dateKeyUTC, dateKeyLocal: dateKeyLocal, nextLocalMidnight: nextLocalMidnight,
    allSolutions: allSolutions, bonusGoal: bonusGoal, bonusMet: bonusMet, setupsAtLeast: setupsAtLeast, setupCount: setupCount, cellName: cellName, puzzleNumber: puzzleNumber, rank: rank, RANKS: RANKS, shareText: shareText,
    mulberry32: mulberry32, hashStr: hashStr, mapTally: mapTally };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Runnel = api;
})(this);

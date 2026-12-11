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
    if (st[pour]) return { wet: wet, inc: inc, steps: [], count: 0 };
    wet[pour] = 1; born[pour] = 0;
    var frontier = [pour], steps = [[pour]], count = 1;
    var nb = [0, 0, 0, 0];
    while (frontier.length) {
      var targets = [], from = [];
      for (var f = 0; f < frontier.length; f++) {
        var c = frontier[f], r = (c / w) | 0, col = c % w, n = 0;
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
  function puzzleNumber(key) { return Math.round((Date.parse(key) - Date.parse(EPOCH)) / 864e5) + 1; }

  /* Tries up to 2,000 seeded attempts. The test suite sweeps two years of dates and requires every
     map to pass on the main filter; the documented fallback (par in range, stoneless ratio
     ignored, flagged fallback:true) exists only so the game can never fail to load. */
  function build(seed, n, min, max, ratio) {
    var backup = null;
    for (var attempt = 0; attempt < 2000; attempt++) {
      var rng = mulberry32(hashStr(seed + ':' + attempt));
      var h = genHeights(rng, n, n), s = solve(h, n, n);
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
  /* Practice maps: small and gentle (5x5) or full size (7x7). Never scored. */
  function makePractice(seed, n) {
    return n === 5 ? build('practice5:' + seed, 5, 8, 15, 0.8) : build('practice7:' + seed, 7, PAR_MIN, PAR_MAX, STONELESS_MAX);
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

  function shareText(num, pours, par, url, relaxed) {
    var best = Math.max.apply(null, pours), bi = pours.indexOf(best);
    var drops = pours.map(function (_, i) { return i === bi ? '🌊' : '💧'; }).join('');
    var filled = Math.max(0, Math.min(10, Math.round(best / par * 10)));
    if (best < par && filled === 10) filled = 9;
    var bar = new Array(filled + 1).join('▰') + new Array(10 - filled + 1).join('▱');
    return 'Runnel #' + num + ' · ' + rank(best, par) + (relaxed ? ' (relaxed)' : '') + '\n' + best + '/' + par + ' · pours ' + drops +
      '\n' + bar + '\n' + url;
  }

  var api = { N: N, EPOCH: EPOCH, simulate: simulate, solve: solve, genHeights: genHeights, makePuzzle: makePuzzle, makePractice: makePractice, nextRank: nextRank,
    dateKeyUTC: dateKeyUTC, puzzleNumber: puzzleNumber, rank: rank, RANKS: RANKS, shareText: shareText,
    mulberry32: mulberry32, hashStr: hashStr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Runnel = api;
})(this);

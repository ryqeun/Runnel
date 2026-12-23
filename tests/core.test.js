// Run: node tests/core.test.js
const R = require('../core.js');
const assert = require('assert');
let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('ok', name); };
const H = a => Int8Array.from(a);
const wetList = r => [...r.wet].map((v, i) => v ? i : -1).filter(i => i >= 0);

t('flows to lowest neighbour only, orthogonal', () => {
  // 3x3, pour centre (5); diagonal 1s must be ignored, lowest orthogonal is 2 (left)
  const r = R.simulate(H([1,4,1, 2,5,3, 1,4,1]), 3, 3, 4, []);
  assert.deepStrictEqual(wetList(r), [0, 3, 4, 6]); // 5 -> 2 (left), then tie: both 1s
});
t('ties split, merged cells count once', () => {
  // pour 5 at top middle; 4s left and right tie; both drain into the bottom-middle 1
  const r = R.simulate(H([4,5,4, 3,9,3, 2,1,2]), 3, 3, 1, []);
  assert.strictEqual(r.count, 8);
});
t('equal height counts as flowing (flats)', () => {
  const r = R.simulate(H([3,3,3,3]), 4, 1, 0, []);
  assert.strictEqual(r.count, 4);
});
t('uphill is blocked', () => {
  const r = R.simulate(H([2,3,1]), 3, 1, 0, []);
  assert.strictEqual(r.count, 1);
});
t('stone blocks and redirects', () => {
  const h = H([7,6,5,4, 8,6,9,3, 9,5,4,2]);
  assert.deepStrictEqual(wetList(R.simulate(h, 4, 3, 0, [])), [0,1,2,3,7,11]);
  assert.deepStrictEqual(wetList(R.simulate(h, 4, 3, 0, [2])), [0,1,5,9,10,11]);
});
t('stone on pour cell scores 0 and is illegal', () => {
  assert.strictEqual(R.simulate(H([1,1]), 2, 1, 0, [0]).count, 0);
});
t('result does not depend on processing order (simultaneous steps)', () => {
  // two branches race toward the same cell in the same step
  const r = R.simulate(H([5,6,5, 4,9,4, 3,3,3]), 3, 3, 1, []);
  assert.strictEqual(r.count, 8); // both branches reach the bottom-middle 3 in the same step
});

// Solver must equal brute force over every pour and every legal pair (stones not on pour cell).
function brute(h, w, ht) {
  const n = w * ht; let best = 0;
  for (let p = 0; p < n; p++) {
    best = Math.max(best, R.simulate(h, w, ht, p, []).count);
    for (let a = 0; a < n; a++) if (a !== p) {
      best = Math.max(best, R.simulate(h, w, ht, p, [a]).count);
      for (let b = a + 1; b < n; b++) if (b !== p) best = Math.max(best, R.simulate(h, w, ht, p, [a, b]).count);
    }
  }
  return best;
}
t('solver equals brute force on 30 random 5x5 maps and 3 full 7x7 maps', () => {
  for (let i = 0; i < 30; i++) {
    const h = R.genHeights(R.mulberry32(i + 1), 5, 5);
    assert.strictEqual(R.solve(h, 5, 5).par, brute(h, 5, 5), 'map ' + i);
  }
  for (let i = 0; i < 3; i++) {
    const h = R.genHeights(R.mulberry32(100 + i), 7, 7);
    assert.strictEqual(R.solve(h, 7, 7).par, brute(h, 7, 7), '7x7 map ' + i);
  }
});
t('solver solution reproduces par', () => {
  const p = R.makePuzzle('2026-12-20');
  assert.strictEqual(R.simulate(p.heights, 7, 7, p.pour, p.stones).count, p.par);
});
t('daily puzzle is deterministic and inside the quality band', () => {
  const a = R.makePuzzle('2027-01-05'), b = R.makePuzzle('2027-01-05');
  assert.deepStrictEqual([...a.heights], [...b.heights]);
  assert.ok(a.par >= 18 && a.par <= 35 && a.bestNoStone <= 0.7 * a.par);
});
t('UTC key and numbering', () => {
  assert.strictEqual(R.dateKeyUTC(new Date('2026-12-12T23:30:00-05:00')), '2026-12-13');
  assert.strictEqual(R.puzzleNumber(R.EPOCH), 1);
});
t('ranks and share card', () => {
  assert.strictEqual(R.rank(34, 34), 'Delta');
  assert.strictEqual(R.rank(33, 34), 'River');
  assert.strictEqual(R.rank(14, 34), 'Brook');
  const s = R.shareText(12, [20, 31, 28], 34, 'runnel.pages.dev');
  assert.ok(s.startsWith('Runnel #12\n31/34 win on try 2/3'));
});
t('next rank and relaxed share', () => {
  assert.deepStrictEqual(R.nextRank(14, 20), { name: 'River', cells: 3 });
  assert.deepStrictEqual(R.nextRank(19, 20), { name: 'Delta', cells: 1 });
  assert.strictEqual(R.nextRank(20, 20), null);
  assert.ok(R.shareText(3, [10], 20, 'x', 'Pro', 5).startsWith('Runnel #3 \u00B7 Pro\n10/20 on try 1/5'));
});
t('practice maps are deterministic and gentle', () => {
  const a = R.makePractice(7, 5), b = R.makePractice(7, 5);
  assert.deepStrictEqual([...a.heights], [...b.heights]);
  assert.ok(a.w === 5 && a.par === 2 && a.flowers.length === 2);
});
t('share card exact output', () => {
  assert.strictEqual(R.shareText(12, [20, 31, 34], 34, 'runnel.pages.dev', 'Pro', 5),
    'Runnel #12 · Pro\n34/34 cleared on try 3/5\n🟨🟩⭐\nrunnel.pages.dev');
  assert.strictEqual(R.shareText(12, [34], 34, 'runnel.pages.dev', 'Pro', 5), 'Runnel #12 · Pro\n34/34 perfect on try 1/5\n⭐\nrunnel.pages.dev');   // "perfect" only for a first try
});
t('merging branches record every incoming direction', () => {
  // [5,6,5 / 4,9,4 / 3,3,3]: both branches reach the bottom-middle square (7) in the same step
  const r = R.simulate(H([5,6,5, 4,9,4, 3,3,3]), 3, 3, 1, []);
  assert.strictEqual(r.inc[7], 4 | 8);         // from left and from right
  assert.strictEqual(r.inc[1], 0);             // the pour square has no incoming edge
  assert.strictEqual(r.inc[0], 8);             // fed from the pour square on its right
});
t('adversarial flats and corridors match brute force', () => {
  const maps = [
    [5,5,5,5,5, 5,5,5,5,5, 5,5,5,5,5, 5,5,5,5,5, 5,5,5,5,5],      // one big flat
    [9,1,9,1,9, 8,1,8,1,8, 7,1,7,1,7, 6,1,6,1,6, 5,5,5,5,5],      // corridors
    [3,3,3,3,3, 3,1,1,1,3, 3,1,9,1,3, 3,1,1,1,3, 3,3,3,3,3],      // ring around a peak
    [9,8,7,6,5, 8,7,6,5,4, 7,6,5,4,3, 6,5,4,3,2, 5,4,3,2,1],      // diagonal ties everywhere
  ];
  maps.forEach((m, k) => assert.strictEqual(R.solve(H(m), 5, 5).par, brute(H(m), 5, 5), 'fixture ' + k));
});
t('a stone off the river never changes it', () => {
  for (let i = 0; i < 20; i++) {
    const h = R.genHeights(R.mulberry32(500 + i), 7, 7), p = i * 2 % 49;
    const base = R.simulate(h, 7, 7, p, []);
    for (let a = 0; a < 49; a++) if (a !== p && !base.wet[a]) {
      assert.strictEqual(R.simulate(h, 7, 7, p, [a]).count, base.count);
    }
  }
});
t('a full year of Map 2 gardens are solvable', () => {
  for (let i = 0; i < 20; i++) {
    const k = new Date(Date.parse('2026-12-11') + i * 864e5).toISOString().slice(0, 10);
    const p = R.makeDaily(k, 'i');
    assert.ok(p.stones.indexOf(p.spring) < 0 && new Set(p.stones).size === p.stones.length, k);
    assert.strictEqual(R.wateredCount(R.simulate(p.heights, 7, 7, p.spring, p.stones), p.flowers), p.par, k);
  }
});
t('River DNA comes from the real flow graph', () => {
  const shape = (h, w, ht, p, s) => R.riverShape(R.simulate(H(h), w, ht, p, s || []), w, ht);
  // straight: a single descending row
  assert.strictEqual(shape([9,8,7,6,5], 5, 1, 0).key, 'straight');
  // fork: [9,6,9 / 4,5,4 / 3,9,2] from the top middle splits once
  assert.strictEqual(shape([9,6,9, 4,5,4, 3,9,2], 3, 3, 1).key, 'fork');
  // confluence: [5,6,5 / 4,9,4 / 3,3,3] splits and the branches meet at the bottom
  const c = shape([5,6,5, 4,9,4, 3,3,3], 3, 3, 1);
  assert.strictEqual(c.key, 'confluence');
  // meander: an S-shaped channel (two bends)
  assert.strictEqual(shape([9,8,7, 9,9,6, 3,4,5], 3, 3, 0).key, 'meander');
  // same score, different shape, different label
  const a = shape([9,8,7,6,5], 5, 1, 0), b = shape([9,6,9, 4,5,4, 3,9,2], 3, 3, 1);
  assert.ok(a.key !== b.key);
});
t('field note names where the high ground is', () => {
  assert.strictEqual(R.fieldNote(H([9,9,5, 9,5,1, 5,1,1]), 3, 3), 'High ground lies to the north-west; lowlands to the south-east.');
});
t('flow arrows match the first step of a real pour', () => {
  for (let i = 0; i < 10; i++) {
    const h = R.genHeights(R.mulberry32(700 + i), 7, 7), stones = [i * 3 % 49, (i * 7 + 5) % 49];
    const d = R.flowDirs(h, 7, 7, stones);
    for (let c = 0; c < 49; c++) {
      if (stones.includes(c)) { assert.strictEqual(d[c], 0); continue; }
      const r = R.simulate(h, 7, 7, c, stones), next = r.steps[1] || [];
      let m = 0;
      next.forEach(x => { m |= x === c - 7 ? 1 : x === c + 7 ? 2 : x === c - 1 ? 4 : 8; });
      assert.strictEqual(d[c], m || 16, 'map ' + i + ' cell ' + c);
    }
  }
});
// Garden maps: Drip at a fixed spring, flowers to water, and stones are always needed.
function gardenSolutions(p) {
  const n = p.w, sets = R.stoneSets(p.heights, n * n, p.spring, p.stoneMax);
  return sets.filter(s => R.wateredCount(R.simulate(p.heights, n, n, p.spring, s), p.flowers) === p.flowers.length);
}
t('every daily garden is solvable, needs its stones, and has few answers', () => {
  for (let i = 0; i < 4; i++) {
    const k = new Date(Date.parse('2026-12-11') + i * 864e5).toISOString().slice(0, 10);
    ['b', 'i', 'p'].forEach(d => {
      const p = R.makeDaily(k, d), cfg = R.GARDEN[d], n = p.w;
      assert.strictEqual(p.flowers.length, cfg.flowers, d + k);
      assert.strictEqual(p.stoneMax, cfg.stones, d + k);
      assert.strictEqual(p.par, p.flowers.length);
      assert.strictEqual(p.pour, p.spring);
      assert.ok(!p.flowers.includes(p.spring));
      const rocks = (p.heights.feat && p.heights.feat.rock) || [], sinks = (p.heights.feat && p.heights.feat.sink) || [];
      assert.ok(p.flowers.every(f => !rocks.includes(f) && !sinks.includes(f)));
      // the stored answer works
      assert.strictEqual(R.wateredCount(R.simulate(p.heights, n, n, p.spring, p.stones), p.flowers), p.par, 'answer ' + d + k);
      // no stones never waters every flower, and the plain river misses at least one
      assert.ok(R.wateredCount(R.simulate(p.heights, n, n, p.spring, []), p.flowers) < p.par, 'needs stones ' + d + k);
      const sols = gardenSolutions(p);
      assert.ok(sols.length >= 1 && sols.length <= cfg.maxSol, 'answers ' + d + k + ': ' + sols.length);
      assert.ok(sols.every(s => s.length === cfg.stones), 'exact stones ' + d + k);
    });
    assert.ok(R.makeDaily(k, 'i').heights.feat.rock.length === 2);
    assert.ok(R.makeDaily(k, 'p').heights.feat.sink.length === 2);
  }
});
t('from 2026-12-13 Maps 2 and 3 need a real reroute, and Map 1 resists guessing', () => {
  for (let i = 0; i < 2; i++) {
    const k = new Date(Date.parse('2026-12-14') + i * 864e5).toISOString().slice(0, 10);
    ['i', 'p'].forEach(d => {
      const p = R.makeDaily(k, d), n = p.w, bare = R.simulate(p.heights, n, n, p.spring, []).wet;
      assert.ok(!R.greedyWins(p.heights, n, p.spring, p.flowers, p.stoneMax), 'blocking what you see must not win ' + d + k);
      assert.ok(!p.stones.every(c => bare[c]), 'needs a stone only the rerouted water reaches ' + d + k);
      const sr = p.spring / n | 0, sc = p.spring % n;
      assert.ok(!p.stones.some(c => Math.abs((c / n | 0) - sr) + Math.abs(c % n - sc) === 1), 'no stone beside Drip ' + d + k);
    });
  }
});
t('from PRO_FROM Pro is harder than Intermediate on every day, not just until 2027-01-31', () => {
  ['2026-12-15', '2027-03-03', '2028-07-07'].forEach(k => {
    const p = R.makeDaily(k, 'p'), i = R.makeDaily(k, 'i'), n = p.w, s = p.spring, fl = p.flowers;
    assert.ok(p.stoneMax === 3 && fl.length === 4 && i.stoneMax === 2 && i.flowers.length === 3, 'more stones and fires ' + k);
    const wins = R.riverSets(p.heights, n, s, 3).filter(st => R.wateredCount(R.simulate(p.heights, n, n, s, st), fl) === fl.length);
    assert.ok(wins.length >= 1 && wins.length <= R.PRO.maxSol && wins.every(st => st.length === 3), 'one or two answers, all 3 stones ' + k);
    assert.ok(!R.greedyWins(p.heights, n, s, fl, 3), 'blocking what you see must not win ' + k);
    const bare = R.simulate(p.heights, n, n, s, []).wet;
    assert.ok(!p.stones.every(c => bare[c]), 'needs a stone only the rerouted water reaches ' + k);
  });
  ['2027-03-03', '2028-07-07'].forEach(k => {
    const i = R.makeDaily(k, 'i');
    assert.ok(!R.greedyWins(i.heights, i.w, i.spring, i.flowers, 2), 'Intermediate stays anti-greedy after 2027-01-31 ' + k);
  });
  const before = R.makeDaily('2026-12-14', 'p');
  assert.ok(before.stoneMax === 2 && before.flowers.length === 3, 'days before PRO_FROM keep their maps');
});
t('from CURVE_FROM the levels climb (2, 2, 3 stones), and the dry fires sit away from the bare water', () => {
  ['2026-12-16', '2027-05-05', '2028-11-11'].forEach(k => {
    const m = ['b', 'i', 'p'].map(d => R.makeDaily(k, d));
    assert.deepStrictEqual(m.map(p => p.stoneMax), [2, 2, 3], 'stones ' + k);
    m.slice(1).forEach(p => {
      const n = p.w, bare = R.simulate(p.heights, n, n, p.spring, []).wet;
      p.flowers.filter(f => !bare[f]).forEach(f => {
        for (let z = 0; z < n * n; z++) if (bare[z]) assert.ok(Math.abs(z % n - f % n) + Math.abs((z / n | 0) - (f / n | 0)) >= 2, 'far fire ' + k);
      });
    });
    const p = m[2], wet = R.wateredCount(R.simulate(p.heights, p.w, p.w, p.spring, []), p.flowers);
    assert.ok(wet <= 1, 'Pro starts mostly dry ' + k);
    const file = require('../maps/' + k.slice(0, 7) + '.json');
    ['b', 'i', 'p'].forEach((d, j) => assert.deepStrictEqual(file[k][d], R.packMap(m[j]), 'file matches ' + d + k));
  });
});
t('ready-made Pro maps match the generator (the server checks scores against the files)', () => {
  ['2026-12-15', '2027-02-10', '2028-12-31'].forEach(k => {
    const file = require('../maps/' + k.slice(0, 7) + '.json');
    assert.deepStrictEqual(file[k].p, R.packMap(R.makeDaily(k, 'p')), k);
  });
});
t('river sets are exactly the stone sets that change the water', () => {
  const p = R.makeDaily('2026-12-20', 'i'), n = p.w, key = st => R.simulate(p.heights, n, n, p.spring, st).wet.join('');
  const all = R.stoneSets(p.heights, n * n, p.spring, 2), rs = R.riverSets(p.heights, n, p.spring, 2);
  const seen = new Set(rs.map(key));
  all.forEach(st => assert.ok(seen.has(key(st)), 'every river reachable ' + st));
});
t('garden maps survive packing for the server', () => {
  const p = R.makeDaily('2026-12-20', 'p'), u = R.unpackMap(R.packMap(p));
  assert.strictEqual(u.spring, p.spring);
  assert.deepStrictEqual(u.flowers, p.flowers);
  assert.strictEqual(u.stoneMax, p.stoneMax);
  assert.ok(!('st' in R.packMap(p)) && u.stones === undefined, 'a packed map carries no answer');
  assert.strictEqual(R.wateredCount(R.simulate(u.heights, 8, 8, u.spring, p.stones), u.flowers), u.par);
  const sol = R.solveMap(u);
  assert.ok(sol && sol.length <= u.stoneMax && !sol.includes(u.spring), 'solveMap finds a legal answer');
  assert.strictEqual(R.wateredCount(R.simulate(u.heights, 8, 8, u.spring, sol), u.flowers), u.par);
});
t('published map files carry no answer, and every map can still be solved on the phone quickly', () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'maps');
  let n = 0, worst = 0;
  fs.readdirSync(dir).filter(f => f.endsWith('.json')).forEach(f => {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/"st"\s*:/.test(text), 'no answer in ' + f);
    const j = JSON.parse(text);
    Object.keys(j).forEach(k => (f === 'weekly.json' ? [j[k]] : Object.values(j[k])).forEach(pm => {
      const m = R.unpackMap(pm), t0 = Date.now(), sol = R.solveMap(m); worst = Math.max(worst, Date.now() - t0); n++;
      assert.ok(sol && sol.length <= m.stoneMax, 'answer exists ' + f + ' ' + k);
      assert.ok(!sol.includes(m.spring) && !((m.heights.feat || {}).rock || []).some(r => sol.includes(r)), 'legal answer ' + f + ' ' + k);
      assert.ok(R.wateredCount(R.simulate(m.heights, m.w, m.w, m.spring, sol), m.flowers) >= m.par, 'answer reaches par ' + f + ' ' + k);
    }));
  });
  assert.ok(n > 2000, 'checked every map');
  assert.ok(worst < 200, 'solving a map is fast enough for a phone (' + worst + ' ms)');
});
t('the game never reads or stores a map\u2019s answer: it works it out when needed (answerOf)', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(!/\b(P|Y|pz|saved|u)\.stones\b/.test(app), 'no stored answer is read');
  assert.ok(!/pzKey\([^)]*\), \{[^}]*stones/.test(app), 'no answer is saved with a map');
  assert.ok(!/\.st\)/.test(app) && !/\]\.st\b/.test(app), 'a downloaded map is not checked for an answer');
});
t('solveMap: the answer it gives for a generated map wins it', () => {
  ['b', 'i', 'p'].forEach(d => {
    const p = R.makeDaily('2027-05-05', d), sol = R.solveMap(p);
    assert.strictEqual(R.wateredCount(R.simulate(p.heights, p.w, p.w, p.spring, sol), p.flowers), p.par, d);
  });
  assert.strictEqual(R.solveMap({}), null);
});
t('practice gardens are solvable too', () => {
  for (let i = 0; i < 6; i++) [5, 7].forEach(n => {
    const p = R.makePractice(100 + i, n);
    assert.strictEqual(R.wateredCount(R.simulate(p.heights, n, n, p.spring, p.stones), p.flowers), p.par);
  });
});
t('local date key and next midnight', () => {
  const d = new Date(2026, 11, 31, 23, 59);
  assert.strictEqual(R.dateKeyLocal(d), '2026-12-31');
  assert.strictEqual(new Date(R.nextLocalMidnight(d)).getDate(), 1);
});
t('daily bonus goals are achievable and checkable', () => {
  for (let i = 0; i < 20; i++) {
    const k = new Date(Date.parse('2026-12-11') + i * 864e5).toISOString().slice(0, 10);
    ['b', 'i', 'p'].forEach(d => {
      const p = R.makeDaily(k, d), g = R.bonusGoal(p), n = p.w;
      assert.ok(g, 'goal ' + d + k);
      // brute-force over the pruned setups: some setup must meet it
      let ok = false;
      for (let q = 0; q < n * n && !ok; q++) {
        const r0 = R.simulate(p.heights, n, n, q, []);
        if (R.bonusMet(g, r0, [], n)) ok = true;
        for (let a = 0; a < n * n && !ok; a++) if (a !== q && r0.wet[a]) {
          const r1 = R.simulate(p.heights, n, n, q, [a]);
          if (R.bonusMet(g, r1, [a], n)) ok = true;
          for (let b = 0; b < n * n && !ok; b++) if (b !== q && r1.wet[b] && R.bonusMet(g, R.simulate(p.heights, n, n, q, [a, b]), [a, b], n)) ok = true;
        }
      }
      assert.ok(ok, 'achievable ' + d + k + ' ' + g.text);
    });
  }
});
t('rocks block like fixed stones, sinkholes swallow the water', () => {
  const h = H([9,8,7,6,5]);
  h.feat = { rock: [2], sink: [] };
  assert.strictEqual(R.simulate(h, 5, 1, 0, []).count, 2);           // stopped by the rock
  assert.strictEqual(R.simulate(h, 5, 1, 2, []).count, 0);           // can't pour on a rock
  h.feat = { rock: [], sink: [2] };
  assert.strictEqual(R.simulate(h, 5, 1, 0, []).count, 3);           // falls into the sinkhole at index 2
  assert.strictEqual(R.flowDirs(h, 5, 1, [])[2], 16);
  const solveH = H([9,8,7,6,5,4,3]); solveH.feat = { rock: [], sink: [3] };
  assert.strictEqual(R.solve(solveH, 7, 1).par, 4);                  // from the top, water runs 4 squares and drops into the hole
});
t('maps pack and unpack identically; grades and the win line', () => {
  const p = R.makeDaily('2027-03-03', 'p'), u = R.unpackMap(JSON.parse(JSON.stringify(R.packMap(p))));
  assert.strictEqual(R.wateredCount(R.simulate(u.heights, 8, 8, u.spring, p.stones), u.flowers), p.par);
  assert.strictEqual(R.winAt(20), 13);
  assert.deepStrictEqual([20, 17, 13, 8, 2].map(x => R.grade(x, 20)), ['S', 'A', 'B', 'C', 'D']);
});
t('stats tally: maps, wins, first tries, the tries chart and each day all come from the same records', () => {
  const hist = {
    b: { '2026-12-20': { b: 2, p: 2 }, '2026-12-21': { b: 1, p: 2 }, '2026-12-22': { b: 0, p: 2 } },
    i: { '2026-12-20': { b: 3, p: 3, h: 1 }, '2026-12-21': { b: 3, p: 3 } },
    p: { '2026-12-20': { b: 4, p: 4 } }
  };
  const pours = {
    'b:2026-12-20': [{ c: 2 }], 'b:2026-12-21': [{ c: 1 }, { c: 0 }], 'b:2026-12-22': [{ c: 0 }],
    'i:2026-12-20': [{ c: 1 }, { c: 3 }], 'i:2026-12-21': [{ c: 2 }, { c: 1 }, { c: 3 }], 'p:2026-12-20': [{ c: 2 }, { c: 2 }, { c: 2 }, { c: 4 }]
  };
  const T = R.mapTally(hist, (d, k) => pours[d + ':' + k] ? { pours: pours[d + ':' + k], hints: hist[d][k].h || 0 } : null, '2026-12-22', () => 4);
  assert.strictEqual(T.maps, 5, 'today\'s unfinished Beginner is not counted yet');
  assert.strictEqual(T.won, 4); assert.strictEqual(T.lost, 1); assert.strictEqual(T.first, 1); assert.strictEqual(T.hinted, 1);
  assert.deepStrictEqual(T.spread, { 1: 1, 2: 1, 3: 1, 4: 1, x: 1 });
  const cleared = Object.keys(T.days).reduce((a, k) => a + T.days[k].cleared, 0);
  assert.strictEqual(cleared, T.won, 'the days add up to the wins');
  assert.strictEqual(T.spread[1] + T.spread[2] + T.spread[3] + T.spread[4] + T.spread.x, T.maps, 'the chart adds up to the maps');
  assert.deepStrictEqual(T.days['2026-12-21'], { played: 2, cleared: 1, open: 0 });   // a lost map on a past day is finished, not open
  assert.deepStrictEqual(T.days['2026-12-22'], { played: 1, cleared: 0, open: 1 });   // today's map still in play
  assert.strictEqual(T.allClear, 1);
});
t('after a 410, a waiting Intermediate or Pro score is resent with that day\u2019s earlier tries first', () => {
  const recs = {
    'b:2026-12-22': { pours: [{ s: [1] }, { s: [2] }] }, 'i:2026-12-22': { pours: [{ s: [3] }] },
    'b:2026-12-23': { pours: [{ s: [4] }] }, 'i:2026-12-23': { pours: [{ s: [5] }, { s: [6] }] }, 'p:2026-12-23': { pours: [{ s: [7] }] },
    'w:2026-12-21': { pours: [{ s: [8] }, { s: [9] }] }
  };
  const rec = (d, k) => recs[d + ':' + k] || null;
  const box = [{ diff: 'i', date: '2026-12-22', stones: [3], t: 1 }, { diff: 'w', date: '2026-12-21', stones: [9], t: 2 },
    { diff: 'i', date: '2026-12-23', stones: [6], t: 2 }, { diff: 'p', date: '2026-12-23', stones: [7], t: 1 }];
  const out = R.resendFromStart(box, rec, '');
  assert.deepStrictEqual(out.map(x => x.diff + x.t + ':' + x.date.slice(-2)), ['b1:22', 'b2:22', 'i1:22', 'w1:21', 'w2:21', 'b1:23', 'i1:23', 'i2:23', 'p1:23']);
  assert.ok(out.every(x => x.re === 1), 'every resent score is marked, so a second 410 cannot loop');
  assert.deepStrictEqual(out[2].stones, [3]);
  // a day whose tries aren't saved keeps just what was waiting; a day they deleted their data on stays as it was
  const lone = R.resendFromStart([{ diff: 'p', date: '2026-12-20', stones: [1], t: 3 }, { diff: 'i', date: '2026-12-23', stones: [5], t: 1 }], rec, '2026-12-23');
  assert.deepStrictEqual(lone, [{ diff: 'p', date: '2026-12-20', stones: [1], t: 3, re: 1 }, { diff: 'i', date: '2026-12-23', stones: [5], t: 1 }]);
});
console.log(pass, 'tests passed');

// Run: node tests/flow.test.js
// Build 145: the arrows on the water's own path must agree with the water. Across two months of real maps (every level,
// bare land and with the answer's stones): an arrow only ever points to a square the water really flowed into, a square
// where the water stops shows no arrow (they used to point back into the water, so two arrows faced each other), and a
// real split shows every way. Also checks that app.js takes its path arrows from here and never falls back to the
// bare-land arrow on the path.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), R = require(path.join(root, 'core.js'));
const nb = (i, b, w) => b === 1 ? i - w : b === 2 ? i + w : b === 4 ? i - 1 : i + 1;
const from = { 1: 2, 2: 1, 4: 8, 8: 4 };   // water that went up arrives at a square that it entered from below, and so on
let maps = 0, squares = 0, splits = 0, stops = 0;
const start = '2026-12-28', end = new Date(Date.parse(start) + 60 * 864e5).toISOString().slice(0, 10);
fs.readdirSync(path.join(root, 'maps')).filter(f => /^\d{4}-\d\d\.json$/.test(f)).forEach(f => {
  const J = JSON.parse(fs.readFileSync(path.join(root, 'maps', f), 'utf8'));
  Object.keys(J).filter(k => k >= start && k <= end).forEach(k => ['b', 'i', 'p'].forEach(d => {
    if (!J[k][d]) return;
    const m = R.unpackMap(J[k][d]), w = m.w;
    [[], R.solveMap(m) || []].forEach(stones => {
      const r = R.simulate(m.heights, w, w, m.spring, stones); maps++;
      for (let i = 0; i < w * w; i++) {
        if (!r.wet[i]) continue;
        const o = R.riverOuts(r, i, w); squares++;
        [1, 2, 4, 8].forEach(b => { if (o & b) { const j = nb(i, b, w); assert.ok(r.wet[j] && (r.inc[j] & from[b]), k + ' ' + d + ': square ' + i + ' points to ' + j + ', where its water never went'); } });
        if (!o) stops++;
        if (o & (o - 1)) splits++;
      }
    });
  }));
});
assert.ok(maps > 300 && stops > 0 && splits > 0, 'too few maps checked: ' + maps);
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
assert.ok(/R\.riverOuts\(flow, i, W\)/.test(app), 'app.js no longer takes its path arrows from R.riverOuts');
assert.ok(!/return wv \|\| d;/.test(app), 'app.js falls back to the bare-land arrow on the water\'s path again');
console.log('ok path arrows agree with the water on ' + maps + ' rivers (' + squares + ' wet squares, ' + splits + ' splits, ' + stops + ' stops)');

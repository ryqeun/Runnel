// Checks that two folders of map files hold exactly the same puzzles (run after any rebuild of maps/):
// the same days and levels, and for each the same size, heights, rocks, holes, spring, fires, par and stone count.
// A published answer is ignored (maps no longer carry one), but each map must still be winnable: solveMap finds par.
// Run: node tools/dev/compare-maps.js OLD_DIR NEW_DIR      (exits 1 and lists every difference)
const fs = require('fs'), path = require('path'), R = require('../../core.js');
const [a, b] = process.argv.slice(2);
if (!a || !b) { console.log('usage: node tools/dev/compare-maps.js OLD_DIR NEW_DIR'); process.exit(2); }
const files = [...new Set(fs.readdirSync(a).concat(fs.readdirSync(b)))].filter(f => f.endsWith('.json')).sort();
const bad = []; let n = 0;
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
for (const f of files) {
  if (!fs.existsSync(path.join(a, f)) || !fs.existsSync(path.join(b, f))) { bad.push(f + ': only in one folder'); continue; }
  const ja = JSON.parse(fs.readFileSync(path.join(a, f), 'utf8')), jb = JSON.parse(fs.readFileSync(path.join(b, f), 'utf8'));
  if (!same(Object.keys(ja), Object.keys(jb))) bad.push(f + ': different days');
  for (const k of Object.keys(ja)) {
    const pairs = f === 'weekly.json' ? [['w', ja[k], jb[k]]] : Object.keys(ja[k]).map(d => [d, ja[k][d], jb[k] && jb[k][d]]);
    for (const [d, ma, mb] of pairs) {
      n++;
      if (!mb) { bad.push(f + ' ' + k + ' ' + d + ': missing'); continue; }
      const ua = R.unpackMap(ma), ub = R.unpackMap(mb);
      for (const p of ['w', 'par', 'spring', 'flowers', 'stoneMax']) if (!same(ua[p], ub[p])) bad.push(f + ' ' + k + ' ' + d + ': ' + p);
      if (!same(Array.from(ua.heights), Array.from(ub.heights))) bad.push(f + ' ' + k + ' ' + d + ': heights');
      if (!same(ua.heights.feat || null, ub.heights.feat || null)) bad.push(f + ' ' + k + ' ' + d + ': rocks or holes');
      const sol = R.solveMap(ub);
      if (!sol || R.wateredCount(R.simulate(ub.heights, ub.w, ub.w, ub.spring, sol), ub.flowers) < ub.par) bad.push(f + ' ' + k + ' ' + d + ': no answer reaches par');
    }
  }
}
console.log(n + ' maps compared, ' + bad.length + ' differences');
bad.slice(0, 50).forEach(x => console.log('  ' + x));
process.exit(bad.length ? 1 : 0);

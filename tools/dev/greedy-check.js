// "Block what you see" player: each stone goes on a square the current water runs through,
// picking whichever puts out the most fires right now (trying every tie). Does that win?
const R = require('/home/claude/runnel-repo/core.js');
function greedyWins(p) {
  const n = p.w, fires = s => R.wateredCount(R.simulate(p.heights, n, n, p.spring, s), p.flowers);
  const rocks = (p.heights.feat && p.heights.feat.rock) || [];
  let frontier = [[]];
  for (let k = 0; k < p.stoneMax; k++) {
    let best = -1, next = [];
    for (const st of frontier) {
      const r = R.simulate(p.heights, n, n, p.spring, st);
      for (let c = 0; c < n * n; c++) {
        if (!r.wet[c] || c === p.spring || st.includes(c) || rocks.includes(c) || p.flowers.includes(c)) continue;
        const s2 = st.concat(c), f = fires(s2);
        if (f > best) { best = f; next = [s2]; } else if (f === best) next.push(s2);
      }
    }
    if (best === p.par) return true;
    frontier = next.slice(0, 40);
  }
  return false;
}
module.exports = greedyWins;
if (require.main === module) {
  for (const m of ['b', 'i', 'p']) {
    let g = 0, N = 30;
    for (let d = 1; d <= N; d++) { const k = new Date(Date.parse('2026-12-12') + d * 864e5).toISOString().slice(0, 10); if (greedyWins(R.makeDaily(k, m))) g++; }
    console.log(m, 'greedy "block what you see" wins on', g + '/' + N, 'days');
  }
}

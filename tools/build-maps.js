// Builds maps/YYYY-MM.json: every daily map for every level, so the leaderboard server can check
// scores without the heavy generator (Cloudflare's free tier allows ~10 ms of CPU per request).
// Run: node tools/build-maps.js 2026-12 2028-12
const fs = require('fs'), path = require('path'), R = require('../core.js');
const [from = '2026-12', to = '2028-12'] = process.argv.slice(2);
let [y, m] = from.split('-').map(Number);
const [ty, tm] = to.split('-').map(Number);
while (y < ty || (y === ty && m <= tm)) {
  const out = {}, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let d = 1; d <= days; d++) {
    const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    out[key] = {};
    for (const diff of ['b', 'i', 'p']) out[key][diff] = R.packMap(R.makeDaily(key, diff));
  }
  const file = path.join(__dirname, '..', 'maps', `${y}-${String(m).padStart(2, '0')}.json`);
  fs.writeFileSync(file, JSON.stringify(out));
  console.log('wrote', file);
  m++; if (m > 12) { m = 1; y++; }
}

// Builds maps/YYYY-MM.json: every daily map for every level, so the leaderboard server can check
// scores without the heavy generator (Cloudflare's free tier allows ~10 ms of CPU per request).
// Run: node tools/build-maps.js 2026-12 2028-12          (all levels)
//      node tools/build-maps.js 2026-12 2028-12 p        (only Pro; the other levels are kept from the file)
const fs = require('fs'), path = require('path'), R = require('../core.js');
const [from = '2026-12', to = '2028-12', levels = 'bip'] = process.argv.slice(2);
let [y, m] = from.split('-').map(Number);
const [ty, tm] = to.split('-').map(Number);
while (y < ty || (y === ty && m <= tm)) {
  const file = path.join(__dirname, '..', 'maps', `${y}-${String(m).padStart(2, '0')}.json`);
  const old = levels !== 'bip' && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const out = {}, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let d = 1; d <= days; d++) {
    const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    out[key] = {};
    for (const diff of ['b', 'i', 'p']) {
      if (!levels.includes(diff) && old[key] && old[key][diff]) out[key][diff] = old[key][diff];
      else out[key][diff] = R.packMap(R.makeDaily(key, diff));
    }
  }
  fs.writeFileSync(file, JSON.stringify(out));
  console.log('wrote', file);
  m++; if (m > 12) { m = 1; y++; }
}

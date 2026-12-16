// Builds maps/weekly.json: the weekly challenge map for every Monday from FROM to TO (keeps weeks already built).
// Run: node tools/build-weekly.js 2026-12-14 2028-12-31
const fs = require('fs'), path = require('path'), R = require('../core.js');
const [from = '2026-12-14', to = '2028-12-31'] = process.argv.slice(2);
const file = path.join(__dirname, '..', 'maps', 'weekly.json');
const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
let k = R.weekKey(from), n = 0;
while (k <= to) {
  if (!out[k]) { out[k] = R.packMap(R.makeWeekly(k)); n++; }
  const d = new Date(Date.parse(k + 'T12:00:00Z')); d.setUTCDate(d.getUTCDate() + 7); k = d.toISOString().slice(0, 10);
}
const sorted = {}; Object.keys(out).sort().forEach(x => { sorted[x] = out[x]; });
fs.writeFileSync(file, JSON.stringify(sorted));
console.log('weekly.json: ' + Object.keys(sorted).length + ' weeks (' + n + ' new), last ' + Object.keys(sorted).pop());

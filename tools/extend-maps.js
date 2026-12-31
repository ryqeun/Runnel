// Keeps about two years of daily maps (and weekly challenge maps) ready, by itself (run monthly by .github/workflows/maps.yml).
// If the last month in maps/ is less than AHEAD months away, it builds the next month, and moves the
// "built up to" dates in core.js (GEN_TO, AG_TO, DEEP_TO) to that month's last day, so phones that
// make a map themselves make exactly the same one the server checks against.
// Run by hand: node tools/extend-maps.js        (prints what it did, or that nothing was needed)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const AHEAD = 24, root = path.join(__dirname, '..'), dir = path.join(root, 'maps');
const months = fs.readdirSync(dir).filter(f => /^\d{4}-\d\d\.json$/.test(f)).sort();
const [ly, lm] = months[months.length - 1].slice(0, 7).split('-').map(Number);
const now = new Date(), have = (ly - now.getUTCFullYear()) * 12 + (lm - (now.getUTCMonth() + 1));
if (have >= AHEAD) { console.log('maps run to ' + months[months.length - 1].slice(0, 7) + ' (' + have + ' months ahead): nothing to do'); process.exit(0); }
const ny = lm === 12 ? ly + 1 : ly, nm = lm === 12 ? 1 : lm + 1, next = `${ny}-${String(nm).padStart(2, '0')}`;
const last = `${next}-${String(new Date(Date.UTC(ny, nm, 0)).getUTCDate()).padStart(2, '0')}`;
const corePath = path.join(root, 'core.js'); let core = fs.readFileSync(corePath, 'utf8');
for (const name of ['GEN_TO', 'AG_TO', 'DEEP_TO']) {
  const re = new RegExp(`(${name} = ')\\d{4}-\\d\\d-\\d\\d(')`);
  if (!re.test(core)) throw new Error(name + ' not found in core.js');
  core = core.replace(re, `$1${last}$2`);
}
fs.writeFileSync(corePath, core);
execFileSync(process.execPath, [path.join(__dirname, 'build-maps.js'), next, next], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(__dirname, 'build-weekly.js'), next + '-01', last], { stdio: 'inherit' });   // the weekly challenge maps keep up too
// check: every day of the new month has all three levels, each one a real map
const R = require(corePath), out = JSON.parse(fs.readFileSync(path.join(dir, next + '.json'), 'utf8'));
const days = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
if (Object.keys(out).length !== days) throw new Error('missing days in ' + next);
for (const k of Object.keys(out)) for (const d of ['b', 'i', 'p']) { const m = R.unpackMap(out[k][d]); if (!m || !m.flowers.length || !m.par) throw new Error('bad map ' + k + ' ' + d); }
console.log('added ' + next + ', maps now run to ' + last);

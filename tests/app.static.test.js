// Run: node tests/app.static.test.js
// Cheap checks on the shipped scripts without a browser:
// 1. no statement hides inside a trailing comment (a "// note code();" line silently drops the code, as happened twice);
// 2. every file names the same release number, so the offline cache never mixes builds.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

let bad = [];
['app.js', 'core.js', 'boot.js', 'sw.js'].forEach(f => {
  if (!fs.existsSync(path.join(root, f))) return;
  read(f).split('\n').forEach((l, i) => {
    const m = l.match(/;\s+\/\/ (.*)$/);
    if (!m) return;
    const c = m[1];
    if (/[A-Za-z_$][\w$]*(\.[\w$]+)+\([^)]*\)\s*;/.test(c) || /\b(var|if|return)\b[^,.]*[=(].*;\s*$/.test(c)) bad.push(f + ':' + (i + 1) + '  ' + c.slice(0, 100));
  });
});
assert.deepStrictEqual(bad, [], 'code inside a comment:\n' + bad.join('\n'));
console.log('ok no code hidden in comments');

const nums = {
  'app.js': (read('app.js').match(/var BUILD = (\d+);/) || [])[1],
  'core.js': (read('core.js').match(/BUILD: (\d+)/) || [])[1],
  'index.html': (read('index.html').match(/name="runnel-build" content="(\d+)"/) || [])[1],
  'sw.js': (read('sw.js').match(/runnel-v(\d+)/) || [])[1],
};
Object.keys(nums).forEach(f => assert.ok(nums[f], 'no build number found in ' + f));
assert.strictEqual(new Set(Object.values(nums)).size, 1, 'build numbers differ: ' + JSON.stringify(nums));
console.log('ok build ' + nums['app.js'] + ' everywhere');

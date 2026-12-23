// Run: node tests/contrast.test.js
// Design check: every text colour in the light and dark themes must stay readable (WCAG AA, 4.5:1)
// against the surfaces it sits on. Reads the real tokens from style.css so a palette tweak can't slip through.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');

function tokens(block) {
  const out = {};
  block.replace(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g, (m, k, v) => { out[k] = v; return m; });
  return out;
}
const all = re => [...css.matchAll(re)].reduce((o, m) => Object.assign(o, tokens(m[1])), {});
const light = all(/^:root\s*\{([^}]*)\}/gm);
const dark = Object.assign({}, light, all(/^:root\[data-theme="dark"\]\s*\{([^}]*)\}/gm));

function lum(hex) {
  const f = c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const [r, g, b] = [1, 3, 5].map(i => f(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [text token, surface token]
const PAIRS = [['ink', 'bg'], ['ink', 'card'], ['muted', 'bg'], ['muted', 'card'], ['title', 'bg'], ['title', 'card'], ['link', 'bg'], ['link', 'card'], ['on-accent', 'accent'], ['on-ui', 'ui'], ['ui', 'bg'], ['ui', 'card']];
let pass = 0;
[['light', light], ['dark', dark]].forEach(([name, t]) => {
  PAIRS.forEach(([fg, bg]) => {
    const r = ratio(t[fg], t[bg]);
    assert(r >= 4.5, `${name}: --${fg} on --${bg} is ${r.toFixed(2)}:1, needs 4.5:1`);
    pass++;
  });
});
// Fixed colours set outside the tokens (Build 135): [what, text, surface]
const FIXED = [
  ['light locked collection card text', '#6B4C42', '#F1E3D3'],
  ['dark locked collection card text', '#CDB4AE', '#2F0A0E'],
  ['dark Hint and Undo count', '#FFF4E6', '#551820'],
];
FIXED.forEach(([what, fg, bg]) => {
  const r = ratio(fg, bg);
  assert(r >= 4.5, `${what}: ${fg} on ${bg} is ${r.toFixed(2)}:1, needs 4.5:1`);
  pass++;
});
console.log(`ok ${pass} contrast pairs`);

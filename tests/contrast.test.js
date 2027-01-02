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
  ['dark replay mark on its deep disc (build 139)', '#5BC98A', '#6A1822'],
  ['dark segmented control labels on the maroon trough (build 139)', '#D9C2B4', '#812B33'],
  ['light locked collection card text', '#6B4C42', '#F1E3D3'],
  ['dark locked collection card text', '#CDB4AE', '#731D27'],
  ['dark Hint and Undo count', '#FFF4E6', '#883138'],
  // Build 136, measured light/dark pass
  ['dark muted text on the page', '#E6CFC8', '#731D27'],
  ['dark muted text on a sheet', '#E6CFC8', '#812B33'],
  ['dark cream text on a card', '#FFF4E6', '#762029'],
  ['dark cream text on the board', '#FFF4E6', '#883138'],
  ['dark maroon on the cream menu icon tile', '#731D27', '#F3E3D0'],
  ['light cream on the menu icon tile', '#FFF4E6', '#6B1526'],
  ['light height number on its chip', '#3A1A12', '#FFFAF3'],
  ['dark height number on its chip', '#FFF4E6', '#812B33'],
  ['dark Hint and Undo count (new chip)', '#FFF4E6', '#832C34'],
  ['light gold tip and Pro words on the card', '#8A5A00', '#FFFAF3'],
  ['light gold tip icon on its tint', '#8A5A00', '#FBEBD0'],
  ['dark gold words on a sheet', '#F5B84A', '#812B33'],
  ['dark locked level title', '#E6CFC8', '#6F1A25'],
  // Build 138, round 10
  ['light muted segment word on its trough', '#7A5A4E', '#E8DDD0'],
  ['light ink segment word on its trough', '#3A1A12', '#E8DDD0'],
  ['dark muted segment word on its trough', '#E6CFC8', '#6F1A24'],
  ['cleared badge check on its green disc', '#FFF4E6', '#1F7A45'],
  ['not-cleared badge cross on its rust disc', '#FFF4E6', '#A9452B'],
];
// Disabled Undo and icons: 3:1 (WCAG non-text and inactive-control floor)
const SOFT = [
  ['light disabled Undo', '#86705F', '#F1E4D6'],
  ['dark disabled Undo', '#CDAFAA', '#78222B'],
  ['light Hint bulb', '#9A6200', '#FFFFFF'],
  ['dark Hint bulb', '#F5B84A', '#812B33'],
  ['light switch ring on the card', '#3A1A12', '#F1EAE2'],
  ['dark switch ring on the card', '#FFF4E6', '#6F1A25'],
  ['dark board ring on the page', '#FFF4E6', '#731D27'],
  // Build 137, round 9
  ['dark Stats today ring on the card', '#FFF4E6', '#6F1A25'],
  ['light Stats today ring on the card', '#731D27', '#F1EAE2'],
  ['dark Past days chip text on its chip', '#FFF4E6', '#812B33'],
  ['light help tile cream glyph (New maps) on the tile', '#FFF4E6', '#520D1C'],
  // Build 138, round 10: one level glyph #28120A on every level tile, both themes
  ['level glyph on the Beginner tile', '#28120A', '#85A24F'],
  ['level glyph on the Intermediate tile', '#28120A', '#3E7FC0'],
  ['level glyph on the Pro tile', '#28120A', '#B98A3A'],
  ['dark switch knob on the on track', '#731D27', '#FFF4E6'],
  ['the small note, both modes (build 150)', '#FFF4E6', '#731D27'],
  ['dark knob ring on the off track', '#FFF4E6', '#8A333A'],
  ['light knob ring on the off track', '#3A1A12', '#CDBFB3'],
  ['light segmented ring on the card', '#3A1A12', '#F1EAE2'],
  ['dark segmented ring on the card', '#FFF4E6', '#6F1A25'],
  ['dark See it on the map ring on the sheet', '#FFF4E6', '#812B33'],
  ['cleared badge on the dark card', '#8FD6A8', '#762029'],
  ['maroon check on the dark cleared badge', '#731D27', '#8FD6A8'],
  ['maroon cross on the dark not-cleared badge', '#731D27', '#F2A58C'],
  ['not-cleared badge on the dark card', '#F2A58C', '#762029'],
  ['cleared badge on the light card', '#1F7A45', '#FFFAF3'],
];
SOFT.forEach(([what, fg, bg]) => {
  const r = ratio(fg, bg);
  assert(r >= 3, `${what}: ${fg} on ${bg} is ${r.toFixed(2)}:1, needs 3:1`);
  pass++;
});
FIXED.forEach(([what, fg, bg]) => {
  const r = ratio(fg, bg);
  assert(r >= 4.5, `${what}: ${fg} on ${bg} is ${r.toFixed(2)}:1, needs 4.5:1`);
  pass++;
});
// The dark board sits the same step off the page as light's (1.30:1)
const step = ratio('#883138', '#731D27');
assert(Math.abs(step - ratio('#E9D7BD', '#FFF4E6')) < 0.03, `dark board step ${step.toFixed(2)} should match light's 1.30`);
pass++;
console.log(`ok ${pass} contrast pairs`);

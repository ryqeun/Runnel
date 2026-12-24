// Run: node tests/tapgate.test.js
// The rule for taps after a sheet (Build 138): once a sheet has started closing, a tap on a control under it works on
// the first try, exactly once. app.js keeps that decision in tapGate(), which holds no DOM; this runs it in node.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const m = src.match(/\/\* tapgate:begin \*\/([\s\S]*?)\/\* tapgate:end \*\//);
assert.ok(m, 'tapGate() not found between its markers in app.js');
const tapGate = new Function(m[1] + '; return tapGate;')();

// A small model of the page: each tap ends in exactly one press of the button under the finger, or none.
function tap(g, o) {
  let presses = 0;
  const t = o.t || 1000;
  const tok = g.down(t, 10, 10, !!o.shutting);
  const click = (at, gone, onControl) => {
    const how = g.click(at, gone, onControl);
    if (how === 'pass' && onControl) presses++;            // the browser's own click on the button
    if (how === 'route' && o.under) presses++;             // passed on to the button under the finger
    return how;
  };
  if (o.clickBefore) click(t + 50, o.gone, o.onControl);  // the click usually comes right after the press ends
  if (g.late(tok) && o.under) { presses++; g.pressed(t + 120); }   // no click yet: the gate presses it after 120 ms
  if (o.clickAfter) click(t + 300, o.gone, o.onControl);  // a slow browser's click from the same tap
  return presses;
}

let g = tapGate();
assert.strictEqual(tap(g, { onControl: true, clickBefore: true }), 1, 'an ordinary tap presses once');
assert.strictEqual(tap(g, { shutting: true, under: true, onControl: true, clickBefore: true }), 1, 'closing sheet, the browser clicks the button itself: once');
assert.strictEqual(tap(g, { shutting: true, under: true, gone: true, clickBefore: true }), 1, 'closing sheet, the click lands in the sheet that has gone: passed on once');
assert.strictEqual(tap(g, { shutting: true, under: true }), 1, 'closing sheet, no click at all: pressed once by the gate');
assert.strictEqual(tap(g, { shutting: true, under: true, gone: true, clickAfter: true }), 1, 'no click in time, then a late copy: still once');
assert.strictEqual(tap(g, { shutting: true, under: true, onControl: true, clickAfter: true }), 1, 'late copy on the button itself: still once');
assert.strictEqual(tap(g, { shutting: true, under: false, gone: true, clickBefore: true }), 0, 'nothing under the finger: no press');
assert.strictEqual(tap(g, { onControl: true, clickBefore: true, t: 5000 }), 1, 'the next ordinary tap is never swallowed');
// A late copy is dropped only for a moment, and a new press always starts clean.
g = tapGate();
let tok = g.down(0, 0, 0, true);
assert.strictEqual(g.late(tok), true);
g.pressed(120);
assert.strictEqual(g.click(2000, false, true), 'pass', 'a click long after the gate pressed is a new one');
tok = g.down(3000, 0, 0, true);
assert.strictEqual(g.late(tok), true); g.pressed(3120);
g.down(3200, 0, 0, false);
assert.strictEqual(g.click(3250, false, true), 'pass', 'a new press clears the copy guard');
// A tap that began with no sheet closing is never routed.
g = tapGate();
g.down(0, 0, 0, false);
assert.strictEqual(g.click(50, true, false), 'pass');
assert.strictEqual(g.late(g.at()), false);
console.log('ok tap gate: once a sheet starts closing, a tap under it works first time, exactly once');

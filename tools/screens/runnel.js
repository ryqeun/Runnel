/* Runs inside the page of Runnel, before anything of the game: the clock starts at the same minute, the dice fall the same way, the introduction is done.
   Then window.SC opens a screen (SC.go) and says what is on it (SC.look). Used by runnel.py. */
(() => {
  const START = Date.parse('2027-02-08T10:00:00'), D = Date, t0 = D.now(); let stop = 0, ahead = 0;
  const now = () => stop || START + D.now() - t0 + ahead;
  window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [now()])); } static now() { return now(); } };
  let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
  const up = e => !!e && !!e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && (!e.checkVisibility || e.checkVisibility());   // checkVisibility: not in a folded part
  async function press(sel) { for (let i = 0; i < 40; i++) { const e = $(sel); if (up(e)) { e.click(); await wait(700); return; } await wait(100); } throw Error('nothing to press: ' + sel); }
  const menu = s => ['#spPlay', '#btnMenu', ...(s ? ['#menu' + s] : [])], past = d => ['#spPlay', '#btnDiff', '[data-mode="past"]', `[data-pd="${d}"]`];
  // Clears the map on the screen as a player would: the winning stones, from the game's own solver, then Pour.
  const solve = (file, day, d) => async () => {
    const j = await (await fetch('maps/' + file + '.json')).json(), m = d ? j[day][d] : j[day], stones = window.Runnel.solveMap(window.Runnel.unpackMap(m)); await wait(700);
    for (const i of stones) { document.querySelectorAll('#board .cell')[i].click(); await wait(250); }
    await press('#pourGo'); for (let i = 0; i < 250 && !up($('#nextBox')); i++) await wait(100); await wait(1800);
  };
  const rushWin = async () => {
    const c = [...document.querySelectorAll('#board .cell')], w = Math.sqrt(c.length), at = k => c.flatMap((e, i) => e.classList.contains(k) ? [i] : []), h = c.map(e => +(e.textContent.match(/\d/) || [0])[0]);
    const m = { heights: h, w, spring: at('spring')[0], flowers: at('flower'), stoneMax: 1, par: at('flower').length }; const s = window.Runnel.solveMap(m) || [];
    for (const i of s) { c[i].click(); await wait(250); } await press('#pourGo'); await wait(7000);
  };
  const dice = async () => { seed = 7; }, freeze = async () => { seed = 7; stop = START + 60000; }, later = s => async () => { ahead = stop + s * 1000 - START - D.now() + t0; stop = 0; await wait(4500); }, sit = s => () => wait(s * 1000);
  const DAY = '2027-02-08', win = d => solve('2027-02', DAY, d), pick = d => ['#btnDiff', `[data-diff="${d}"]`, sit(1)], rush = ['#spPlay', '#btnDiff', '[data-mode="rush"]'], run = [...rush, freeze, '#rushGo', sit(4.5)];
  const three = ['#spPlay', ...pick('b'), win('b'), '#nextMap', sit(1.5), win('i'), '#nextMap', sit(1.5), win('p')];
  const SCREENS = {            // a screen: what a finger presses to get there
    start: [], today: ['#spPlay'], beginner: past('b'), intermediate: past('i'), pro: past('p'), picker: ['#spPlay', '#btnDiff'], 'past-days': ['#spPlay', '#btnDiff', '[data-mode="past"]'],
    menu: menu(), profile: menu('Profile'), stats: menu('Stats'), leaderboard: menu('Board'), badges: menu('Badges'), collection: menu('Collection'), 'collection-below': [...menu('Collection'), async () => { const e = [...document.querySelectorAll('.skin small')].find(k => /badge/.test(k.textContent)); if (e) e.scrollIntoView({ block: 'center' }); await wait(500); }], settings: menu('Settings'),
    help: menu('Help'), about: menu('About'), 'share-game': menu('ShareGame'),
    welcome: ['#spPlay', '#btnMenu', '#menuHelp', '#helpLearn'], tutorial: ['#spPlay', '#btnMenu', '#menuHelp', '#helpLearn', '#lwTry'],
    'tutorial-2': ['#spPlay', '#btnMenu', '#menuHelp', '#helpLearn', '#lwTry', '#learnPour'],
    won: ['#spPlay', ...pick('b'), win('b')], results: [...three, '#chipResult', sit(2)], 'results-more': [...three, '#chipResult', sit(2), '#dlgDone details.more > summary'],
    weekly: ['#spPlay', '#btnDiff', '[data-mode="weekly"]', sit(9)], 'weekly-won': ['#spPlay', '#btnDiff', '[data-mode="weekly"]', sit(9), solve('weekly', DAY)], practice: ['#spPlay', '#btnDiff', dice, '[data-mode="practice"]', sit(1.5)],
    'rush-start': rush, rush: run, 'rush-end': [...run, later(95)], 'rush-points': [...run, rushWin, later(95)] };
  const PRESS = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=switch], [role=tab]';
  const said = e => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') || '').split(' ').map(i => i && document.getElementById(i)?.innerText || '').join(' ').trim() || e.innerText || e.value || e.title || '').trim().replace(/\s+/g, ' ').slice(0, 90);

  const rect = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
  function look() {
    const W = innerWidth, H = innerHeight, all = [...document.querySelectorAll('dialog[open]')], splash = $('#splash'), root = all.pop() || (up(splash) ? splash : document.body), out = [];
    const box = r => [r.left, r.top, r.right, r.bottom].map(Math.round), solid = e => { const s = getComputedStyle(e), a = s.backgroundColor.match(/[\d.]+/g) || []; return +s.opacity > .5 && (e.matches('img, svg, canvas, video') || s.backgroundImage !== 'none' || (a.length > 2 && (a.length < 4 || +a[3] > .5))); };
    // what lies on top of a point of e, if it is not a part of it and can't be seen through
    const over = (e, x, y) => { if (x < 1 || y < 1 || x > W - 1 || y > H - 1) return null; for (const t of document.elementsFromPoint(x, y)) { if (t === e || e.contains(t) || t.contains(e)) return ''; if (solid(t) || t.closest('button')) return said(t.closest('button') || t) || t.id || t.className || t.tagName; } return null; };
    const covered = (e, r) => { if (getComputedStyle(e).pointerEvents === 'none') return ''; /* a passing message: a finger goes through it, so what is asked for here is what lies under it */ const pts = [.1, .5, .9].flatMap(a => [.3, .7].map(b => over(e, r.left + r.width * a, r.top + r.height * b))).filter(v => v !== null), hit = pts.filter(Boolean); return pts.length > 1 && hit.length * 2 >= pts.length ? String(hit[0]).slice(0, 40) : ''; };
    // part of something one can swipe sideways, or on a page of it that lies wholly outside for now
    const slides = (e, r) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX, q = p.getBoundingClientRect(); if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true; if (o !== 'visible' && (r.right <= q.left + 1 || r.left >= q.right - 1)) return true; } return false; };
    for (const e of root.querySelectorAll('*')) {
      if (e.closest('[aria-hidden="true"], svg') || !up(e)) continue;
      const own = [...e.childNodes].filter(n => n.nodeType === 3 && n.data.trim()), key = e.matches(PRESS), s = getComputedStyle(e); if ((!own.length && !key) || +s.opacity < .05) continue;
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      if (key) { const cell = e.closest('#board, .mini, #learnBoard, #welcomeBoard'), c = covered(e, r); out.push({ kind: 'press', text: cell ? 'square ' + said(e) : said(e), box: box(r), covered: cell ? '' : c, off: (r.left < -2 || r.right > W + 2) && !slides(e, r) }); }
      if (!own.length) continue;
      const g = document.createRange(), t = { kind: 'text', text: '', box: null, split: false, cut: false, covered: '' }; let l = 1e9, u = 1e9, R = -1e9, B = -1e9, hid = 0, lines = 0;
      for (const n of own) {
        t.text += ' ' + n.data.trim();
        for (const m of n.data.matchAll(/[\p{L}\d:]{2,}/gu)) { g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); const q = [...g.getClientRects()].filter(k => k.width > 0); if (q.length > 1 && q.some(k => Math.abs(k.top - q[0].top) > q[0].height * .6)) { t.split = true; t.word = m[0]; } }
        g.selectNodeContents(n); for (const q of g.getClientRects()) if (q.width > 1) { l = Math.min(l, q.left); u = Math.min(u, q.top); R = Math.max(R, q.right); B = Math.max(B, q.bottom); lines++; const c = covered(e, q); if (c) { hid++; t.covered = c; } }
      }
      if (!lines) continue; if (hid * 3 < lines) t.covered = '';
      const clips = v => v === 'hidden' || v === 'clip';
      t.cut = (clips(s.overflowX) && e.scrollWidth > e.clientWidth + 2) || (clips(s.overflowY) && e.scrollHeight > e.clientHeight + 4 && e.clientHeight > 4);
      // on a key: the words end inside it, and on the screen
      const on = e.closest('button, .cta'), k = on && !slides(e, rect(l, u, R, B)) && on.getBoundingClientRect(); if (k && R > l && (R > Math.min(k.right, W) + 1 || l < Math.max(k.left, 0) - 1) && !e.closest('#board, .mini')) t.cut = true;
      t.text = t.text.trim().replace(/\s+/g, ' ').slice(0, 160); t.box = box({ left: l, top: u, right: R, bottom: B }); out.push(t);
    }
    return out;
  }
  async function go(name) {
    for (let i = 0; i < 80 && $('#boot') && !$('#boot').classList.contains('out'); i++) await wait(100);
    await wait(900); for (const s of SCREENS[name]) await (typeof s === 'function' ? s() : press(s));
    await document.fonts.ready; await wait(900);
    stop = stop || START + 60000; await wait(1100);       // the clocks on the page show the same second
    if (document.activeElement) document.activeElement.blur();
  }
  window.SC = { go, look, names: Object.keys(SCREENS) };
})();

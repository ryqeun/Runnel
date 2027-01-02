(function () {
  'use strict';
  var R = window.Runnel;
  // Release number, kept the same in core.js, index.html and sw.js. On a slow connection the offline cache can hand
  // back an older file next to a newer one; if the parts don't match, load the page once more to get one version.
  var BUILD = 150;
  var usingKeys = false;   // true after Tab or an arrow key: keyboard players get focus moved for them (set below)
  function bootDone() {                                  // the launch animation hands over once the game is ready (and has played at least once)
    var b = document.getElementById('boot'); if (!b || b.classList.contains('out')) return;
    setTimeout(function () { requestAnimationFrame(function () { requestAnimationFrame(function () { b.classList.add('out'); setTimeout(function () { document.documentElement.classList.remove('booting'); }, 200); setTimeout(function () { b.remove(); if (typeof startMapClock === 'function' && !mapOpenedAt) startMapClock(); }, 520); }); }); }, Math.max(0, (document.documentElement.classList.contains('veryfirst') ? 3000 : document.documentElement.classList.contains('firstrun') ? 2500 : 1300) - (performance.now ? performance.now() : 0)));   // two frames: the start screen is laid out first; the launch screen fades away, then the start screen rises in (never both at once)
  }
  window.addEventListener('load', function () { setTimeout(bootDone, 50); });
  setTimeout(bootDone, 4000);
  (function () {
    var meta = document.querySelector('meta[name="runnel-build"]'), mixed = (R && R.BUILD !== BUILD) || (meta && +meta.content !== BUILD);
    try { if (mixed && navigator.onLine && sessionStorage.getItem('runnel:reloaded') !== String(BUILD)) { sessionStorage.setItem('runnel:reloaded', String(BUILD)); location.reload(); } } catch (e) {}
  })();
  var $ = function (id) { return document.getElementById(id); };
  /* Build 124: a few small sheets and buttons are added here (the wiring further down finds them like any other) */
  (function () {
    var box = document.createElement('div'), GO = '<svg class="mrow-go" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    box.innerHTML =
      '<dialog id="dlgHint" class="asksheet"><button class="close" data-close aria-label="Close"></button><h2>Use a hint?</h2>' +
      '<p class="askline">It halves the drops this map earns.</p><p class="small">It lights up a square where one of your stones belongs. One per map.</p>' +
      '<div class="tools two"><button class="cta alt" type="button" data-close>Cancel</button><button class="cta" type="button" id="hintYes">Use hint</button></div></dialog>' +
      '<dialog id="dlgRushGo" class="asksheet"><button class="close" data-close aria-label="Close"></button><h2>Rush</h2>' +
      '<ul class="rushrules"><li><b>90 seconds.</b> Clear as many maps as you can.</li><li><b>One pour per map.</b> Then a new map comes. A pour with no stone loses 3 seconds.</li>' +
      '<li><b>10 points a fire.</b> Put out every fire for double points and 2 extra seconds. You can earn 30 extra seconds at most.</li><li><b>Be quick</b> for bonus points. Clear maps in a row for a combo.</li><li><b>Stuck?</b> Skip the map. You lose 5 seconds and your combo.</li></ul>' +
      '<p class="small" id="rushGoBest"></p><button class="cta big" type="button" id="rushGo">Start</button><button class="cta alt" type="button" data-close>Not now</button></dialog>' +
      '<dialog id="dlgRushEnd" class="asksheet"><button class="close" data-close aria-label="Close"></button><h2>End this Rush run?</h2>' +
      '<p class="askline" id="rushEndLine">The clock is paused.</p><p class="small">Your points so far are saved as this run\u2019s score.</p>' +
      '<div class="tools two"><button class="cta alt" type="button" data-close id="rushKeep">Keep playing</button><button class="cta" type="button" id="rushEndYes">End run</button></div></dialog>';
    while (box.firstChild) document.body.appendChild(box.firstChild);
    var dock = document.getElementById('pourDock');   // Hint sits beside Pour, so it is on screen on every level
    if (dock) dock.insertAdjacentHTML('beforeend', '<button class="chip hintbtn pourhint" type="button" id="chipHint" hidden></button>');
    var prof = document.getElementById('menuProfile');   // the other modes are one tap from the menu too, not only from the level button
    if (prof) prof.insertAdjacentHTML('afterend', '<button class="mrow" id="menuModes"><span class="mrow-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 10h16M9 3v4M15 3v4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="mrow-t">Play<small>Today\u2019s maps, the Weekly map, Rush, Practice and Past days</small></span>' + GO + '</button>');   // named like the sheet it opens
    document.querySelectorAll('#dlgDiff .diffopt').forEach(function (o) { o.insertAdjacentHTML('beforeend', GO.replace('class="mrow-go"', 'class="mrow-go dgo"')); });   // Play rows lead on like the Menu rows: the same chevron
    document.querySelectorAll('#dlgDiff .diffopt[data-diff]').forEach(function (o) { o.insertAdjacentHTML('beforeend', '<svg class="dlock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 11V8.5a4.5 4.5 0 0 1 9 0V11"/><rect x="5" y="11" width="14" height="10" rx="2.5"/></svg>'); });   // a locked level shows a lock in place of the chevron
    var prIc = document.querySelector('#dlgDiff .diffopt[data-mode="practice"] .mico svg');   // Build 136: Practice is \u221E everywhere (the Play sheet, the header and its tries pill)
    if (prIc) prIc.innerHTML = '<path d="M12 12c-2-2.7-3.6-4-5.5-4a4 4 0 0 0 0 8c1.9 0 3.5-1.3 5.5-4s3.6-4 5.5-4a4 4 0 0 1 0 8c-1.9 0-3.5-1.3-5.5-4z"/>';
    var pic = document.getElementById('btnPicture'), sh = document.getElementById('btnShare');   // one Share button: the picture is a choice inside the share sheet
    if (pic) pic.hidden = true;
    if (sh) sh.insertAdjacentHTML('afterend', '<button class="cta alt big" type="button" id="doneModes">More ways to play</button>');
    var sb = document.querySelector('#dlgSend .sendbtns');
    if (sb) sb.insertAdjacentHTML('afterend', '<button class="cta alt sendpic" type="button" id="sendPic" hidden><svg class="bic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m4.5 17.5 5-4.5 3.5 3 2.5-2 4 3.5"/></svg><span>Share a picture instead</span></button>');
  })();
  // Share links always point at the game's own address, so a test copy (raw.githack.com, a preview) never hands out its own link.
  var SHARE_URL = 'runnel.ryqeun.workers.dev', SHARE_LINK = 'https://runnel.ryqeun.workers.dev/';
  var DAILY_POURS = 3, STEP_MS = 120, curDirs = null, holdPar = false;

  /* ---------- storage (this device only; failures are harmless) ---------- */
  var store = {
    get: function (k, d) {
      try {
        var v = localStorage.getItem('runnel:v1:' + k); if (!v) return d;
        var x = JSON.parse(v), kind = function (y) { return y === null ? 'null' : Array.isArray(y) ? 'array' : typeof y; };
        if (/^hist(:|$)/.test(k) && kind(x) === 'object') Object.keys(x).forEach(function (j) { if (kind(x[j]) !== 'object') delete x[j]; });   // one damaged day never breaks the rest
        return d === undefined || d === null || kind(x) === kind(d) ? x : d;   // a damaged value of the wrong kind falls back to the default
      } catch (e) { return d; }
    },
    set: function (k, v) {
      try { localStorage.setItem('runnel:v1:' + k, JSON.stringify(v)); }
      catch (e) { if (!store.warned) { store.warned = true; setTimeout(function () { if (typeof toast === 'function') toast('Progress isn\u2019t saving on this device. Leave private browsing or free up some storage to keep it.'); }, 500); } }
    }
  };

  /* ---------- state ---------- */
  var perfectSol = null;
  var key, P, W, day, armed = false, view = null, anim = null, perfect = false, cells = [], flipRiver = null;   // flipRiver: the river about to flow in when you switch between the answer and your try
  var practice = null;          // { n: practice number, size: 5 or 7 } while practising
  var sel = -1, preview = null, fullArrows = true; // two-tap pour: selected square and its preview river; fullArrows: every square shows its arrow
  /* Three difficulties, each with its own daily map, streak and records. */
  var DIFF = {
    b: { name: 'Beginner', lvl: 'Beginner', pours: 4, preview: 'none', arrows: true, hints: 1, mult: 1, extra: '' },
    i: { name: 'Intermediate', lvl: 'Intermediate', pours: 4, preview: 'none', arrows: false, hints: 1, mult: 2, extra: ', rocks' },
    p: { name: 'Pro', lvl: 'Pro', pours: 3, preview: 'none', arrows: false, hints: 1, mult: 3, extra: ', rocks and holes' },
    w: { name: 'Weekly', lvl: 'Weekly', pours: 3, preview: 'none', arrows: false, hints: 0, mult: 4, extra: ', rocks and holes' }   // one big map all week (not part of the daily trail)
  };
  /* What a level holds today, read from today's map (Pro got 3 stones and 4 fires from R.PRO_FROM). */
  /* A level at a glance: little chips instead of a sentence */
  var CHIP = {
    stone: '<svg viewBox="0 0 20 20" aria-hidden="true"><ellipse cx="10" cy="15.5" rx="7" ry="2" fill="rgba(42,22,14,.25)"/><path d="M3.5 9.5C4.5 5 9 3 13 4s4.5 5 3.5 8-5 4.5-8.5 3.5S2.8 12 3.5 9.5z" fill="#958880" stroke="#4A3A33" stroke-width="1.6"/><ellipse cx="8" cy="7" rx="2.6" ry="1.3" fill="#fff" opacity=".4"/></svg>',
    rock: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 16l1.3-7 3.8-4.4 5.2-1 3.8 3 1.4 5.4-1.4 4z" fill="#697076" stroke="#272A2D" stroke-width="1.5" stroke-linejoin="round"/><path d="M3.8 9l3.8-4.4 5.2-1-2.2 5z" fill="#A7AEB4"/></svg>',
    hole: '<svg viewBox="0 0 20 20" aria-hidden="true"><ellipse cx="10" cy="11" rx="8" ry="6.5" fill="#6E4D31"/><ellipse cx="10" cy="11.5" rx="6" ry="4.6" fill="#05090D"/></svg>',
    tries: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5c-2 3.4-5 5.6-5 9a5 5 0 0 0 10 0c0-3.4-3-5.6-5-9z" fill="#2F80D1" stroke="#0B3A70" stroke-width="1.5"/></svg>',
    arrow: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 6l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  var HINT_IC = '<svg class="hic" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5a5.5 5.5 0 0 0-3.2 10c.6.5.9 1.1.9 1.8V15h4.6v-.7c0-.7.3-1.3.9-1.8A5.5 5.5 0 0 0 10 2.5zM8 17.5h4"/></svg>';
  function levelChips(d) {
    var sv = key ? savedMap(d, key) : null, pro = d === 'p' && key && key >= R.PRO_FROM;
    var cf = key && key >= R.CURVE_FROM ? R.CURVE[d] : pro ? R.PRO : R.GARDEN[d];
    var f = sv && sv.fl ? sv.fl.length : cf.flowers, st = sv && sv.k ? sv.k : cf.stones;
    var c = function (ico, txt, lbl, cls) { return '<span class="lvc' + (cls ? ' ' + cls : '') + '" title="' + lbl + '">' + ico + (txt !== '' ? '<b>' + txt + '</b>' : '') + '</span>'; };
    return '<span class="lvchips" role="img" aria-label="' + DIFF[d].name + ': ' + blurb(d) + '"><span class="lvc lvn">' + DIFF[d].name + '</span>' +
      c(FIRE_ICON, f, f + (f === 1 ? ' fire' : ' fires'), 'c-fire') + c(CHIP.stone, '×' + st, st + (st === 1 ? ' stone' : ' stones')) +
      (d !== 'b' ? c(CHIP.rock, '', 'rocks') : c(CHIP.arrow, '', 'arrows after your first pour', 'c-arrow')) + (d === 'p' ? c(CHIP.hole, '', 'holes') : '') +
      c(CHIP.tries, triesFor(d), triesFor(d) + ' tries') + '</span>';
  }
  /* The level's pieces, always under the map on every level: a few clear labelled chips (the level and tries are already shown above) */
  function lvRowHtml(d, kk, arrowsNow) {
    kk = kk || key;
    if (d === 'w') {   // Build 136: the Weekly map's chips come from the map itself (its fires, stones, rocks and holes)
      var fw = P && P.flowers ? P.flowers.length : 0, sw = stoneMax(), ft = P && P.heights && P.heights.feat || {};
      var cw = function (ico, txt, cls) { return '<span class="lvp' + (cls ? ' ' + cls : '') + '">' + ico + '<span>' + txt + '</span></span>'; };
      return cw(FIRE_ICON, fw + ' fire' + (fw === 1 ? '' : 's'), 'p-fire') + cw(CHIP.stone, sw + ' stone' + (sw === 1 ? '' : 's'), 'p-stone') +
        (ft.rock && ft.rock.length ? cw(CHIP.rock, 'Rocks', 'p-rock') : '') + (ft.sink && ft.sink.length ? cw(CHIP.hole, 'Holes', 'p-hole') : '');
    }
    var sv = kk ? savedMap(d, kk) : null, pro = d === 'p' && kk && kk >= R.PRO_FROM;
    var cf = kk && kk >= R.CURVE_FROM ? R.CURVE[d] : pro ? R.PRO : R.GARDEN[d];
    var f = sv && sv.fl ? sv.fl.length : cf.flowers, st = sv && sv.k ? sv.k : cf.stones;
    var c = function (ico, txt, cls) { return '<span class="lvp' + (cls ? ' ' + cls : '') + '">' + ico + '<span>' + txt + '</span></span>'; };
    return c(FIRE_ICON, f + ' fire' + (f === 1 ? '' : 's'), 'p-fire') + c(CHIP.stone, st + ' stone' + (st === 1 ? '' : 's'), 'p-stone') +
      (d === 'b' ? (arrowsNow ? c(CHIP.arrow, 'Arrows', 'p-arrow') : '') : c(CHIP.rock, 'Rocks', 'p-rock')) + (d === 'p' ? c(CHIP.hole, 'Holes', 'p-hole') : '');
  }
  var lvRowKey = '';
  function renderLvRow() {
    var el = $('lvRow'); if (!el) return;
    var ld = practice && practice.past ? practice.pd : diff, lk = practice && practice.past ? practice.past : key;   // past days get their own chips too
    var show = (!practice || !!practice.past) && (ld === 'b' || ld === 'i' || ld === 'p' || ld === 'w') && !!DIFF[ld];   // the Weekly map too
    el.hidden = !show; if (!show) { lvRowKey = ''; return; }
    var an = ld === 'b' && arrowsHere(), k = ld + '|' + lk + '|' + (an ? 1 : 0) + '|' + (P && P.number);   // the Arrows chip shows once arrows can appear (after the first pour), not before
    if (k === lvRowKey) return;
    lvRowKey = k; el.innerHTML = lvRowHtml(ld, lk, an);
    el.setAttribute('aria-label', 'On this map: ' + Array.prototype.map.call(el.children, function (x) { return x.textContent; }).join(', '));
    el.setAttribute('role', 'note');
    el.classList.remove('fadein'); void el.offsetWidth; el.classList.add('fadein');
  }
  /* Build 150: a tip sits over the message line, between the map and Pour (beside the map: in the controls' column). At the top it
     covered the level button and the tries for six seconds. With no message line to go by it stays at the top. */
  function placeTip(el) {
    var K = window.RUNNEL_K || 1, r = function (id) { var e = $(id), q = e && !e.hidden && e.getBoundingClientRect(); return q && q.height > 4 ? q : null; };
    var b = r('board'), go = r('pourGo') || r('pourDock') || r('nextBox'), h = r('hint') || go;
    el.style.removeProperty('--tipy'); el.style.removeProperty('--tipx'); el.style.removeProperty('--tipw');
    if (!b || !go) return;
    var under = go.top >= b.bottom - 4, col = under ? b : h;
    el.style.setProperty('--tipx', (col.left + col.width / 2) / K + 'px'); el.style.setProperty('--tipw', Math.min(under ? 460 : 380, Math.max(210, (under ? Math.min(innerWidth - 24, Math.max(b.width, h.width)) : col.width) / K)) + 'px');
    var tall = el.offsetHeight * K, low = go.top - 6 * K - tall, top = under ? b.bottom + 4 * K : 4 * K;
    el.style.setProperty('--tipy', Math.max(8, Math.min(low, Math.max(top, h.top - 4 * K))) / K + 'px');
  }
  /* A heads-up card for something new on the map: slides in over the message line, goes by itself */
  function headsUp(kind, title, text) {
    if ($('boot') || splashOn || document.querySelector('dialog[open]') || document.hidden) { var forP = P; setTimeout(function () { if (P === forP) headsUp(kind, title, text); }, 600); return; }   // waits until the launch screen and any sheet are gone, so the tip is seen and not lost behind them
    var el = $('headsup');
    if (!el) { el = document.createElement('div'); el.id = 'headsup'; el.className = 'headsup'; el.setAttribute('role', 'status'); document.body.appendChild(el); el.addEventListener('click', function () { el.classList.remove('on'); }); }
    el.style.pointerEvents = 'none';   // Build 138: a tip never takes a tap. It slides in over the header, so the first tap on Menu after a sheet closed landed on it and was lost; the tap now goes to what is under it, and still puts the tip away (below)
    el.classList.toggle('slim', !text);   // Build 136: a one-line tip (no icon, no second line)
    el.innerHTML = (text ? '<span class="hu-ic hu-' + kind + '">' + (CHIP[kind] || '') + '</span>' : '') + '<span class="hu-t"><b>' + title + '</b>' + (text || '') + '</span>';
    placeTip(el);
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    [120, 400].forEach(function (ms) { setTimeout(function () { if (el.classList.contains('on')) placeTip(el); }, ms); });   // Pour can still move a little as a new map settles
    clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('on'); }, text ? 6000 : 3500);   // a one-line tip goes sooner
    /* Build 135: it sits at the top, clear of the stones, and the first tap anywhere puts it away (the tap still does its job) */
    if (el._off) document.removeEventListener('pointerdown', el._off, true);
    el._off = function () { document.removeEventListener('pointerdown', el._off, true); el._off = null; clearTimeout(el._t); el.classList.remove('on'); };
    setTimeout(function () { if (el._off && el.classList.contains('on')) document.addEventListener('pointerdown', el._off, true); }, 0);
  }
  /* A short public ID per player, for checking who is who (made from the private id, can't be turned back into it) */
  function pidOf(uid) {
    var A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', h1 = 2166136261, h2 = 5381, u = 'pid|' + String(uid || ''), out = '';
    for (var i = 0; i < u.length; i++) { h1 = Math.imul(h1 ^ u.charCodeAt(i), 16777619) >>> 0; h2 = (Math.imul(h2, 33) + u.charCodeAt(i)) >>> 0; }
    for (var k = 0; k < 4; k++) { out += A[h1 & 31]; h1 >>>= 5; } for (k = 0; k < 4; k++) { out += A[h2 & 31]; h2 >>>= 5; }
    return out.slice(0, 4) + '-' + out.slice(4);
  }
  function blurb(d) {
    var sv = key ? savedMap(d, key) : null, pro = d === 'p' && key && key >= R.PRO_FROM;
    var cf = key && key >= R.CURVE_FROM ? R.CURVE[d] : pro ? R.PRO : R.GARDEN[d];
    var f = sv && sv.fl ? sv.fl.length : cf.flowers, s = sv && sv.k ? sv.k : cf.stones;
    return (DIFF[d].arrows ? 'Arrows after your first pour. ' : 'No arrows. ') + f + ' fires, ' + s + (s === 1 ? ' stone' : ' stones') + DIFF[d].extra + ', ' + triesFor(d) + ' tries' + (d === 'p' && key && key < R.PRO_FROM ? '. ' + proSoon() : '');
  }
  var diff = store.get('diff', '') || (Object.keys(store.get('hist', {})).length ? 'i' : 'b');
  function dk(k, d) { d = d || diff; return 'gd:' + d + ':' + k; }   // garden days (older river days used day:)
  function hk(d) { d = d || diff; return d === 'i' ? 'hist' : 'hist:' + d; }
  var hintCells = [];
  var TRAIN = 5;                                    // Beginner tries with training arrows + full preview
  function trainingLeft() { return Math.max(0, TRAIN - store.get('trainPours', 0)); }
  function training() { return diff === 'b' && !practice ? trainingLeft() > 0 : !!practice && !practice.rush && !practice.past && trainingLeft() > 0; }

  /* Tester tools. Only the SHA-256 of the private code is in this public file. Unlocking just
     shows the panel; everything it changes lives on the tester's own device. */
  var DEV_HASH = '8561be1c83988e3c75b656698e9f608ac3a3d19d3c956fe562f00ce97b26a30b';
  var dev = store.get('dev', false), devOffset = 0;
  function todayKey() { return R.dateKeyLocal(new Date(Date.now() + devOffset * 864e5)); }
  function unlockDev() {
    var code = location.hash.slice(1);
    if (!code || !window.crypto || !crypto.subtle) return;
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)).then(function (buf) {
      var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      if (hex !== DEV_HASH) return;
      dev = true; store.set('dev', true);
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      renderDev(); toast('Tester tools on.');
    });
  }
  function renderDev() {
    var bar = $('devBar');
    bar.hidden = !dev;
    if (!dev) return;
    $('devDay').textContent = (devOffset ? (devOffset > 0 ? '+' : '') + devOffset + ' days' : 'today') + ' \u00B7 ' + key;
  }
  function devAction(a) {
    if (a === 'restart') {
      try { localStorage.removeItem('runnel:v1:' + dk(key)); } catch (e) {}
      var hist = store.get(hk(), {}); delete hist[key]; store.set(hk(), hist);
      toast('Today restarted.');
    } else if (a === 'prev' || a === 'next') {
      devOffset += a === 'next' ? 1 : -1;
    } else if (a === 'wipe') {
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('runnel:v1:') === 0 && k !== 'runnel:v1:dev') localStorage.removeItem(k); }); } catch (e) {}
      toast('All game data wiped. Tutorial shows on next reload.');
    } else if (a === 'off') {
      dev = false; devOffset = 0; store.set('dev', false);
    }
    ['dlgDone', 'dlgMenu'].forEach(function (id) { closeDlg($(id)); });
    loadDaily(); renderDev();
  }

  /* The daily trail: Beginner, Intermediate, Pro. Finish a map (every fire out, or out of tries) to open the next.
     A lost map stays lost: it shows the answer and doesn't count as cleared, but the later levels still open. */
  var ORDER = ['b', 'i', 'p'];
  var EASY_FROM = '2026-12-17';   // from this day Pro has 4 tries (Wordle-like difficulty); older days keep 3
  function triesFor(d, k) { return d === 'p' && (k || key) >= EASY_FROM ? 4 : DIFF[d].pours; }
  function mapInfo(d, k) {
    k = k || key;
    var st = store.get(dk(k, d), null), h = store.get(hk(d), {})[k];
    var tries = st && Array.isArray(st.pours) ? st.pours.length : 0, best = h ? h.b : -1, par = h ? h.p : 0;
    var won = !!h && best >= winNeed(par), perf = !!h && best >= par;
    return { tries: tries, best: best, par: par, won: won, perfect: perf, closed: !!(st && (st.closed || tries >= triesFor(d, k))) || perf, hints: st ? st.hints || 0 : 0 };
  }
  function mapOpen(d, k) { var i = ORDER.indexOf(d); if (i <= 0) return true; return mapInfo(ORDER[i - 1], k).closed && mapOpen(ORDER[i - 1], k); }   // finishing a map, won or lost, opens the next
  function trailState(k) {
    for (var i = 0; i < ORDER.length; i++) {
      var m = mapInfo(ORDER[i], k);
      if (!m.closed) return { state: 'playing', at: ORDER[i] };
    }
    var lost = ORDER.filter(function (d) { return !mapInfo(d, k).won; });
    return lost.length ? { state: 'over', at: lost[0], lost: lost } : { state: 'cleared', at: 'p' };   // over = every map finished, at least one lost
  }
  function nextMapOf(d) { var i = ORDER.indexOf(d); return i >= 0 && i < ORDER.length - 1 ? ORDER[i + 1] : null; }
  function nextMap() { return nextMapOf(diff); }
  function moveOn() {
    var nx = nextMap();
    if (!isDone()) { day.closed = true; save(); }
    if (!day.reward) awardDay();
    if (!practice && diff !== 'w' && !devOffset && todayKey() !== key) { clearPops(); closeDlg($('dlgDone')); var ask = ++mapAsk; ensureMaps(todayKey(), function () { if (ask === mapAsk) loadDaily(); }); toast('It\u2019s a new day, so here are today\u2019s maps.'); return; }   // midnight passed mid-map: go to the new day, not a level of the old one
    if (nx) { clearPops(); setDiff(nx, true); }
    else afterPops(openDone);
  }
  function winNeed(par) { return par; }                 // win = water every fire
  function stoneMax() { return P && P.stoneMax ? P.stoneMax : 2; }
  function maxPours() { return practice ? (practice.rush ? 1 : Infinity) : triesFor(diff, key); }
  function isDone() {
    if (practice) return false;
    return !!day.closed || day.pours.length >= maxPours() || (day.pours.length > 0 && bestPour().c >= P.par);
  }
  function bestPour() {
    var b = null;
    day.pours.forEach(function (x) { if (!b || x.c > b.c) b = x; });
    return b;
  }
  function sameStones(a, b) { return a.length === b.length && a.every(function (x) { return b.indexOf(x) >= 0; }); }
  function runPour(p, s) {
    var r = R.simulate(P.heights, W, W, p, s);
    r.pour = p; r.stones = s.slice();
    if (P.flowers) { r.squares = r.count; r.count = R.wateredCount(r, P.flowers); }
    return r;
  }
  function canHoldStone(i) { return i >= 0 && i < W * W && i !== P.spring && !isRock(i) && !(P.flowers && P.flowers.indexOf(i) >= 0); }
  function clearSel() { sel = -1; preview = null; lensText = ''; }
  /* Practice: the whole river. Relaxed daily play: only the first few squares, so a preview
     guides beginners without letting anyone test every pour for free. Classic: none. */
  var PEEK_SQUARES = 4;
  function makePreview(i) {
    var mode = practice && practice.past ? DIFF[practice.pd].preview : practice ? (training() ? 'full' : 'peek') : training() ? 'peek' : DIFF[diff].preview;
    if (mode === 'none') return null;
    var r = runPour(i, day.stones);
    if (mode === 'full') return r;
    var peek = new Uint8Array(W * W), n = 0;
    for (var k = 0; k < r.steps.length && n < PEEK_SQUARES; k++) {
      r.steps[k].forEach(function (x) { if (n < PEEK_SQUARES) { peek[x] = 1; n++; } });
    }
    r.peek = peek;
    return r;
  }

  var mapOpenedAt = 0;
  function startMapClock() { mapOpenedAt = (!practice && day && !day.ms && !isDone() && !splashOn && !document.getElementById('boot') && !document.querySelector('dialog[open], .splash:not([hidden])') && !document.hidden) ? Date.now() : 0; }   // Build 137: never under the launch screen, a sheet or the start screen
  function pauseMapClock() { if (mapOpenedAt && day && !day.ms) { day.acc = (day.acc || 0) + (Date.now() - mapOpenedAt); save(); } mapOpenedAt = 0; }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseMapClock(); else startMapClock();
    if (rush && rush.endAtSet) {   // Rush: a hidden tab's timers are slowed or stopped, so the clock is held here and starts again from the same time
      if (document.hidden) { if (!anim && !rush.busy && !rush.pausedAt) rush.left = Math.max(0, rush.endAt - Date.now()); }
      else rush.endAt = Date.now() + rush.left;
    }
  });
  function goToday(keep) {   // fetch today's ready-made maps first, so switching to today never freezes the page building one
    var tk = todayKey();
    if (!missingMaps(tk).length) return loadDaily(keep);
    var ask = ++mapAsk;
    ensureMaps(tk, function () { if (ask === mapAsk) loadDaily(keep); });
  }
  function loadDaily(keep) {
    mapAsk++;   // today's maps win over any slower past or weekly file still on its way
    pauseMapClock();
    if (rush) leaveRush();
    practice = null;
    key = todayKey();
    applyShields();
    if (!keep) { diff = trailState(key).at; settings.nums = numsPref(); applySettings(); }
    if (!mapOpen(diff, key)) diff = trailState(key).at;
    P = puzzleFor(key); missNote = 0;
    W = P.w;
    day = readDay(key, diff); dayOf = { k: key, d: diff };
    hintCells = Array.isArray(day.glow) ? day.glow.filter(function (c) { return c === (c | 0) && c >= 0 && c < W * W; }) : [];   // a hint survives a reload
    startBoard();
    if (isDone() && !day.reward) awardDay();
    var ts = trailState(key);
    if (ts.state !== 'playing' && !store.get('trailSeen:' + key, false)) setTimeout(function () { if (!splashOn && !document.querySelector('dialog[open]')) openDone(); }, 300);
  }
  /* The weekly challenge: one big map for the whole week, 3 tries, its own leaderboard. Saved like a daily map under level 'w'
     and the week's Monday, so a reload keeps your tries. */
  function weekNow() { return R.weekKey(todayKey()); }
  function weekEnds(k) { var d = new Date(Date.parse(k + 'T12:00:00')); d.setDate(d.getDate() + 6); return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]; }
  function ensureWeekly(k, done) {
    var finished = false, finish = function () { if (!finished) { finished = true; setTimeout(done, 0); } };
    if (savedMap('w', k) || !window.fetch) return finish();
    var started = false;   // the 4 s timer and a late file must not both start a worker
    var viaWorker = function () {
      if (started) return; started = true;
      if (savedMap('w', k) || !window.Worker) return finish();
      try { var wk = new Worker('worker-gen.js'); wk.onmessage = function (e) { savePacked(e.data.k, 'w', e.data.m); wk.terminate(); finish(); }; wk.onerror = function () { wk.terminate(); finish(); }; wk.postMessage({ k: k, d: 'w' }); } catch (e) { finish(); }
    };
    var timer = setTimeout(viaWorker, 4000);
    fetch('maps/weekly.json?v=' + BUILD).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      clearTimeout(timer); if (j && packedOk(j[k])) savePacked(k, 'w', j[k]); viaWorker();
    }).catch(function () { clearTimeout(timer); viaWorker(); });
  }
  var mapAsk = 0;   // the newest map the player asked for: a slow file that arrives later never swaps the board
  function loadWeekly(then) {
    var k = weekNow(), ask = ++mapAsk, slow = !savedMap('w', k);
    if (slow) { $('board').classList.add('loading'); $('board').setAttribute('aria-busy', 'true'); hint('Getting the Weekly map\u2026'); }   // the weekly map can take a moment to arrive: say so
    ensureWeekly(k, function () {
      if (slow) { $('board').classList.remove('loading'); $('board').removeAttribute('aria-busy'); }
      if (then) then();
      if (ask !== mapAsk) { if (slow && P) render(); return; }
      pauseMapClock();
      if (rush) leaveRush();
      practice = null; key = k; diff = 'w'; missNote = 0;
      settings.nums = numsPref(); applySettings();
      P = puzzleFor(key, 'w'); W = P.w;
      day = readDay(key, 'w'); dayOf = { k: key, d: 'w' }; hintCells = [];
      startBoard();
      var m = mapInfo('w', key);
      if (!m.tries && onceThisVisit('weekly')) headsUp('weekly', 'Weekly map: ' + triesFor('w') + ' tries, open until Sunday ' + weekEnds(key), '');   // one short line at the top, clear of the helper text
    });
  }
  /* Maps for Practice and Rush are made ahead in a background thread, so starting the next one never freezes the game. */
  var made = {}, genW = null;
  function premake(id, seed, size, tier) {
    if (made[id]) return;
    try {
      if (!genW) { genW = new Worker('worker-gen.js'); genW.onmessage = function (e) { var m = e.data; if (m && m.t === 'pr' && m.P) { if (m.feat) m.P.heights.feat = m.feat; made[m.id] = m.P; } }; }
      made[id] = null; genW.postMessage({ t: 'pr', id: id, seed: seed, size: size, tier: tier });
    } catch (e) {}
  }
  function takeMap(id, seed, size, tier) { var m = made[id]; delete made[id]; return m || R.makePractice(seed, size, Math.min(tier, 3)); }   // the slowest tier is only used when it was made in the background
  var PRACTICE_TIERS = ['small maps', 'full-size maps', 'maps with rocks', 'big maps with rocks and holes', 'Pro-style maps with 3 stones'];   // one list for every message about Practice steps
  function practiceStep(wins) { return wins < 4 ? [5, 0] : wins < 8 ? [7, 1] : wins < 12 ? [7, 2] : wins < 16 ? [8, 3] : [8, wins % 2 ? 4 : 3]; }   // a gentle ladder that climbs with wins, not skips (Build 136: four clears a step)
  var PRACTICE_ARROWS = 4;   // the first four Practice maps (all of them small) show arrows after the first pour
  function loadPractice(want, quiet) {
    mapAsk++;
    pauseMapClock();
    if (rush) leaveRush();
    var n = store.get('practiceN', 0) + 1, wins = store.get('practiceWins', 0);
    store.set('practiceN', n);
    var st = practiceStep(wins), size = want || st[0], tier = st[1];
    practice = { n: n, size: size, k: wins + 1, tier: tier };
    P = takeMap('pr:' + n + ':' + size + ':' + tier, n, size, tier); missNote = 0;
    var nx = practiceStep(wins + 1); premake('pr:' + (n + 1) + ':' + nx[0] + ':' + nx[1], n + 1, nx[0], nx[1]);   // ready for after a win
    W = P.w;
    day = { pours: [], stones: [] };
    startBoard();
    var tierName = PRACTICE_TIERS[tier];
    if (quiet || !onceThisVisit('practice' + tier)) quiet = true;   // said when you first come in, and again only when the maps step up
    if (!quiet) { pourNote = 'Practice: ' + tierName + '.' + (wins === PRACTICE_ARROWS ? ' No arrows from now on.' : '') + ' Nothing is scored.'; hint(); }   // said in the message line under the map, so nothing covers the top row
  }
  /* Past days: replay any earlier daily map. Runs like Practice (nothing scored, nothing saved to the day),
     but with that day's own map and level rules. A cleared replay is remembered so the list can tick it. */
  function pastDays() { var out = [], t = todayKey(); for (var n = 1; n <= 60; n++) { var k = dayStep(t, -n); if (R.puzzleNumber(k) < 1) break; out.push(k); } return out; }
  function pastMark(k, d) {
    var h = store.get(hk(d), {})[k], w = store.get('pastWins', {}), t = store.get('pastTried', {});
    /* Build 139: only a map played on its own day counts as played (as in the week strips of Results and Stats). A replay
       has its own mark: "replay", cleared in a replay; a replay not cleared adds nothing, so a day you never played
       never shows as played here while Results calls it "no play". */
    return h && h.b >= h.p ? 'won' : w[d + k] ? 'replay' : h ? 'tried' : '';
  }
  var PAST_SAYS = { won: ', cleared', tried: ', played, not cleared', replay: ', cleared in a replay' };
  function openPast(title) {
    $('dlgPast').querySelector('h2').textContent = title || 'Past days';   // the sheet is named after the button that opened it
    var days = pastDays(), lv = { b: 'Beginner', i: 'Intermediate', p: 'Pro' };
    $('pastList').innerHTML = days.length ? days.map(function (k) {
      return '<li><span class="pdate"><b>#' + R.puzzleNumber(k) + '</b>' + dayName(k) + '</span><span class="plv">' + ORDER.map(function (d) {
        var m = pastMark(k, d);
        return '<button type="button" class="pbtn tier-' + d + (m ? ' ' + m : '') + '" data-pk="' + k + '" data-pd="' + d + '" aria-label="' + lv[d] + ', ' + dayName(k) + (PAST_SAYS[m] || '') + '"><i aria-hidden="true"></i></button>';
      }).join('') + '</span></li>';
    }).join('') : '<li class="pempty">Runnel started today. Past days show up from tomorrow.</li>';
    var pk = $('dlgPast').querySelectorAll('.pastkey'), key2 = pk[pk.length - 1];   // the key names the replay mark too
    if (key2 && key2.querySelector('.pk.won') && !key2.querySelector('.pk.replay')) key2.insertAdjacentHTML('beforeend', ' <span class="pk replay"></span>cleared in a replay');
    pushDlg('dlgPast');
  }
  function loadPast(k, d) {
    var ask = ++mapAsk;
    ensureMaps(k, function () {   // the ready-made month file first, so the page never freezes building one
      if (ask !== mapAsk) return;
      pauseMapClock();
      if (rush) leaveRush();
      practice = { past: k, pd: d, n: 0 };
      P = puzzleFor(k, d); missNote = 0; W = P.w;
      day = { pours: [], stones: [] };
      startBoard();
      if (!store.get('toldPast', 0) && onceThisVisit('past')) { store.set('toldPast', 1); headsUp('past', 'Past days never change your score or streak', ''); }   // said once, at the top like the rocks tip, clear of the chips and the message line
    });
  }
  function toTop(smooth) { if (window.scrollY > 0) try { window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'instant' }); } catch (e) { window.scrollTo(0, 0); } }
  var topAfterSheet = 0, pinTopAt = 0;
  /* Build 136: a map that loads always starts at the top. The page can still move once the new board is laid out, the sheet
     it was picked in closes, or focus goes back to a button lower down, so it is put back at the top a few times in the
     first second, unless you scroll or touch the page yourself meanwhile. */
  function pinTop() {
    var at = pinTopAt = Date.now();
    toTop();
    try { document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } catch (e) {}
    [0, 90, 260, 520, 900].forEach(function (t) { setTimeout(function () { if (pinTopAt === at && Date.now() - at < 1400 && !document.querySelector('dialog[open]:not(.closing)')) toTop(); }, t); });
  }
  ['wheel', 'touchmove', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { pinTopAt = 0; }, { passive: true, capture: true }); });
  window.addEventListener('pointerdown', function (e) { if (!(e.target.closest && e.target.closest('dialog'))) pinTopAt = 0; }, { passive: true, capture: true });   // a tap on the page itself: you're playing, leave the page where it is
  function startBoard() {
    pinTop();   // a new map starts with the header in view
    topAfterSheet = document.querySelector('dialog[open]') ? Date.now() : 0;   // picked in a sheet: closing it hands focus back to a button lower down, which scrolls the page again, so scroll up once more when it has closed
    stoneHist = []; pourNote = '';
    if (practice) hintCells = [];   // Rush, Practice and past days start without the daily map's hint
    var hu = $('headsup'); if (hu) { clearTimeout(hu._t); hu.classList.remove('on'); }   // a tip about the last map never lingers over the next one   // undo never reaches back into another map
    startMapClock();
    if (!practice && P.heights.feat && P.heights.feat.rock && P.heights.feat.rock.length && !store.get('seenRocks', false) && !(P.heights.feat.sink && P.heights.feat.sink.length && !store.get('seenHoles', false))) {
      store.set('seenRocks', true);
      setTimeout(function () { headsUp('rock', 'New: rocks', 'Water can\u2019t pass them, and stones can\u2019t go on them.'); }, 700);
    }
    if (!practice && P.heights.feat && P.heights.feat.sink && P.heights.feat.sink.length && !store.get('seenHoles', false)) {
      store.set('seenHoles', true);
      setTimeout(function () { headsUp('hole', 'New: holes', 'Water that reaches a hole falls in and stops there.'); }, 700);   // taught the first time a map has them
    }
    if (!practice && P.heights.feat) store.set('seenRocks:' + diff, store.get('seenRocks:' + diff, 0) + (store.get('seenRocksDay:' + diff, '') === key ? 0 : 1)), store.set('seenRocksDay:' + diff, key);
    stopAnim();
    armed = false;
    view = null; perfect = false; clearSel();
    if (day.pours.length) {
      var b = bestPour();
      var mp = day.pours.filter(function (x) { return sameStones(day.stones, x.s); }).pop();   // Build 145: the stones on the board show their own water after a reload, not only when they were your best
      if (isDone()) view = runPour(b.p, b.s); else if (mp) view = runPour(mp.p, mp.s);
    }
    buildBoard();
    render();
    if (pinTopAt) toTop();   // the new board is laid out: back to the top if it moved the page
  }

  var dayOf = null;   // which level and date the loaded map belongs to, so a save never lands on another level
  function save() {
    if (practice) return;
    var k = dayOf ? dayOf.k : key, d = dayOf ? dayOf.d : diff;
    store.set(dk(k, d), day);
    if (day.pours.length) {
      var hist = store.get(hk(d), {});
      hist[k] = { b: bestPour().c, p: P.par, h: day.hints || 0 };
      store.set(hk(d), hist); helpIcon();
    }
  }

  /* A saved day that got damaged (old version, full storage, hand-edited) is repaired, never trusted blindly,
     so one bad record can't blank the board. */
  function readDay(k, d) {
    var x = store.get(dk(k, d), null);
    if (!x || typeof x !== 'object') x = {};
    if (!Array.isArray(x.pours)) x.pours = [];
    x.pours = x.pours.filter(function (p) { return p && typeof p === 'object' && typeof p.p === 'number'; })
      .map(function (p) { if (!Array.isArray(p.s)) p.s = []; p.c = +p.c || 0; return p; });
    if (!Array.isArray(x.stones)) x.stones = [];
    ['hints', 'ms', 'acc'].forEach(function (f) { if (f in x) x[f] = Math.max(0, +x[f] || 0); });   // damaged counters read as 0, never NaN
    if (P && k === key && d === diff) {   // the map is loaded: trust nothing the map itself can check
      x.stones = x.stones.filter(function (i, n, a) { return Number.isInteger(i) && canHoldStone(i) && a.indexOf(i) === n; });
      x.pours.forEach(function (p) { if (!Number.isInteger(p.p) || p.p < 0 || p.p >= W * W) p.p = P.spring !== undefined ? P.spring : P.pour; p.s = p.s.filter(function (i) { return Number.isInteger(i) && canHoldStone(i); }); p.c = runPour(p.p, p.s).count; });   // water always starts at the spring
    }
    return x;
  }
  /* Small drawn icons instead of emoji, so they look the same on every phone and never read out as emoji names */
  function ico(path, fill) { return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '" fill="' + (fill || 'none') + '" stroke="currentColor" stroke-width="' + (fill ? 1.5 : 3) + '" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
  var ICO = {
    star: ico('M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z', 'currentColor'),
    ok: ico('M5 12.5l4.5 4.5L19 7.5'),
    no: ico('M6.5 6.5l11 11M17.5 6.5l-11 11'),
    lock: ico('M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9.5h-13z'),
    dash: ico('M7 12h10')
  };
  /* Build 135: one mark per level everywhere it is shown (greeting, tutorial, results): sprout, sapling, pine */
  var LV_PLANT = { b: 'M12 20.5v-8M12 12.5C12 8.8 9.4 6.5 5 6.5c0 3.9 2.7 6 7 6zM12 10.5c0-3.5 2.4-6 6.5-6 0 3.5-2.4 6-6.5 6z',
    i: 'M12 21V5.5M12 16.5c0-2.9-2.2-4.6-6-4.6 0 2.9 2.2 4.6 6 4.6zM12 12.8c0-2.9 2.2-4.6 6-4.6 0 2.9-2.2 4.6-6 4.6zM12 8.4c0-2.3-1.6-3.9-4.2-4.2-.2 2.4 1.4 4 4.2 4.2z',
    p: 'M12 21.5v-2.7M12 2.6 7.6 8.4h2.5l-4.3 5.3h2.9L4.6 18.8h14.8l-4.1-5.1h2.9l-4.3-5.3h2.5z' };
  function lvPlant(d) { return '<svg class="lvplant" viewBox="0 0 24 24" aria-hidden="true"><path d="' + LV_PLANT[d] + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
  /* ---------- board ---------- */
  var FIRE_ICON = '<svg class="ficon" viewBox="0 0 40 44" aria-hidden="true"><path d="M20 3c3 7 11 11 11 21a11 11 0 0 1-22 0c0-6 4-9 5-14 2 3 3 5 5 6 1-5 0-9 1-13z" fill="#F26B1D" stroke="#3A1A12" stroke-width="2.6" stroke-linejoin="round"/><path d="M20 17c2 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 2 3 3 0-3 0-5 0-7z" fill="#FFC93C"/></svg>';
  var OUT_ICON = '<svg class="ficon oicon" viewBox="0 0 40 44" aria-hidden="true"><path d="M20 4C15 13 8 20 8 29a12 12 0 0 0 24 0C32 20 25 13 20 4z" fill="var(--water)" stroke="#3A1A12" stroke-width="2.6" stroke-linejoin="round"/><path d="M14 29a6.5 6.5 0 0 0 3.6 6.4" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.6" stroke-linecap="round"/></svg>';   // Build 140: "This try": a fire put out is a drop of water
  var DRIP_SVG = '<svg viewBox="0 0 40 48"><path d="M20 2C14 14 5 22 5 31a15 15 0 0 0 30 0C35 22 26 14 20 2z" fill="var(--water)" stroke="#3A1A12" stroke-width="3" stroke-linejoin="round"/><path d="M11 30a9 9 0 0 0 4 9" stroke="#fff" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linecap="round"/><g class="eyes"><circle cx="15" cy="30" r="2.6" fill="#3A1A12"/><circle cx="25" cy="30" r="2.6" fill="#3A1A12"/></g><path d="M16 36q4 3 8 0" stroke="#3A1A12" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';
  // A little campfire: logs, flame, and a steam puff that shows once the water puts it out
  var FIRE_SVG = '<svg viewBox="0 0 40 44"><defs><radialGradient id="rfGlow"><stop offset="0" stop-color="#FFB13B" stop-opacity=".75"/><stop offset="1" stop-color="#FF7A1A" stop-opacity="0"/></radialGradient></defs>' +
    '<ellipse class="fx-glow" cx="20" cy="34" rx="17" ry="9" fill="url(#rfGlow)"/>' +
    '<g class="fx-flame"><path class="f1" d="M20 2c4 8 12 12 12 22a12 12 0 0 1-24 0c0-6 4-10 5-15 2 3 3 5 5 6 1-5 0-9 2-13z" fill="#E8471B" stroke="#3A1A12" stroke-width="2.4" stroke-linejoin="round"/>' +
    '<path class="f2" d="M20 12c3 5 8 8 8 14a8 8 0 0 1-16 0c0-4 2-6 3-9 1.5 2 2.5 3 4 4 .5-3 .5-6 1-9z" fill="#FF9A1F"/>' +
    '<path class="f3" d="M20 21c2 3 4.5 5 4.5 8a4.5 4.5 0 0 1-9 0c0-2 1-3.5 2-5 .8 1 1.5 1.5 2.3 2 .2-1.8.2-3.4.2-5z" fill="#FFE27A"/></g>' +
    '<g class="fx-spark" fill="#FFC74A"><circle cx="15" cy="16" r="1.3"/><circle cx="26" cy="12" r="1.1"/></g>' +
    '<g class="fx-steam" fill="#F3EFEB"><circle class="p1" cx="15" cy="27" r="6"/><circle class="p2" cx="22" cy="23" r="7"/><circle class="p3" cx="27" cy="28" r="5.5"/><circle class="p4" cx="19" cy="30" r="5"/></g>' +
    '<path d="M6 40l28-7M6 33l28 7" stroke="#3A1A12" stroke-width="7" stroke-linecap="round"/><path d="M6 40l28-7M6 33l28 7" class="fx-log" stroke="#9A5B33" stroke-width="3.6" stroke-linecap="round"/>' +
    '<g class="fx-ends" fill="#D9A06B" stroke="#3A1A12" stroke-width="1.4"><circle cx="5.6" cy="40.2" r="2.4"/><circle cx="34.4" cy="40.2" r="2.4"/></g>' +
    '<g class="fx-ember"><circle cx="17" cy="35.5" r="1.4"/><circle cx="23" cy="35" r="1.2"/></g>' +
    '<g class="fx-smoke"><circle class="s1" cx="20" cy="27" r="4.4"/><circle class="s2" cx="20" cy="27" r="4.4"/><circle class="s3" cx="20" cy="27" r="4.4"/></g></svg>';   // put out: steam bursts, then soft smoke keeps rising
  function makeCell(h, i, w, feat, garden) {
    var b = document.createElement('button');
    var rock = feat && feat.rock && feat.rock.indexOf(i) >= 0, sink = feat && feat.sink && feat.sink.indexOf(i) >= 0;
    var flower = !!(garden && garden.flowers && garden.flowers.indexOf(i) >= 0), spring = !!(garden && garden.spring === i);
    b.className = 'cell' + (h <= 3 ? ' darkh' : '') + (rock ? ' rock' : '') + (sink ? ' sink' : '') + (flower ? ' flower' : '') + (spring ? ' spring' : '');
    b.style.setProperty('--c', 'var(--h' + h + ')');
    b.style.setProperty('--hv', h);
    b.style.setProperty('--ix', i);                  // staggers the idle motion, so tiles never move in lockstep
    b.dataset.i = i;
    b.innerHTML = '<span class="n">' + h + '</span><span class="w"></span><span class="s"></span>' +
      '<span class="fa fu"></span><span class="fa fd"></span><span class="fa fl"></span><span class="fa fr"></span><span class="pool"></span>' +
      (rock ? '<span class="rk" aria-hidden="true"></span>' : '') + (sink ? '<span class="sk" aria-hidden="true"></span>' : '') + '<span class="fg" aria-hidden="true"></span>' +
      (flower ? '<span class="flw" aria-hidden="true">' + FIRE_SVG + '</span>' : '') + (spring ? '<span class="drip" aria-hidden="true">' + DRIP_SVG + '</span>' : '');
    b.dataset.label = 'Row ' + ((i / w | 0) + 1) + ', column ' + (i % w + 1) + (spring ? ', Drip: the water starts here, height ' + h : flower ? ', fire, height ' + h : rock ? ', rock' : sink ? ', hole, height ' + h : ', height ' + h);
    b.setAttribute('aria-label', b.dataset.label);
    if (rock) b.setAttribute('aria-disabled', 'true');   // a rock can't take a stone
    return b;
  }
  /* Rings on squares (the hint, the tutorial's target and its split square): their own layer in the board's grid, above
     the water and the stones and under the height chip, so a ring is never hidden by the stream running through it.
     marks: { index: 'hint' | 'mark' } */
  function ringsOn(list, w, marks) {
    var host = list[0] && list[0].parentNode; if (!host) return;
    var old = {};
    Array.prototype.forEach.call(host.children, function (e) { if (e.classList.contains('hring')) old[e.dataset.i + e.dataset.k] = e; });
    Object.keys(marks).forEach(function (i) {
      var k = marks[i], id = i + k;
      if (old[id]) { delete old[id]; return; }
      var r = document.createElement('span'); r.className = 'hring ' + k; r.dataset.i = i; r.dataset.k = k; r.setAttribute('aria-hidden', 'true');
      /* Both end lines given: an absolutely placed grid item with only start lines runs to the grid's far edges */
      r.style.gridArea = ((i / w | 0) + 1) + ' / ' + (i % w + 1) + ' / span 1 / span 1'; host.appendChild(r);
    });
    Object.keys(old).forEach(function (id) { old[id].remove(); });
  }
  var modeFx = 0;
  function buildBoard() {
    var board = $('board'), fx = modeFx; modeFx = 0;
    /* The old map stays in view (a still copy under the new squares) until the new one has drawn, so the board never
       flashes empty between maps; it fades once the new squares are in */
    var oldG = board.querySelector(':scope > .bghost'); if (oldG) oldG.remove();
    var ghost = null, calmFx = settings.calm || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (cells.length && cells[0].parentNode === board && !calmFx) {
      ghost = document.createElement('div'); ghost.className = 'bghost'; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
      ghost.style.gridTemplateColumns = board.style.gridTemplateColumns; ghost.style.gridTemplateRows = board.style.gridTemplateRows;
      ghost.style.setProperty('--cs', board.style.getPropertyValue('--cs'));
      while (board.firstChild) ghost.appendChild(board.firstChild);
      board.appendChild(ghost);
    } else board.innerHTML = '';
    board._river = null;
    board.classList.remove('enter', 'modein', 'swapin'); void board.offsetWidth; var bfx = fx ? 'modein' : ghost ? 'swapin' : calmFx && cells.length ? '' : 'enter'; if (bfx) board.classList.add(bfx);   // Calm: the new map simply replaces the old one in the same frame
    var rvd = (2 * W - 2) * 34 + 420, sp = P.spring !== undefined ? P.spring : P.pour;   // the water comes after the last square lands, spreading out from Drip
    if (fx) { board.style.setProperty('--rvd', rvd + 'ms'); board.style.setProperty('--rx', ((sp % W + .5) / W * 100).toFixed(1) + '%'); board.style.setProperty('--ry', (((sp / W | 0) + .5) / W * 100).toFixed(1) + '%'); }
    clearTimeout(board._et); board._et = setTimeout(function () { board.classList.remove('enter', 'modein', 'swapin'); }, fx ? rvd + 1700 : 400);
    if (ghost) {   // with the wave: it goes once the last square has landed; a plain swap: a quick cross-fade
      var gd = fx ? 0 : 200;   // Build 135: on a level switch the old map fades at once, so two maps never show through each other
      ghost.style.setProperty('--gd', gd + 'ms');
      setTimeout(function () { ghost.remove(); }, gd + 260);
    }
    if (fx) {   // switching level: a little wave of squares from the side you moved to, and the level chip flips
      var lc = $('btnDiff'); lc.classList.remove('flipin'); void lc.offsetWidth; lc.classList.add('flipin');
      sfx('map', 0.14); if (day && day.pours && day.pours.length) sfx('trickle', rvd / 1000);   // the sweep, then the water as it spreads back
    }
    board.style.gridTemplateColumns = 'repeat(' + W + ', minmax(0, 1fr))'; board.style.gridTemplateRows = 'repeat(' + W + ', minmax(0, 1fr))';   // squares never grow with their contents
    setTimeout(sizeBoard, 0);
    cells = [];
    for (var i = 0; i < W * W; i++) {
      var c = makeCell(P.heights[i], i, W, P.heights.feat, P);
      c.tabIndex = i === 0 ? 0 : -1;      // one tab stop; arrow keys move inside the map
      if (fx) { var col = i % W, row = i / W | 0; c.style.setProperty('--cd', ((fx > 0 ? col : W - 1 - col) + row) * 34 + 'ms'); c.style.setProperty('--mx', (fx > 0 ? 14 : -14) + 'px'); c.classList.add('modepop'); }
      board.appendChild(c); cells.push(c);
    }
    if (fx) { var mine = cells; setTimeout(function () { mine.forEach(function (c) { c.classList.remove('modepop'); }); }, (2 * W - 2) * 34 + 800); }
  }
  function firesOut() {                                  // fires put out by any pour on this map today
    var n = day && day.pours ? day.pours.length - (anim || holdPar ? 1 : 0) : 0;   // while the water runs, the new pour hasn't put anything out yet
    var tag = (practice ? 'pr' + (practice.n || 0) : diff + key) + ':' + n;
    if (firesOut.tag === tag) return firesOut.v;
    var v = new Uint8Array(W * W);
    if (day && day.pours && P && P.flowers) day.pours.slice(0, Math.max(0, n)).forEach(function (p) { var r = runPour(p.p, p.s); P.flowers.forEach(function (f) { if (r.wet[f]) v[f] = 1; }); });
    firesOut.tag = tag; firesOut.v = v; return v;
  }
  /* Once the water puts a fire out, the charred logs settle in the middle of the square (about half its width), under the
     height number, the same on every board: the map, Past days, Practice, the tutorial and the results replay */
  function logsAside(c, out) {
    if (!c.querySelector('.flw')) return;
    if (!out) { if (c.dataset.lg) delete c.dataset.lg; return; }
    if (c.dataset.lg !== 'c') c.dataset.lg = 'c';
  }
  function paint(list, w, river, stones, shown, ghostStones, dirs) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i], wet = !!(river && river.wet[i] && (!shown || shown[i]));
      var d = dirs && !wet && stones.indexOf(i) < 0 ? dirs[i] : 0;
      if (d && d !== 16 && stones.length) {                          // drop arrows that point into a stone
        if ((d & 1) && stones.indexOf(i - w) >= 0) d &= ~1; if ((d & 2) && stones.indexOf(i + w) >= 0) d &= ~2;
        if ((d & 4) && stones.indexOf(i - 1) >= 0) d &= ~4; if ((d & 8) && stones.indexOf(i + 1) >= 0) d &= ~8;
        if (!d && list === cells && P) { var nd = R.flowDirs(P.heights, w, w, stones)[i]; if (nd) d = nd; }   // its new way, so a square next to a stone never looks like a dead end
      }
      if (list === cells && d && d !== 16) d = d & 64 ? d & 15 : d & -d;   // Build 136: one arrow a square on the map, the first way core's water takes (up, down, left, right), so the arrows never cover the board
      c.classList.toggle('au', !!(d & 1)); c.classList.toggle('ad', !!(d & 2));
      c.classList.toggle('al', !!(d & 4)); c.classList.toggle('ar', !!(d & 8)); c.classList.toggle('pit', d === 16);
      c.classList.toggle('wet', wet);
      if (!wet) c.classList.remove('end');   // the ripple ring at the end of the water goes when the water does
      if (c.classList.contains('flower')) {
        var bl = wet && !(river && river.live) && !(shown && shown[i] === 2);   // a preview never puts fires out; Build 138: during a pour a fire goes out when the water gets there, not as the river starts towards it
        c.classList.toggle('outagain', bl && !c.classList.contains('bloom') && list === cells && !!firesOut()[i] || (bl && c.classList.contains('outagain')));   // water back over a fire that's already out: it stays out, no flare-up and no second douse
        c.classList.toggle('bloom', bl);
        logsAside(c, bl);
        c.classList.remove('wasout');   // a fire is out only while this pour's water reaches it: every fire has to go out in the same pour, so the board never shows a fire as out that still counts as lit   // once out today, a fire stays out: it smoulders, it never flares back up
      }
      c.classList.toggle('src', !!(river && wet && river.pour === i));
      c.classList.toggle('stone', stones.indexOf(i) >= 0);
      c.classList.toggle('ghost', !!ghostStones && stones.indexOf(i) >= 0);
      c.classList.toggle('sel', list === cells && i === sel);
      if (c.dataset.label) {
        var st = c.classList.contains('stone') ? ', stone' : '';
        var way = d === 16 ? ', water stops here' : d ? ', water flows ' + [[1, 'up'], [2, 'down'], [4, 'left'], [8, 'right']].filter(function (x) { return d & x[0]; }).map(function (x) { return x[1]; }).join(' and ') : '';   // arrows in words
        var label = (c.classList.contains('flower') ? c.dataset.label.replace(', fire,', c.classList.contains('bloom') ? ', fire out,' : ', fire burning,') : c.dataset.label) + st + way + (wet ? ', water' : '') + (list === cells && hintCells.indexOf(i) >= 0 && !perfect && !isDone() ? ', hint' : '') + (i === sel ? ', selected' : '');
        if (c.getAttribute('aria-label') !== label) c.setAttribute('aria-label', label);
      }
    }
    drawRiver(list, w, river, shown);
  }

  /* The river: one drawn line over the board (a dark bank, the water, a moving shine), centre to centre,
     so it bends and splits as one stream. New stretches grow in while the water is poured. */
  var SVGNS = 'http://www.w3.org/2000/svg', riverIds = 0;
  var riverRO = window.ResizeObserver ? new ResizeObserver(function (es) {
    es.forEach(function (e) { var v = e.target._river; if (v && v._args) drawRiver(v._args[0], v._args[1], v._args[2], v._args[3], true); });
  }) : null;
  /* The shine on the water: every stretch is exactly two dash lengths long and all of them run on one shared clock,
     so the dashes flow on across corners and never jump when a stretch is added or the river is drawn again. */
  var CALM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  function shine(l, len) {
    var per = len / 2;
    l.classList.add('sync');
    l.style.setProperty('stroke-dasharray', (per * .22).toFixed(2) + 'px ' + (per * .78).toFixed(2) + 'px', 'important');
    l.style.setProperty('--per', per.toFixed(2) + 'px');
    if (settings.calm || CALM && CALM.matches) return;   // Calm mode, and a phone set to less motion, keep the shine still; the water itself still runs
    l._len = len;
    var dur = anim && !anim.quiet ? 230 : 560;   // Build 145: while the water is poured the shine rushes with it (about four squares a second), then settles to a steady flow   // Build 145: the shine travels with the water, about one square a second (it crawled at a third of that while the water raced ahead)
    l.style.setProperty('animation', 'riverflow ' + dur + 'ms linear ' + (-(Date.now() % dur)) + 'ms infinite', 'important');   // a CSS loop (plays everywhere), set on the same clock so every segment flows in step
  }
  function drawRiver(list, w, river, shown, redraw) {
    var host = list[0] && list[0].parentNode;
    if (!host) return;
    var svg = host._river;
    if (!svg || svg.parentNode !== host) {
      svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'river'); svg.setAttribute('aria-hidden', 'true');
      ['bank', 'body', 'sheen', 'head'].forEach(function (k) { var g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', k); svg.appendChild(g); });
      host.appendChild(svg); host._river = svg; svg._keys = {};
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      if (riverRO) riverRO.observe(host);
    }
    svg._args = [list, w, river, shown];
    var cw = list[0].offsetWidth, ch = list[0].offsetHeight;
    if (!cw) return;                                    // hidden for now: drawn when it gets a size
    if (svg._anims) svg._anims.forEach(function (a) { try { a.finish(); } catch (e) {} });   // Build 140: the last step's water lands now, on the same frame its fires go out and their pips turn to drops (a slow frame could leave it still growing towards a fire that was already counted)
    svg._anims = [];
    host.classList.add('svgriver'); var oldCs = parseFloat(host.style.getPropertyValue('--cs')) || 0; if (Math.abs(oldCs - cw) > 0.5) host.style.setProperty('--cs', cw + 'px');
    var keys = {}, fresh = [], n = 0, size = host.clientWidth + 'x' + host.clientHeight;
    if (river) for (var j = 0; j < list.length && j < river.wet.length; j++) {
      if (!river.wet[j] || (shown && !shown[j])) continue;
      var m = river.inc[j];
      [[1, j - w], [2, j + w], [4, j - 1], [8, j + 1]].forEach(function (x) {
        if (m & x[0]) { var k = x[1] + '-' + j; keys[k] = [x[1], j]; n++; if (!svg._keys[k]) fresh.push(keys[k]); }
      });
    }
    var g = svg.childNodes, old = Object.keys(svg._keys), superset = !redraw && svg._size === size && old.every(function (k) { return keys[k]; });
    var now = Date.now(), grow = superset && svg._live === river && fresh.length ? Math.max(40, Math.min(420, Math.round((now - svg._t) * .7))) : 0;   // Build 140: a stretch grows in a little faster than the pour's step, so the water has visibly reached a fire on the step it goes out (and its pip turns to a drop); it grew for the whole step and started a frame late, so the count ran ahead of the water
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) grow = 0;
    if (!superset) { for (var q = 0; q < 4; q++) g[q].textContent = ''; svg._pool = 0; fresh = Object.keys(keys).map(function (k) { return keys[k]; }); }
    else if (!fresh.length) { g[3].textContent = ''; svg._live = river; return; }   // nothing new: the water front is gone
    g[3].textContent = '';
    svg._keys = keys; svg._size = size; svg._live = river; svg._t = now;
    if (Math.abs((parseFloat(host.style.getPropertyValue('--cs')) || 0) - cw) > 0.5) host.style.setProperty('--cs', cw + 'px');   // the square size, for the river and the numbers (with a dead-band, so it can't feed back)
    function pt(i) { var c = list[i]; return [c.offsetLeft + cw / 2, c.offsetTop + ch / 2]; }
    if (river && !svg._pool) {                           // Drip stands in a little pool, and the river runs out from under it
      var si = river.pour != null ? river.pour : -1;
      if (si < 0) for (var sj = 0; sj < list.length; sj++) if (list[sj].classList.contains('spring')) { si = sj; break; }
      if (si >= 0 && river.wet[si] && (!shown || shown[si])) {
        var sp = pt(si);
        [[0, .25], [1, .2]].forEach(function (q) { var c = document.createElementNS(SVGNS, 'circle'); c.setAttribute('class', 'pool'); c.setAttribute('cx', sp[0]); c.setAttribute('cy', sp[1]); c.setAttribute('r', (cw * q[1]).toFixed(1)); g[q[0]].insertBefore(c, g[q[0]].firstChild); });
        svg._pool = 1;
      }
    }
    fresh.forEach(function (e) {
      var a = pt(e[0]), b = pt(e[1]), len = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
      for (var q = 0; q < 3; q++) {
        var l = document.createElementNS(SVGNS, 'line');
        l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]);
        g[q].appendChild(l);
        if (q === 2) shine(l, len);
        if (!grow || !l.animate) continue;
        if (q < 2) {
          l.style.strokeDasharray = len + 'px ' + (2 * len) + 'px';
          var la = l.animate([{ strokeDashoffset: len + 'px' }, { strokeDashoffset: '0px' }], { duration: grow, easing: 'linear', fill: 'forwards' });
          la.onfinish = function () { this.effect.target.style.strokeDasharray = ''; }; svg._anims.push(la);
        } else svg._anims.push(l.animate([{ opacity: 0 }, { opacity: 0, offset: .8 }, { opacity: 1 }], { duration: grow + 200, fill: 'backwards' }));
      }
      if (grow && !(river && e[0] === river.pour)) {    // the front of the water (none on the first step: Drip's pool is the start)
        var h = document.createElementNS(SVGNS, 'circle'); h.setAttribute('r', (cw * .16).toFixed(1));
        if (!svg._grad) { svg._grad = 'rh' + (++riverIds); var df = document.createElementNS(SVGNS, 'defs'); df.innerHTML = '<radialGradient id="' + svg._grad + '" cx=".38" cy=".34" r=".7"><stop offset="0" style="stop-color:var(--water-hi,#E4F3FF)"/><stop offset=".35" style="stop-color:var(--water-mid,#7CC0FA)"/><stop offset="1" style="stop-color:var(--water,#2F80D1)"/></radialGradient>'; svg.appendChild(df); }   // after the four layers, so childNodes[0..3] stay the layers
        h.style.fill = 'url(#' + svg._grad + ')';
        g[3].appendChild(h);
        if (h.animate) h.animate([{ transform: 'translate(' + a[0] + 'px,' + a[1] + 'px)' }, { transform: 'translate(' + b[0] + 'px,' + b[1] + 'px)' }], { duration: grow, easing: 'linear', fill: 'forwards' });
        else h.setAttribute('transform', 'translate(' + b[0] + ',' + b[1] + ')');
      }
    });
  }

  /* The squares where the water stops: wet, and it flows on to no other square (a fire or a hole shows its own mark) */
  /* Build 136: the first way (core's order: up, down, left, right) the water left square i on river r, or 0 if it went nowhere from it */
  function riverWay(r, i, w) {
    var n = r.wet.length, col = i % w;
    if (i - w >= 0 && r.wet[i - w] && (r.inc[i - w] & 2)) return 1;
    if (i + w < n && r.wet[i + w] && (r.inc[i + w] & 1)) return 2;
    if (col > 0 && r.wet[i - 1] && (r.inc[i - 1] & 8)) return 4;
    if (col < w - 1 && r.wet[i + 1] && (r.inc[i + 1] & 4)) return 8;
    return 0;
  }
  function endsOf(river, w) {
    var out = [];
    if (!river || !river.wet || !river.inc) return out;
    var n = river.wet.length;
    for (var j = 0; j < n; j++) {
      if (!river.wet[j] || j === river.pour || (P && P.flowers && P.flowers.indexOf(j) >= 0) || (P && P.heights.feat && P.heights.feat.sink && P.heights.feat.sink.indexOf(j) >= 0)) continue;
      var on = (j + w < n && (river.inc[j + w] & 1)) || (j - w >= 0 && (river.inc[j - w] & 2)) || (j % w < w - 1 && (river.inc[j + 1] & 4)) || (j % w > 0 && (river.inc[j - 1] & 8));
      if (!on) out.push(j);
    }
    return out;
  }
  function firstDay() { var L = lifeStats(); return !L.first || L.first === todayKey(); }
  var celebrateUntil = 0;
  function render() {
    if (IOS) setTimeout(iosHapticsOn, 0);
    $('num').textContent = (practice ? (practice.past ? '#' + P.number : practice.rush ? 'Rush' : 'Practice') : diff === 'w' ? 'Week of ' + Number(key.slice(8)) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+key.slice(5, 7) - 1] : '#' + P.number) + (dev ? ' \u00B7 test' : '');
    var best = day.pours.length ? bestPour().c : 0;
    var need = winNeed(P.par);
    var parTxt = (day.pours.length && best < P.par ? '<small class="bestlbl">' + (day.pours.length > 1 ? 'Best' : 'Your try') + '</small>' : '') + parHtml(best);   // Build 140: after the first pour too, the count says whose it is (it stood bare over a reset board)   // the count is your best try, so say so (the label floats above the count, so the count never moves)
    if (!anim && !holdPar && !(practice && practice.rush) && $('par').innerHTML !== parTxt) { $('par').innerHTML = parTxt; bump($('par')); }
    document.body.dataset.tier = practice ? (practice.past ? practice.pd : practice.rush ? 'r' : 'pr') : diff;   // each level has its colour: grey, green, blue, purple, gold
    if (practice) {
      var dnm = practice.past ? '<span class="dn-full">' + DIFF[practice.pd].name + '</span><span class="dn-short">' + { b: 'Beg', i: 'Int', p: 'Pro' }[practice.pd] + '</span> \u00B7 <span class="dn-wd">' + dayName(practice.past).slice(0, 4) + '</span>' + dayName(practice.past).slice(4) : practice.rush ? 'Rush' : 'Practice';   // a narrow phone gets "Int \u00B7 21 Dec", so the row never squeezes
      if ($('diffName').innerHTML !== dnm) $('diffName').innerHTML = dnm;
    }
    else if (!holdPar) $('diffName').textContent = DIFF[diff].name;   // one dot system on the row: the tries
    if (practice && practice.rush) $('poursBox').innerHTML = '<span class="combo' + (rush && rush.combo > 1 ? ' on' : '') + '">' + (rush && rush.combo > 1 ? 'combo \u00D7' + rush.combo : '') + '</span>';
    else if (practice) $('poursBox').innerHTML = '<span class="trypill">' + (practice.past && day.pours.length ? day.pours.length + (day.pours.length === 1 ? ' try' : ' tries') : '<b aria-hidden="true">\u221E</b><span class="tp-w">Unlimited</span>') + '</span>';
    if (practice) $('poursBox').title = practice.rush ? 'Rush' : practice.past && day.pours.length ? day.pours.length + (day.pours.length === 1 ? ' try' : ' tries') + ' so far, unlimited' : 'Unlimited tries';   // the name follows the pill
    else {
      var dots = '', usedN = day.pours.length - (holdPar ? 1 : 0), doneNow = isDone() && !holdPar;   // while the water runs, the row still shows the try before it
      for (var k = 0; k < maxPours(); k++) dots += '<i class="' + (k < usedN ? 'used' : '') + '"></i>';   // a filled dot is a try used, while you play and once the map is done ("Cleared in 2 tries": two of four filled)
      var tl = Math.max(0, maxPours() - usedN);
      var allDone = doneNow && trailState(key).state !== 'playing', doneTxt = allDone ? 'Done for today' : 'This map is done';
      $('poursBox').innerHTML = '<span class="dots" role="img" aria-label="' + (doneNow ? doneTxt : tl + (tl === 1 ? ' try left' : ' tries left')) + '">' + dots + '</span><small class="dotlbl">' + (doneNow ? (usedN > 0 && bestPour().c >= P.par ? 'Cleared in ' + usedN + (usedN === 1 ? ' try' : ' tries') : 'Out of tries') : tl + (tl === 1 ? ' try left' : ' tries left')) + '</small>';
      $('poursBox').title = doneNow ? doneTxt : tl + (tl === 1 ? ' try left' : ' tries left');
    }
    renderFoot(); renderLvRow();
    var running = !!anim || holdPar, doneLay = isDone() && !running, rushOver = !!(practice && practice.rush && !rush);   // Build 140: rushOver, a finished Rush map frozen behind its results; Build 136: while the water runs, everything under the map stays where it is (greyed), so nothing jumps; the finished layout comes when it settles
    $('trayBox').hidden = (!practice && doneLay) || !!(practice && !practice.rush && practice.won);
    var free = doneLay ? 0 : Math.max(0, stoneMax() - day.stones.length), tray = '';
    tray += '<span class="plates">';
    for (var t = 0; t < free; t++) tray += '<span class="plate"><button class="tstone' + (armed && t === 0 ? ' armed' : '') + '" data-t="' + t + '"' + (running || rushOver ? ' disabled' : '') + ' aria-label="Stone: drag it onto the map, or ' + tapWord().toLowerCase() + ' it and then a square"></button></span>';
    for (var t2 = free; t2 < stoneMax(); t2++) tray += '<span class="plate empty" aria-hidden="true"></span>';   // an empty dish: that stone is on the map
    tray += '</span>';
    var ul = undosLeft();   // one Undo button; Reset is gone (a stone you tap lifts off, so clearing two or three is a tap each)
    tray += '<span class="tray-btns"><button class="chip small-chip" id="stUndo"' + (stoneHist.length && ul && !isDone() && !running && !rushOver ? '' : ' disabled') +
      ' aria-label="Undo' + (ul === Infinity ? '' : ', ' + ul + ' left ' + (diff === 'w' ? 'this week' : 'today')) + '"><svg class="uic" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5 3.5 9l4 4M4 9h7.5a4.5 4.5 0 0 1 0 9H9"/></svg>Undo' +
      (ul === Infinity ? '' : '<b class="ucount">' + ul + '</b>') + '</button></span>';
    var fa = document.activeElement, keep = fa && $('tray').contains(fa) ? (fa.id ? '#' + fa.id : '.tstone') : null;
    $('tray').innerHTML = tray;
    if (keep) { var back = $('tray').querySelector(keep + ':not([disabled])') || $('tray').querySelector('.tstone, button:not([disabled])'); if (back) try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); } }   // keyboard focus survives the redraw, without scrolling the page (the fire count stays in view)
    $('trayLbl').textContent = running ? 'The water is running\u2026' : isDone() ? 'This map is done' : armed ? 'Now ' + tapWord().toLowerCase() + ' a square to place the stone'
      : free ? tapWord() + ' a square to place a stone' : tapWord() + ' a stone to pick it up';

    var board = $('board');
    board.classList.toggle('perfect', perfect);
    board.classList.toggle('board-8', P.w >= 8);          // 8x8 maps keep a larger floor so squares stay tappable
    board.classList.toggle('previewing', !!preview && !perfect);
    document.querySelectorAll('[data-diff]').forEach(function (b) { b.setAttribute('aria-pressed', !practice && b.dataset.diff === diff); });
    $('diffBlurb').textContent = practice ? (practice.past ? 'Past day: unlimited tries, nothing scored' : 'Practice: unlimited tries, nothing scored') : DIFF[diff].name + ': ' + blurb(diff);
    var step = isDone() || perfect ? 0 : sel >= 0 ? 3 : armed ? 1 : 2;
    $('pourDock').hidden = (doneLay && !(rush && rush.busy)) || perfect || !!(practice && !practice.rush && practice.won);   // in Rush the button stays put (disabled) between maps, so nothing flickers
    $('pourGo').disabled = !!(rush && rush.busy) || running || !!(practice && practice.rush && !rush);   // Build 140: greyed on a finished Rush map
    $('pourGo').textContent = rush && rush.busy && !rush.endAtSet ? 'Get ready\u2026' : 'Pour';
    var rep = !(practice && practice.rush) && day.pours.some(function (x) { return sameStones(x.s, day.stones); });   // Build 145: these stones were already poured: the button says so by looking off (a tap explains), instead of reading "Pour again" and then refusing
    $('pourGo').classList.toggle('repeat', rep && !$('pourGo').disabled); if (rep) $('pourGo').setAttribute('aria-disabled', 'true'); else $('pourGo').removeAttribute('aria-disabled');   // "again" only while the stones are the ones just poured; move one and it is a new Pour
    var newbie = Object.keys(store.get('hist', {})).length + Object.keys(store.get('hist:b', {})).length + Object.keys(store.get('hist:p', {})).length < 3;
    $('board').classList.toggle('cue', newbie && step === 2 && !day.pours.length && !anim);
    $('tray').classList.toggle('cue', armed);
    var f = P.heights.feat || {};
    var arrowsShown = arrowsHere();
    var lg = '<span class="li"><span class="lg hi"></span>sandy = high</span><span class="li"><span class="lg lo"></span>dark green = low</span>';
    if (arrowsShown) lg += '<span class="li"><span class="lg ar">&#9662;</span>arrow = where water goes</span><span class="li"><span class="lg pit"></span>circle = water stops here</span>';
    var featNew = ((f.rock && f.rock.length) || (f.sink && f.sink.length)) && Math.max(store.get('seenRocks:' + diff, 0), diff === 'w' ? store.get('seenRocks:p', 0) : 0) < 3;   // Build 140: the Weekly map's rocks and holes are Pro's: once Pro has taught them, the Weekly map's key and its reserved rows are Pro's too (it kept two extra key lines for weeks, so its 8x8 map was 24px smaller than Pro's)
    var lvl = practice ? (practice.past ? practice.pd : '') : diff, keyColours = lvl === 'i' || lvl === 'p' || lvl === 'w';   // no arrows on these levels, so the colour key stays (one short line)
    if (f.rock && f.rock.length && (newbie || featNew)) lg += '<span class="li"><span class="lg rkl"></span>rock = blocked</span>';
    if (f.sink && f.sink.length && (newbie || featNew)) lg += '<span class="li"><span class="lg skl"></span>hole = water falls in and stops here</span>';
    if ($('legend')._h !== lg) { $('legend')._h = lg; $('legend').innerHTML = lg; }
    $('legend').hidden = (!newbie && !featNew && !keyColours) || doneLay || !!(practice && !practice.past);   // Rush and Practice: no key line under the board (it pushed Skip and How does this work? off the screen)
    $('howLink').hidden = doneLay || perfect;
    var kr = $('keyRow'); if (kr._p !== P) { kr._p = P; kr.dataset.k = (practice ? !practice.rush : newbie || featNew || keyColours) ? 2 + ((!practice ? diff === 'b' : practice.past ? practice.pd === 'b' : (practice.k || 1) <= PRACTICE_ARROWS) ? 2 : 0) + (f.rock && f.rock.length && (newbie || featNew) ? 1 : 0) + (f.sink && f.sink.length && (newbie || featNew) ? 1 : 0) : 0; }   // Build 139: the most items this map's colour key will hold while it is played (arrows join after the first pour), set once per map, so the phone layout reserves its rows up front and the map never changes size
    var bl = $('bonusLine'), g = practice ? null : bonusFor();
    bl.hidden = !g;
    if (g) { bl.className = 'bonus' + (day.bonusDone ? ' got' : ''); bl.textContent = (day.bonusDone ? '\u2605 Bonus done: ' : '\u2606 Bonus: ') + g.text; }
    renderVs();
    var showStones = view ? view.stones : day.stones;
    var arrowsOn = arrowsHere() && !isDone() && !(practice && practice.won);   // a finished map (a cleared Practice or past day too) shows just the water      // Map 1 shows arrows; Maps 2 and 3: read the numbers
    fullArrows = (!!practice && arrowsHere()) || training();
    var arrSt = (preview && preview.live) || fullArrows ? day.stones : [];   // Build 145: where arrows cover the whole map (training, Practice) they follow the stones you placed, so none points back up the new water
    var dirs = arrowsOn && !perfect ? R.flowDirs(P.heights, W, W, arrSt) : null;   // otherwise arrows = the bare land; stones don't change them
    if (dirs && !fullArrows) {                    // after the first tries, arrows mark only where the water runs before any stone: you work out the detour
      var bare = runPour(P.spring !== undefined ? P.spring : P.pour, []);
      dirs = day.stones.length ? null : Array.prototype.map.call(dirs, function (d, i) { return bare.wet[i] ? d : 0; });   // once a stone is down the old arrows would be wrong, and new ones would give the answer away
    }
    if (dirs && day.pours.length) dirs = Array.prototype.map.call(dirs, function (d) { return d === 16 ? 0 : d; });   // "water stops here" is a guess about the bare land: once water has really run, only its own ring shows where it stopped
    if (dirs) {   // Build 136: on the water's own path, the one arrow is the way core's water really went first (never back up a flat stretch)
      var flow = arrSt.length ? runPour(P.spring !== undefined ? P.spring : P.pour, day.stones) : (bare || runPour(P.spring !== undefined ? P.spring : P.pour, []));
      dirs = Array.prototype.map.call(dirs, function (d, i) { if (!d || d === 16 || !flow.wet[i]) return d; var wv = R.riverOuts(flow, i, W); return wv ? (wv & (wv - 1) ? wv | 64 : wv) : 0; });   // Build 145: where the water stops there is no arrow (it used to point back into the water, so two arrows faced each other); where it really splits, every way it goes
    }
    curDirs = dirs;
    var arOn = false; if (dirs && !perfect) for (var ai = 0; ai < dirs.length; ai++) { if (dirs[ai] && dirs[ai] !== 16 && day.stones.indexOf(ai) < 0 && !(view && view.wet && view.wet[ai])) { arOn = true; break; } }
    $('legend').classList.toggle('noar', !arOn); $('lvRow').classList.toggle('noar', !arOn);
    var lr = $('lvRow'); if (lr && !lr.hidden) lr.setAttribute('aria-label', 'On this map: ' + Array.prototype.filter.call(lr.children, function (x) { return !(arOn ? 0 : x.classList.contains('p-arrow')); }).map(function (x) { return x.textContent; }).join(', '));   // Build 145: a hidden Arrows chip isn't read out either   // Build 141: the key explains arrows only while arrows are on the map (its rows stay reserved, so nothing moves)
    var ps = perfect ? perfectSol || { pour: P.pour, stones: answerOf(P) } : null;   // the answer is worked out only when it is shown
    var still = perfect ? (flipRiver ? null : runPour(ps.pour, ps.stones)) : preview ? null : flipRiver ? null : view;   // the water that stays on the map (not a preview)
    if (perfect) paint(cells, W, still, ps.stones, null, true);   // switching: start dry, the water then flows in
    else if (preview) paint(cells, W, preview, day.stones, preview.peek, false, dirs);
    else if (!anim) paint(cells, W, still, showStones, null, false, dirs);
    if (!anim) { var ends = endsOf(still, W); cells.forEach(function (c, i) { c.classList.toggle('end', ends.indexOf(i) >= 0); }); }   // one ring where the water stops, on every level
    paintFog();   // only the pour on show tints the map: an older pour leaves no trail behind once the stones change
    var hr = {};
    cells.forEach(function (c, i) { var on = hintCells.indexOf(i) >= 0 && !perfect && !isDone(); c.classList.toggle('glow', on); if (on) hr[i] = 'hint'; });   // a hint stays lit until the map ends or its stone is placed
    ringsOn(cells, W, hr);

    var chips = '', b = bestPour(), nx = practice ? null : nextMap(), wonMap = !!b && b.c >= winNeed(P.par), next = '';
    if (!practice && diff === 'w') {
      if (isDone()) next = '<button class="cta big" id="weeklyBoard">See the Weekly map leaderboard</button>' + (!b || b.c < P.par ? '<div class="nextrow one"><button class="cta alt" id="nextAnswer" aria-pressed="false">Show the answer</button></div>' : '');
    } else if (!practice) {
      if (isDone()) {
        var ans = !b || b.c < P.par;   // a missed map offers the answer beside Share
        if (nx && !mapInfo(nx).closed) {
          next = '<button class="cta big" id="nextMap">Next: ' + DIFF[nx].name + '</button>';
          if (ans && !anim && !holdPar) chips += '<button class="chip ghostbtn" id="chipPerfect" aria-pressed="' + perfect + '">' + (perfect ? 'Show my try' : 'Show the answer') + '</button>';
        } else next = '<button class="cta big" id="chipResult">See results</button><div class="nextrow' + (ans ? '' : ' one') + '"><button class="cta alt sharenow" id="nextShare" aria-label="Share your result">' + SHARE_IC + '<span>Share</span></button>' +
          (ans ? '<button class="cta alt" id="nextAnswer" aria-pressed="false">Show the answer</button>' : '') + '</div>';
      }
    }
    var pSettledWon = !!(practice && !practice.rush && (running ? practice.won : wonMap));   // Build 138: a practice map counts as cleared under the map only once its water has stopped
    if (practice && !practice.rush) {
      var pn = practice.past ? ORDER[ORDER.indexOf(practice.pd) + 1] : null;   // a won past-day level leads on to that day's next level
      if (wonMap) next = practice.past ? (pn ? '<button class="cta big" id="nextPastLvl">Next: ' + DIFF[pn].name + '</button>' : '<button class="cta big" id="nextPast">More past days</button>') : '<button class="cta big" id="nextPractice">Next map</button>';   // a won practice map leads straight on; Build 140: the way out (Past days, Today's maps) is the one chip pair under it, never a second pair of the same buttons
      if (!pSettledWon && day.pours.length - (running ? 1 : 0) >= 2) chips += '<button class="chip ghostbtn" id="chipPerfect" aria-pressed="' + perfect + '"' + (running ? ' disabled' : '') + '>' + (perfect ? 'Show my try' : 'Show the answer') + '</button>';   // Build 138: while the water runs the row stays as it was before the pour (greyed), so it never shrinks and grows back
    }
    var beat = Date.now() < celebrateUntil;            // a short moment to enjoy the win before Next slides in
    var nbx = $('nextBox'), nbHide = !next || beat || !!anim || holdPar;   // nothing gives the result away while the water runs
    if (nbx._html !== next) { nbx._html = next; nbx.innerHTML = next; nbx._shown = false; }   // the same buttons stay put: re-drawing them made them flash
    nbx.hidden = nbHide;
    var na = $('nextAnswer'); if (na) { na.textContent = perfect ? 'Show my try' : 'Show the answer'; na.setAttribute('aria-pressed', perfect); }   // the label changes in place, so the buttons never redraw
    if (beat) setTimeout(render, celebrateUntil - Date.now() + 20);
    else if (next && !nbHide && !nbx._shown) { nbx._shown = true; nbx.classList.remove('slidein'); void nbx.offsetWidth; nbx.classList.add('slidein');
      var ae = document.activeElement, fb = nbx.querySelector('button');   // keyboard users land on the next step, not past it
      if (fb && !document.querySelector('dialog[open]') && (!ae || ae === document.body || !ae.offsetParent || ae.closest('#pourDock, .ctl-bot'))) try { fb.focus({ preventScroll: true }); } catch (e) {} }
    $('board').classList.toggle('wonglow', beat);
    var hd = practice && practice.past ? practice.pd : diff;   // a past day keeps its level's one hint
    var hb = $('chipHint'), showHint = !!((!practice || practice.past) && DIFF[hd] && DIFF[hd].hints), hintOn = !!((!practice && !isDone() || practice && practice.past && !wonMap));
    hb.hidden = !showHint; $('pourDock').classList.toggle('withhint', showHint);   // Hint sits beside Pour, next to the stones and Undo, so it never scrolls away; it stays in place (greyed) when it can't be used, so nothing beside it jumps
    if (showHint) {
      var left = Math.max(0, DIFF[hd].hints - (day.hints || 0)), hbh = HINT_IC + '<span>Hint</span><b class="ucount">' + left + '</b>';
      hb.disabled = !left || !!anim || holdPar || !hintOn;   // Build 137: also greyed in the instant before the water starts
      if (hb._h !== hbh) { hb._h = hbh; hb.innerHTML = hbh; }
      hb.setAttribute('aria-label', 'Hint, ' + left + ' left' + (!practice && !(day.hints) ? '. It halves the drops this map earns' : ''));
    }
    var cOff = running ? ' disabled' : '';   // greyed while the water runs: leaving mid-pour would lose a clear before it counts
    if (practice && !practice.rush && !pSettledWon) chips += (practice.past ? '<button class="chip" id="chipPast"' + cOff + '>Past days</button>' : '<button class="chip" id="chipNewPractice"' + cOff + '>Skip this map</button>') + '<button class="chip" id="chipDaily"' + cOff + '>Today\u2019s maps</button>';
    else if (practice && !practice.rush) chips += (practice.past ? (pn ? '<button class="chip" id="chipPast">Past days</button>' : '') : '') + '<button class="chip" id="chipDaily">Today\u2019s maps</button>';   // Build 140: a cleared map keeps one way out under Next: Practice drops Skip (Next map does its job) and a past day's last level drops Past days (More past days above is it); the chip row keeps its height, so the map never moves

    if (practice && practice.rush) chips = '<button class="chip" id="chipRushSkip"' + (rush && !rush.busy && !anim && rush.endAtSet ? '' : ' disabled') + '>Skip this map (\u22125s)</button>';   // stuck on a map? swap it for a little time (always in place, greyed between maps, so the board never shifts)
    $('chips').innerHTML = chips;
    hint();
    renderSide(); renderMood();
  }

  function proSoon() { var d = new Date(Date.parse(R.PRO_FROM + 'T12:00:00')); return 'From ' + d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ', Pro gets ' + R.PRO.stones + ' stones and ' + R.PRO.flowers + ' fires'; }   // one wording everywhere
  var TAP = (window.matchMedia && (matchMedia('(pointer: coarse)').matches || matchMedia('(any-pointer: coarse)').matches || matchMedia('(hover: none)').matches)) || 'ontouchstart' in window || (navigator.maxTouchPoints > 0 && !(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches)) ? 'Tap' : 'Click';   // phones (coarse pointer, no hover, or touch only) say Tap; a mouse says Click
  function tapWord() { return TAP; }   // decided once, so every screen uses the same word
  function tapWords(t) { return TAP === 'Tap' ? t : String(t).replace(/\b([Tt])ap\b/g, function (m, c) { return c === 'T' ? 'Click' : 'click'; }); }
  if (TAP !== 'Tap') ['dlgHelp', 'learnTray', 'dlgLearn'].forEach(function (id) {   // the written help says Click with a mouse, like the live tutorial lines
    var el = document.getElementById(id); if (!el) return;
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n; while ((n = w.nextNode())) if (/\b[Tt]ap\b/.test(n.nodeValue)) n.nodeValue = tapWords(n.nodeValue);
    el.querySelectorAll('[aria-label]').forEach(function (x) { x.setAttribute('aria-label', tapWords(x.getAttribute('aria-label'))); });
  });
  if (TAP !== 'Tap' && $('holdTip')) $('holdTip').textContent = 'Click and hold';   // a mouse holds the button down the same way
  var pourNote = '';   // what the last pour did, kept on screen until a stone moves
  function hint(msg) {
    if (!msg && anim && !anim.quiet) return;   // the water is running: the message line shows the fires going out, not the result
    var t = msg;
    if (!t && pourNote && !perfect && !isDone() && !(practice && practice.won)) t = pourNote;
    if (!t) {
      var sm = stoneMax(), placed = day.stones.length;
      if (perfect) t = 'This is the answer: every fire goes out. ' + tapWord() + ' the map to go back to your try.';
      else if (practice && !practice.rush && practice.won) {   // a won practice map stays won: no "press Pour" nudges
        var pw = practice.past ? '<span class="winline"><b>All fires out!</b><small>' + DIFF[practice.pd].name + ' #' + P.number + ' cleared in ' + day.pours.length + (day.pours.length === 1 ? ' try' : ' tries') + ' (that day allowed ' + triesFor(practice.pd, practice.past) + ').</small></span>'
          : '<span class="winline"><b>All fires out!</b><small>Practice maps cleared: ' + store.get('practiceWins', 0) + '. Your next map is ready.</small></span>';
        if ($('hint').innerHTML !== pw) $('hint').innerHTML = pw;
        return;
      }
      else if (isDone() && bestPour() && bestPour().c >= P.par) {
        var wl = '<span class="winline"><b>All fires out!</b><small>' + winLine(day.pours.length) + '</small></span>';
        if ($('hint').innerHTML !== wl) $('hint').innerHTML = wl;
        return;
      }
      else if (isDone()) t = bestPour().c >= P.par ? 'Every fire is out!' : 'Out of tries on this map.';
      else if (practice && practice.rush && !rush) t = 'Time\u2019s up! This run is over.';   // Build 140: the frozen map behind Rush's results
      else if (practice && practice.rush && !day.pours.length && !placed && rush && rush.last) t = rush.last + (rush.maps ? ' Next map!' : '');
      else if (!day.pours.length && !placed) t = ((practice ? practice.past && practice.pd !== 'b' : diff !== 'b') ? 'No arrows here. Sandy squares are high, dark green ones low. Place your stones, then Pour.' : 'Water rolls downhill. Place stones to turn it towards every fire.');
      else if (day.pours.some(function (x) { return sameStones(x.s, day.stones); })) t = 'You already tried these stones. Move one, then Pour.';   // Undo can land on a layout already poured
      else if (placed < sm) t = (sm - placed === 1 && sm > 1 ? 'One stone left to place, or Pour now.' : (placed ? 'Pour to test your stones' : 'Place your stones, then Pour') + (practice ? '.' : ' (it uses a try).'));
      else t = 'All stones placed. Now Pour!';
    }
    var el = $('hint');
    if (el.textContent !== t) { el.textContent = t; el.classList.remove('fadein'); void el.offsetWidth; el.classList.add('fadein'); }
  }
  function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); setTimeout(function () { el.classList.remove('bump'); }, 360); }   // the class comes off again: .bump's inline-block would otherwise stay and knock a flex row (the stone tray) out of line

  /* River lens: tap a wet square of the river on the board to see why water went there. */
  var lensText = '';
  function lensFor(i) {
    var r = view;
    if (!r || !r.wet[i] || anim) return '';
    if (i === r.pour) return 'Drip: the water starts here (height ' + P.heights[i] + ').';
    var from = [], m = r.inc[i];
    [[1, 'above', -W], [2, 'below', W], [4, 'the left', -1], [8, 'the right', 1]].forEach(function (d) {
      if (m & d[0]) from.push(d[1] + ' (' + P.heights[i + d[2]] + ' \u2192 ' + P.heights[i] + ')');
    });
    return 'Water came from ' + from.join(' and ') + (from.length > 1 ? ': two streams met here.' : '.');
  }

  /* Friendly, spoiler-free coaching after each pour. */
  function tipFor(r) {                                  // one short line: what went wrong, where to look
    if (r.count >= P.par) return 'Every fire is out!';
    var plain = R.simulate(P.heights, W, W, r.pour, []);
    var dryNear = P.flowers.filter(function (f) { return !r.wet[f]; });
    if (r.stones.length && plain.wet.every(function (v, k) { return v === r.wet[k]; })) return 'The water missed your stone' + (r.stones.length > 1 ? 's' : '') + '. Put one in its path.';
    if (!r.stones.length) return 'Put a stone in the water’s path.';
    var before = R.wateredCount(plain, P.flowers), now = R.wateredCount(r, P.flowers);
    if (now < before) return 'That turned it away from a fire. Try another square.';
    if (now > before && r.stones.length < stoneMax()) return stoneMax() - r.stones.length === 1 ? 'Closer! One more stone to place.' : 'Closer! ' + (stoneMax() - r.stones.length) + ' more stones to place.';
    if (dryNear.length) {
      var f0 = dryNear[0], fx = f0 % W, fy = f0 / W | 0, third = function (v) { return v < W / 3 ? 0 : v < 2 * W / 3 ? 1 : 2; };
      var where = (['top', 'middle', 'bottom'][third(fy)] + ' ' + ['left', '', 'right'][third(fx)]).trim().replace('middle ', '').replace(/^middle$/, 'middle');
      return 'A fire ' + (where === 'middle' ? 'in the middle' : (/^(left|right)$/.test(where) ? 'on the ' : 'at the ') + where) + ' is still burning.';
    }
    return 'Try moving a stone.';
  }


  /* ---------- animation ---------- */
  function animate(river, done, opt) {
    opt = opt || {};
    var keepHold = holdPar; stopAnim(); holdPar = keepHold;   // Build 136: a pour's result stays held (tries, fire count, Next) until its water has finished, even if the board redraws meanwhile
    var shown = new Uint8Array(W * W), step = 0;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    anim = { done: done, timer: 0, river: river, quiet: !!opt.quiet };
    var count = 0, hintEl = $('hint');
    hintEl.setAttribute('aria-live', 'off');   // screen readers hear the result, not every step of the water
    cells.forEach(function (c) { c.classList.remove('end'); });
    var stepMs = reduce || settings.anim === 'off' ? 0 : settings.anim === 'fast' ? 40 : Math.max(55, Math.min(STEP_MS, 2400 / river.steps.length));   // a long river runs faster, so a pour never drags past ~2.5 s
    if (stepMs) flowSound(river.steps.length, stepMs); else if (settings.sound) sfx('pour');
    var t0 = performance.now();   // each step is timed from the start, like the sound, so the water and its bubbles never drift apart
    function tick() {
      for (var a = 0; a < shown.length; a++) if (shown[a] === 2) shown[a] = 1;   // Build 138: last step's water has now flowed into its squares (the river line takes one step to grow in), so its fires go out now
      if (step >= river.steps.length) {
        if (!opt.quiet && P.flowers.filter(function (f) { return shown[f]; }).length > (anim.got || 0)) { buzz(30); sfx('fizz'); }   // the last fire's hiss, as the water reaches it
        finishAnim(); return;
      }
      var cur = river.steps[step++];
      cur.forEach(function (i) { shown[i] = 2; cells[i].classList.add('pop'); count++; });
      paint(cells, W, river, river.stones, shown, !!opt.ghost, curDirs);
      if (opt.quiet) { anim.timer = setTimeout(tick, stepMs ? Math.max(0, t0 + step * stepMs - performance.now()) : 0); return; }   // answer / my try: just the water, the counters stay as they are
      hintEl.classList.add('count');
      var got = 0; P.flowers.forEach(function (f) { if (shown[f] === 1) got++; });   // Build 138: a fire counts only once the water has really reached it, never while the river is still growing towards it
      var won = got >= P.par, fl = '';
      P.flowers.forEach(function (f, n) { fl += n < got ? '<i class="on out">' + OUT_ICON + '</i>' : '<i class="lit">' + FIRE_ICON + '</i>'; });   // Build 140: a fire still burning is a lit flame; one put out turns into a drop (a lit flame used to mean "out", which read backwards)   // Build 139: the pips fill from the left, one for each fire as it goes out (they used to follow the fires' places on the map, so in Rush they lit right to left)
      var tryLbl = opt.label || 'Your try';   // Build 139: the live count always says whose it is, on every pour (it showed only from the second try, and only above the count)
      var liveN = got, liveH = '<small class="bestlbl">' + tryLbl + '</small>' + parHtml(liveN);   // Build 138: while the water runs the count is this pour's alone (it used to start at your best, so it read 3 of 4 with one fire wet); your best comes back, labelled, when the water stops
      if (!(practice && practice.rush) && anim.parN !== liveH) { anim.parN = liveH; $('par').innerHTML = liveH; if (step > 1 && got > (anim.got || 0)) bump($('par')); }   // Build 136: the count goes up as each fire goes out, never ahead of the water
      hintEl.innerHTML = '<span class="flowlive"><small class="trylbl">' + tryLbl + '</small><span class="flowrow" role="img" aria-label="' + tryLbl + ': ' + got + ' of ' + P.flowers.length + ' fires out">' + fl + '</span></span>';
      if (got > (anim.got || 0)) { anim.got = got; buzz(30); sfx('fizz'); }   // the hiss lands on the same frame the fire goes out; the win chord waits for the map's celebration
      anim.timer = setTimeout(tick, stepMs ? Math.max(0, t0 + step * stepMs - performance.now()) : 0);
    }
    tick();
  }
  /* Show the answer / Show my try: the water flows in again, step by step, instead of the board jumping */
  function flipAnswer(to) {
    stopAnim(); clearSel(); perfectSol = null;
    perfect = to === undefined ? !perfect : to;
    var river = null;
    if (perfect) river = runPour(P.pour, answerOf(P)); else river = view;
    flipRiver = river;
    render();
    flipRiver = null;
    if (river && river.steps && river.steps.length) animate(river, null, { ghost: perfect, quiet: true });
  }
  function stopAnim() { holdPar = false; if (anim) { clearTimeout(anim.timer); if (anim.timer && anim.river) stopFlow(); anim = null; } $('hint').classList.remove('count'); $('hint').setAttribute('aria-live', 'polite'); cells.forEach(function (c) { c.classList.remove('pop'); }); }
  function finishAnim() {
    if (!anim) return;
    var cb = anim.done, river = anim.river;
    if (cb && river.count >= P.par && !practice) celebrateUntil = Date.now() + 1650;   // Next waits until the win moment has played
    stopAnim(); holdPar = false; $('hint').classList.remove('count'); $('hint').setAttribute('aria-live', 'polite'); render();
    document.querySelectorAll('.board .river .sheen line').forEach(function (l) { if (l._len) shine(l, l._len); });   // the poured water settles: its shine slows to the steady flow, all in step
    endsOf(river, W).forEach(function (i) { if (cells[i]) splash(cells[i]); });   // render() above put the ring where the water stopped
    if (cb && river.count >= P.par && !practice) {
      var b = $('board'); b.classList.remove('celebrate'); void b.offsetWidth; b.classList.add('celebrate');
      if (b.getBoundingClientRect().top < 0) toTop(true);   // a win on a short phone, scrolled down to Pour: the board and the header come back into view
      chime();
    } else if (cb && practice && !practice.rush && river.count >= P.par) chime(true);
    else if (cb && !(practice && practice.rush) && !settings.calm) sfx('short');   // fell short: a soft cue, so a miss is heard as well as seen
    if (cb) cb();
  }

  /* ---------- Fun: splashes, Drip's mood ---------- */
  function splash(cell) {
    if (settings.calm || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    for (var k = 0; k < 7; k++) {
      var d = document.createElement('i'); d.className = 'drop';
      var a = (k / 7) * Math.PI * 2 + Math.random() * .6, dist = 22 + Math.random() * 18;
      d.style.setProperty('--dx', (Math.cos(a) * dist).toFixed(1) + 'px'); d.style.setProperty('--dy', (Math.sin(a) * dist - 10).toFixed(1) + 'px');
      cell.appendChild(d);
      setTimeout(function (x) { return function () { x.remove(); }; }(d), 700);
    }
  }
  /* Drip (the water drop at the start) smiles when your river wins and beams when it's perfect */
  function renderMood() {
    var b = $('board'); if (!b || !P) return;
    var ps = day && day.pours ? (holdPar ? day.pours.slice(0, -1) : day.pours) : [];   // Build 136: Drip doesn't give the result away while the water is still running
    var best = ps.reduce(function (m, x) { return Math.max(m, x.c); }, -1), need = winNeed(P.par);
    b.classList.toggle('joy', best >= P.par);
    b.classList.toggle('happy', best >= need && best < P.par);
    b.classList.toggle('meh', best >= 0 && best < need);
  }

  /* ---------- River Rush: 90 seconds, as many rivers as you can ---------- */
  var rush = null, RUSH_MS = 90000, splashOn = false, rushFrom = null;
  function startRush() {
    if (!(practice && practice.rush)) rushFrom = practice ? (practice.past ? { past: practice.past, pd: practice.pd } : { practice: 1 }) : { weekly: diff === 'w' };   // Build 139: where you were before Rush, to go back to when its results close
    mapAsk++;
    pauseMapClock();
    document.querySelectorAll('dialog[open]').forEach(closeDlg);
    if (rush) stopRush();
    rush = { score: 0, maps: 0, perfects: 0, combo: 0, bestCombo: 0, bonus: 0, endAt: Date.now() + RUSH_MS, left: RUSH_MS, busy: true, timer: 0, last: 'Put out every fire you can. One pour per map.' };   // the full rules were on the start sheet: one short line here, so the board and Skip stay on screen
    $('rushBar').hidden = false; $('rushFill').style.width = '100%';
    rushMap(); rush.busy = true; render();   // Pour shows "Get ready" until Go
    $('par').innerHTML = rushTop(90, 0);
    var n = 3, reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var me = rush;   // this run's countdown: a newer run cancels it
    var go = function () { if (rush !== me) return; rush.busy = false; rush.endAtSet = true; rush.endAt = Date.now() + RUSH_MS; rush.mapAt = Date.now(); rush.timer = setInterval(rushTick, 100); render(); };
    if (reduce) { countBeat('Go!', true); go(); return; }
    (function count() {
      if (rush !== me) return;
      if (document.hidden || document.querySelector('dialog[open]:not(.closing)')) { setTimeout(count, 250); return; }   // the countdown waits while a sheet is open
      countBeat(n ? String(n) : 'Go!', !n);
      if (settings.sound) tone(n ? 523 : 1047, 0, 0.18, 0.06);
      if (n-- > 0) setTimeout(count, 700); else setTimeout(go, 250);
    })();
  }
  /* Before a run: a short start sheet with the rules and a Start button, so the countdown never starts before you're ready */
  function askRush() {
    var rb = store.get('rushBest', 0);
    $('rushGoBest').textContent = rb ? 'Your best: ' + rb + ' points.' : '';
    $('rushGoBest').hidden = !rb;
    pushDlg('dlgRushGo');   // from the Play sheet it slides in over it, with a Back to Play
  }
  $('rushGo').addEventListener('click', function () { if (rush) { guardRush(startRush); return; } closeDlg($('dlgRushGo')); startRush(); });
  /* Build 135: nothing ends a running Rush without asking. The ask is a sheet, so the clock stays paused while you decide. */
  var rushAfter = null;
  function guardRush(go) {
    if (!rush) { go(); return; }
    rushAfter = go;
    $('rushEndLine').textContent = 'The clock is paused at ' + Math.ceil(rush.left / 1000) + (Math.ceil(rush.left / 1000) === 1 ? ' second, with ' : ' seconds, with ') + rush.score + (rush.score === 1 ? ' point.' : ' points.');
    pushDlg('dlgRushEnd');
  }
  $('rushEndYes').addEventListener('click', function () { var go = rushAfter; rushAfter = null; closeDlg($('dlgRushEnd')); if (go) go(); });
  $('dlgRushEnd').addEventListener('close', function () { rushAfter = null; });
  function rushMap() {
    var st = rushStep(rush.maps), n = rush.nextSeed || ((Math.random() * 1e9) | 0);
    practice = { n: n, size: st[0], rush: true };
    P = takeMap('ru:' + n + ':' + st[0] + ':' + st[1], n, st[0], st[1]); W = P.w; missNote = 0;
    rush.nextSeed = (Math.random() * 1e9) | 0;
    var bd = $('board'); bd.classList.remove('enter'); void bd.offsetWidth; bd.classList.add('enter');   // the next map slides in
    var nx = rushStep(rush.maps + 1); premake('ru:' + rush.nextSeed + ':' + nx[0] + ':' + nx[1], rush.nextSeed, nx[0], nx[1]);   // the next map is ready before you need it
    day = { pours: [], stones: [] };
    rush.busy = false; rush.mapAt = Date.now(); rush.pourAt = 0;
    if (rush.endAtSet) rush.endAt = Date.now() + rush.left;   // the clock starts again from where it was held
    startBoard();
  }
  function rushStep(m) { return m < 3 ? [5, 0] : m < 8 ? [7, 1] : m < 15 ? [7, 2] : m < 22 ? [8, 3] : [8, 4]; }   // Rush gets harder as the run goes on
  function rushTick() {
    if (!rush) return;
    var held = document.hidden || rush.pausedAt || document.querySelector('dialog[open]:not(.closing)');   // pause while the app is in the background or a sheet is open
    var pouring = !!anim || rush.busy;   // Build 136: the clock also waits while the water runs and the next map slides in: only thinking time counts
    if (held || pouring) rush.endAt = Date.now() + rush.left;
    else rush.left = Math.max(0, rush.endAt - Date.now());
    if (held) return;
    var s = Math.ceil(rush.left / 1000);
    if (s <= 10 && s > 0 && s !== rush.lastBeat && rush.endAtSet) { rush.lastBeat = s; if (settings.sound) tone(s <= 3 ? 988 : 784, 0, 0.07, 0.035); }   // the last ten seconds tick
    $('par').innerHTML = rushTop(s, rush.score);
    var f = $('rushFill'); f.style.width = (rush.left / RUSH_MS * 100).toFixed(1) + '%'; f.classList.toggle('low', rush.left < 10000);
    if (rush.left <= 0 && !pouring) endRush();
  }
  function rushScored(r) {
    if (!rush) return;   // the run already ended (a pour that lands after Rush was left)
    // 10 points a flower; watering every fire doubles it, adds time and builds a combo
    var perfectRiver = r.count >= P.par;
    rush.maps++;
    rush.combo = perfectRiver && r.stones.length ? rush.combo + 1 : 0; rush.bestCombo = Math.max(rush.bestCombo, rush.combo);
    var add = perfectRiver && rush.bonus < 30 ? 2 : 0;   // a small time bonus, at most 30 s a run, so Rush stays a race
    rush.bonus += add;
    var took = (rush.pourAt || Date.now()) - (rush.mapAt || Date.now()), quick = perfectRiver && r.stones.length && took < 8000 ? Math.max(1, Math.round((8000 - took) / 1000)) * 5 : 0;   // a fast clear earns a little extra
    var pts = !r.stones.length ? 0 : r.count * 10 * (perfectRiver ? 2 : 1) + (rush.combo > 1 ? rush.combo * 10 : 0) + quick;   // wins in a row pay off; a pour with no stones scores nothing
    rush.score += pts;
    if (perfectRiver) rush.perfects++;
    var empty = !r.stones.length;   // pouring with no stones isn't a free skip: it costs 3 seconds
    rush.left = Math.max(0, rush.left + add * 1000 - (empty ? 3000 : 0)); rush.endAt = Date.now() + rush.left;   // the clock is held while the water runs, so the change goes on the time that is left
    if (empty) timeFloat('\u22123s', 'loss');   // a change to the clock shows beside the clock; points show on the map
    else floatText(pts ? '+' + pts : 'Miss', perfectRiver ? 'gold' : r.count ? 'blue' : 'miss');
    if (add) timeFloat('+' + add + 's', 'gain');
    if (rush.combo > 1) setTimeout(function () { floatText('Combo \u00D7' + rush.combo + '!', 'combo'); }, 260);
    else if (quick) setTimeout(function () { floatText('Quick! +' + quick, 'combo'); }, 260);
    rush.last = 'Last map: ' + r.count + ' of ' + P.par + ' fires.';   // Build 138: the combo is on its own pill above the map, so the lines here don't repeat it
    setTimeout(function () { if (rush) hint(perfectRiver ? 'Every fire out! Double points.' : r.count + ' of ' + P.par + ' fires out. Next map!'); }, 0);
    if (perfectRiver) buzz([30, 40, 30]);
    rush.busy = true;
    render(); rushTick();
    var run = rush; setTimeout(function () { if (rush !== run) return; if (rush.left <= 0) endRush(); else rushMap(); }, perfectRiver ? 1100 : 1400);   // time to see where the water went; a new run started meanwhile keeps its own map
  }
  var CLOCK_SVG = '<svg class="clk" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 9v4l2.5 2M10 2h4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  function rushTop(s, pts) { return '<span class="rtop' + (s <= 10 ? ' hurry' : '') + '">' + CLOCK_SVG + '<b class="tnum">' + (s / 60 | 0) + ':' + ('0' + s % 60).slice(-2) + '</b><span class="rsep">\u00B7</span><b class="tnum">' + pts + '</b> pts</span>'; }   // Build 138: the combo shows once, as the "combo \u00D72" pill on the row below (it was also a \u00D72 badge here)
  function countBeat(t, last) {   // the Rush countdown: a big number over a soft scrim
    var bd = $('board'), el = bd.querySelector('.rcount');
    if (!el) { el = document.createElement('div'); el.className = 'rcount'; el.setAttribute('aria-hidden', 'true'); bd.appendChild(el); }
    el.innerHTML = '<b class="' + (last ? 'go' : '') + '">' + t + '</b>';   // each beat pops in and fades before the next
    if (last) setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 200); }, 380);
  }
  /* Build 136: the score counts up in well under a second on plain timers (no animation frames, which a browser can hold
     back until the next tap), and lands on the final number however the timers run */
  function countUp(el, to) {
    clearTimeout(el._cu); to = +to || 0;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!to || reduce || settings.calm) { el.textContent = to; return; }
    var t0 = Date.now(), dur = Math.min(700, 250 + to * 3);
    (function step() {
      var k = Math.max(0, Math.min(1, (Date.now() - t0) / dur));
      el.textContent = k >= 1 ? to : Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) el._cu = setTimeout(step, 32);
    })();
  }
  function floatText(t, cls) {
    var el = document.createElement('div'); el.className = 'floaty ' + (cls || ''); el.textContent = t;
    $('board').appendChild(el); setTimeout(function () { el.remove(); }, 1100);
  }
  function timeFloat(t, cls) {   // Rush: -5s (skip), -3s (a pour with no stone) and +2s (every fire out) rise from the clock, never over the map
    var row = document.querySelector('.ctl-top .status'), clk = $('par').querySelector('.rtop .tnum');
    if (!row || !clk) return;
    var rr = row.getBoundingClientRect(), cr = clk.getBoundingClientRect(), k = zk(), el = document.createElement('span');
    el.className = 'tfloat ' + (cls || ''); el.textContent = t; el.setAttribute('aria-hidden', 'true');
    el.style.left = Math.round((cr.left + cr.width / 2 - rr.left) / k) + 'px'; el.style.top = Math.round((cr.top - rr.top) / k) + 'px';
    row.appendChild(el); setTimeout(function () { el.remove(); }, 1200);
  }
  function stopRush() {
    if (!rush) return;
    clearInterval(rush.timer); rush = null; $('rushBar').hidden = true;
  }
  function leaveRush() {   // switching to another mode mid-run keeps the score instead of dropping it
    if (!rush) return;
    var sc = rush.score, mp = rush.maps; stopRush();
    if (!mp) return;
    var best = store.get('rushBest', 0); store.set('rushLast', sc); store.set('rushRuns', store.get('rushRuns', 0) + 1);
    if (sc > best) store.set('rushBest', sc);
    toast('Rush ended: ' + sc + (sc === 1 ? ' point' : ' points') + (sc > best && best ? '. New best!' : sc && sc === best ? '. You tied your best!' : '.'));
  }
  /* Build 139: closing Rush's results goes back to where you were before the run (it used to jump to today's Pro map with
     a plain cross-fade, which showed both boards and the old map's number badges at once). The change uses the level
     switch's wave, where the old board goes at once, and Rush's own marks on the board are cleared first. */
  function backFromRush() {
    var f = rushFrom || {}; rushFrom = null;
    $('board').querySelectorAll('.floaty, .rcount, .winban, .bghost').forEach(function (el) { el.remove(); });
    document.querySelectorAll('.tfloat').forEach(function (el) { el.remove(); });
    modeFx = -1;
    if (f.past) loadPast(f.past, f.pd);
    else if (f.practice) loadPractice(undefined, true);
    else if (f.weekly) loadWeekly();
    else goToday(diff !== 'w');   // the daily level you were on (not the first open one)
  }
  function endRush() {
    if (!rush) return;
    var res = rush; stopRush();
    stopAnim(); clearSel(); armed = false; stoneHist = []; day.stones = []; view = null; render(); $('par').innerHTML = rushTop(0, res.score);   // Build 140: the map behind the results is frozen at 0:00: no stones on it and Pour greyed until you leave the sheet
    var best = store.get('rushBest', 0), isBest = res.score > best; store.set('rushLast', res.score);
    if (isBest) store.set('rushBest', res.score);
    store.set('rushRuns', store.get('rushRuns', 0) + 1);
    $('rushShare').hidden = !res.score;   // nothing to share at 0 points
    countUp($('rushScore'), res.score); $('rushMaps').textContent = res.maps; $('rushMapsW').textContent = res.maps === 1 ? 'map' : 'maps'; $('rushPerf').textContent = res.perfects; $('rushCombo').textContent = res.bestCombo;
    var tied = !isBest && best > 0 && res.score === best;   // Build 137: matching your best gets its own line
    $('rushTitle').textContent = isBest && best ? 'New best!' : tied ? 'You tied your best!' : 'Time’s up!';
    $('rushLine').textContent = res.maps === 0 ? 'Place a stone, then Pour. Each fire you put out scores.' :
      res.score === 0 ? 'No fires out this time. Put a stone in the water\u2019s path before you pour.' :
      res.score >= 1400 ? 'Incredible run! You\u2019re a fire chief.' : res.score >= 900 ? 'Great run! Drip is impressed.' : res.score >= 400 ? 'Nice run! Clears in a row build a combo.' : res.perfects ? 'Good start! Clear maps faster to fit more in and build a bigger combo.' : 'Good start! Putting out every fire doubles the points and adds time.';
    $('rushBestLine').textContent = isBest ? (best ? 'You beat your old best of ' + best + '.' : 'That’s your first score. Can you beat it?') : tied ? 'You tied your best of ' + best + '. One more fire beats it.' : best ? 'Your best: ' + best + '.' : 'Put out one fire to set your first score.';
    var hv = store.get('badges', {}), got = [];
    [['rush100', res.score >= 600], ['rush200', res.score >= 1200], ['combo5', res.bestCombo >= 5]].forEach(function (x) { if (x[1] && !hv[x[0]]) { hv[x[0]] = todayKey(); got.push(x[0]); } });
    store.set('badges', hv);
    openDlg('dlgRush');   // Build 138: the last Rush map stays behind the results (it used to jump to today's Pro map); today's maps come when you choose (see syncDlg)
    if (isBest && res.score > 0) confetti(true);
    if (got.length) setTimeout(function () { badgeToast(got); }, 600);
    renderSide();
  }

  /* A different line for each win, so the moment never feels canned (fixed per map, so it doesn't flicker). */
  var WIN_FIRST = ['First try. Nicely done.', 'Spotted it straight away.', 'One pour, every fire out.', 'Clean first try.', 'Read that map perfectly.'];
  function winLine(n) {
    var left = maxPours() - n, seed = 0, id = (practice ? 'pr' + (practice.n || 0) : key) + diff;
    for (var i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) >>> 0;
    if (day && day.hints) return (n === 1 ? 'Cleared on your first try' : left === 0 ? 'Cleared on your last try' : 'Cleared in ' + n + ' tries') + ', with a hint.';   // a hint is part of the story, never hidden
    if (n === 1) return WIN_FIRST[seed % WIN_FIRST.length];
    if (left === 0) return 'Cleared on your last try!';
    if (n === 2) return ['Second try. Good read.', 'Got it on the second try.', 'Two tries. Well worked out.'][seed % 3];
    return 'Worked it out in ' + n + ' tries.';
  }

  /* ---------- Today panel (beside the map on laptops and desktops) ---------- */
  var sideBoardAt = 0;
  function renderSide() {
    var side = $('side');
    if (!side || getComputedStyle(side).display === 'none') return;
    $('sdTopTitle').textContent = 'Today\u2019s best players';
    if (Date.now() - sideBoardAt > 20000) { sideBoardAt = Date.now(); loadSideBoard(); }
  }
  function loadSideBoard() {
    var a = acct();
    api('board?diff=t&date=' + todayKey() + (a ? '&uid=' + a.uid : '')).then(function (j) {
      if (!j || !j.ok) throw 0;
      $('sdTop').innerHTML = j.top.length ? j.top.slice(0, 10).map(function (r) {
        return '<li class="' + (r.me ? 'me' : '') + '"><span class="lbn">' + numHtml(r.rank) + '</span><span class="lbname">' + esc(lbName(r)) + (r.me ? ' (you)' : '') + '</span>' + lbScore(r) + '</li>';
      }).join('') : '<li class="sd-empty">Nobody has played yet today. The top spot is yours!</li>';
      if (j.top.length) $('sdTop').insertAdjacentHTML('beforeend', '<li class="sd-empty">Most fires out first, then fewest tries.</li>');
    }).catch(function () { $('sdTop').innerHTML = '<li class="sd-empty">Can\u2019t reach the leaderboard right now. Your scores are saved on this device.</li>'; });
  }
  function tickSide() {
    if (document.hidden) return;                     // nothing to update while the app is off screen
    var s = Math.max(0, (R.nextLocalMidnight() - Date.now()) / 1000 | 0), pad = function (v) { return (v < 10 ? '0' : '') + v; };
    var c = $('sdCount'); if (c) c.textContent = pad(s / 3600 | 0) + ':' + pad(s % 3600 / 60 | 0) + ':' + pad(s % 60);
  }
  setInterval(tickSide, 1000); setTimeout(tickSide, 0);
  window.addEventListener('resize', function () { renderSide(); sizeBoard(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(sizeBoard, 0); });   // text heights settle once the font is in
  /* Bigger maps (desktop) get bigger numbers and arrows. The map's width itself is set in style.css alone: on phones it is
     always the full width less a slim margin, in every state (playing, won, a new map), and if the controls under it
     don't fit the page scrolls (the stone tray is never cut off). Measured at most once a frame. */
  var sizeRaf = 0;
  function sizeBoard() { if (!sizeRaf) sizeRaf = requestAnimationFrame(function () { sizeRaf = 0; sizeNow(); }); }
  function sizeNow() {
    var b = $('board');
    if (!b || !W) return;
    if (b.style.width) b.style.width = '';   // an inline width from an older build never sticks
    var kk = Math.max(1, Math.min(2.2, b.clientWidth / W / 58)).toFixed(2);
    if (b.style.getPropertyValue('--k') !== kk) b.style.setProperty('--k', kk);
  }

  /* ---------- input ---------- */
  function onCell(i) {
    if (rush && rush.busy) return;
    if (practice && practice.rush && !rush) return;   // Build 140: a finished Rush map behind its results takes no stones
    if (anim) { finishAnim(); return; }
    if (perfect) { flipAnswer(false); return; }
    if (isDone()) { var ts = !practice && diff !== 'w' ? trailState(key) : null; toast(practice ? 'This map is done.' : diff === 'w' ? 'The Weekly map is done. A new one comes on Monday.' : ts && ts.state === 'playing' && ts.at !== diff ? 'This map is done. ' + DIFF[ts.at].name + ' is next: pick it from the level button at the top.' : 'Today\u2019s maps are done. ' + tapWord() + ' the level button at the top for Rush or Practice.'); return; }
    var at = day.stones.indexOf(i);
    if (i === P.spring) { toast('That\u2019s Drip: the water starts here. Place your stones, then ' + tapWord().toLowerCase() + ' Pour.'); return; }   // a tap never uses a try
    if (isRock(i)) { toast('That\u2019s a rock: water can\u2019t pass it, and stones can\u2019t go on it.'); return; }
    if (P.flowers && P.flowers.indexOf(i) >= 0) { toast('Keep the fires clear: the water has to reach them.'); return; }
    if (at >= 0) {
      liftOff(i); pushStones(); day.stones.splice(at, 1); armed = false; view = null; buzz(8); sfx('lift'); save(); render();
      return;
    }
    if (day.stones.length >= stoneMax()) { toast(stoneMax() === 1 ? 'You have one stone. ' + tapWord() + ' it to pick it up, then place it somewhere else.' : 'You have ' + stoneMax() + ' stones. ' + tapWord() + ' one to pick it up.'); return; }
    placeStone(i);
  }
  /* Fog of war: most of the map starts hidden; every pour clears the fog around its river.
     Everyone gets the same starting fog each day, so it stays fair. */
  var FOG = {}, fogCache = { k: '', set: null }, lastFog = null;
  function fogOn() { return !practice && !perfect && !isDone() && !!FOG[diff] && !training(); }
  function fogSeed(str) { var h = 2166136261; for (var k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619); } return h >>> 0; }
  function revealed() {
    var ck = diff + key + ':' + day.pours.length;
    if (fogCache.k === ck) return fogCache.set;
    var n = W * W, set = new Uint8Array(n), x = fogSeed('fog:' + diff + ':' + key), idx = [];
    for (var i = 0; i < n; i++) idx.push(i);
    for (i = n - 1; i > 0; i--) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; var j = x % (i + 1), t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    var keep = Math.round(FOG[diff] * n);
    for (i = 0; i < keep; i++) set[idx[i]] = 1;
    day.pours.forEach(function (pr) {
      var r = runPour(pr.p, pr.s);
      for (var c = 0; c < n; c++) if (r.wet[c]) {
        set[c] = 1;
        if (c % W) set[c - 1] = 1; if (c % W < W - 1) set[c + 1] = 1;
        if (c >= W) set[c - W] = 1; if (c < n - W) set[c + W] = 1;
      }
    });
    fogCache = { k: ck, set: set };
    return set;
  }
  function paintFog() {
    var on = fogOn(), set = on ? revealed() : null, cleared = [];
    cells.forEach(function (c, i) {
      var f = !!(on && !set[i]);
      if (!f && c.classList.contains('fog')) cleared.push(i);
      c.classList.toggle('fog', f);
    });
    // the fog lifts in a ripple, nearest the river first
    if (cleared.length && lastFog !== null && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var src = view ? view.pour : cleared[0], sx = src % W, sy = src / W | 0;
      cleared.forEach(function (i) {
        var c = cells[i], d = Math.abs(i % W - sx) + Math.abs((i / W | 0) - sy);
        c.style.setProperty('--fd', (d * 40) + 'ms'); c.classList.remove('unfog'); void c.offsetWidth; c.classList.add('unfog');
        setTimeout(function () { c.classList.remove('unfog'); }, 700 + d * 40);
      });
    }
    lastFog = on;
    $('board').classList.toggle('fogged', on);
  }
  function fogPct() { if (!fogOn()) return 100; var set = revealed(), k = 0; for (var i = 0; i < set.length; i++) k += set[i]; return Math.round(k / set.length * 100); }
  function isRock(i) { var f = P.heights.feat; return !!(f && f.rock && f.rock.indexOf(i) >= 0); }
  var stoneHist = [];
  function pushStones() { pourNote = ''; dropToast(/already tried/); stoneHist.push(day.stones.slice()); if (stoneHist.length > 30) stoneHist.shift(); }   // a note about the old stones goes as soon as one moves
  var UNDO_MAX = { b: 5, i: 4, p: 3 };   // undos per map per day: fewer as the level gets harder (practice and Rush stay free)
  function undosLeft() { return practice ? Infinity : Math.max(0, (UNDO_MAX[diff] || 3) - (day.undos || 0)); }
  function undoStones() { if (!stoneHist.length || !canEdit()) return;
    if (!undosLeft()) { toast(diff === 'w' ? 'No undos left this week. ' + tapWord() + ' a stone to pick it up.' : 'No undos left today on this level. ' + tapWord() + ' a stone to pick it up.'); return; }
    if (!practice) day.undos = (day.undos || 0) + 1;
    pourNote = ''; dropToast(/already tried/); day.stones = stoneHist.pop().filter(function (i, n, a) { return canHoldStone(i) && a.indexOf(i) === n; }).slice(0, stoneMax()); view = null; clearSel(); save(); render(); sfx('undo'); buzz(8); }
  function liftOff(i) {   // a picked-up stone floats up and fades instead of blinking out
    var c = cells && cells[i], st = c && c.querySelector('.s');
    if (!st || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var g = st.cloneNode(true); g.classList.add('liftoff'); g.setAttribute('aria-hidden', 'true');
    c.appendChild(g); setTimeout(function () { g.remove(); }, 360);
  }
  function placeStone(i, from) {
    pushStones();
    if (from !== undefined && from >= 0) day.stones[day.stones.indexOf(from)] = i;
    else if (day.stones.length < stoneMax()) day.stones.push(i);
    if (hintCells.indexOf(i) >= 0) { hintCells = hintCells.filter(function (c) { return c !== i; }); if (!practice) { day.glow = hintCells.slice(); if (!day.glow.length) delete day.glow; } }   // the hinted stone is down: its light goes
    armed = false; view = null; clearSel(); buzz(12); thock(); save(); render();
    cells[i].classList.add('settle'); setTimeout(function () { cells[i].classList.remove('settle'); }, 420);
  }
  function pour(i) {
    if (practice && practice.rush && !rush) return;   // Build 138: the run is over; this map only waits behind its results
    clearSel();
    // pouring with no stones is allowed: it shows where the water runs on its own (a repeat still can't spend a try)
    if ((!practice || !practice.rush) && day.pours.some(function (x) { return sameStones(x.s, day.stones); })) {   // free on past days and practice too, as help says
      toast(day.stones.length ? 'You already tried these stones. Move one first.' : 'Place a stone first.'); bump($('tray')); return;
    }
    var r = runPour(i, day.stones);
    if (rush && practice && practice.rush) { rush.pourAt = Date.now(); rush.left = Math.max(0, rush.endAt - Date.now()); rush.endAt = Date.now() + rush.left; }   // Build 136: the Rush clock stops here and waits for the water
    var prevBest = day.pours.length ? bestPour().c : -1;
    day.pours.push({ p: i, s: day.stones.slice(), c: r.count });
    save();
    view = r;
    holdPar = true; render();   // the hint stays lit after a pour: it goes when the map ends or its stone goes down
    if (!practice && !day.bonusDone && R.bonusMet(bonusFor(), r, day.stones, W)) { day.bonusDone = true; save(); setTimeout(function () { topPop('Bonus goal done!', bonusFor().text, '\u2606'); }, 1400); }
    if (diff === 'b' && !practice && trainingLeft() > 0) {
      store.set('trainPours', store.get('trainPours', 0) + 1);
      var tl = trainingLeft();
    }
    if (!practice) noteDna(R.riverShape(r, W, W).key);
    // Commit the result now, so leaving the map mid-animation can never lose a win, a time or a score.
    var wonNow = false, left = maxPours() - day.pours.length;
    if (!practice) {
      var nb = checkBadges({ pour: r, first: day.pours.length === 1 });
      if (nb.length) day.newBadges = (day.newBadges || []).concat(nb);   // shown with the map's results, not lost
      if (r.count >= winNeed(P.par) && !day.won) {
        wonNow = true; day.won = true;
        if (!day.ms) day.ms = (day.acc || 0) + (mapOpenedAt ? Date.now() - mapOpenedAt : 0);
        mapOpenedAt = 0;
      }
      save();
      if (isDone()) { awardDay(); pauseMapClock(); }
      submitScore(r);
    }
    animate(r, function () {
      nearMiss(r);
      if (!(practice && practice.rush) && P.flowers && r.count < P.par && maxPours() - day.pours.length > 0) {
        pourNote = r.count + ' of ' + P.flowers.length + ' fires out. All of them have to go out in one pour: move a stone and try again.';
      }
      if (practice && practice.rush) { rushScored(r); return; }
      if (practice && practice.past) { var ptr = store.get('pastTried', {}); if (!ptr[practice.pd + practice.past]) { ptr[practice.pd + practice.past] = 1; store.set('pastTried', ptr); } }   // Past days marks a replayed day that isn't cleared yet
      if (practice && practice.past && r.count >= P.par && !practice.won) {   // a replayed day: its own moment, but no ladder or score
        practice.won = true; var pwn = store.get('pastWins', {}); pwn[practice.pd + practice.past] = 1; store.set('pastWins', pwn);
        var wonDay = day; setTimeout(function () { if (day !== wonDay) return; winBanner(day.pours.length, 0); confetti(false); }, 250);
        render(); buzz([40, 60, 40]); return;
      }
      if (practice && r.count >= P.par && !practice.won) {   // a practice win counts toward the ladder and gets its moment
        practice.won = true; var pw = store.get('practiceWins', 0) + 1; store.set('practiceWins', pw);
        var wonDay = day; setTimeout(function () { if (day !== wonDay) return; winBanner(day.pours.length, 0); confetti(false); }, 250);
        var up = practiceStep(pw)[1] > practiceStep(pw - 1)[1];
        hint('Practice maps cleared: ' + pw + '.' + (up ? ' Next maps step up: ' + PRACTICE_TIERS[practiceStep(pw)[1]] + '.' : '') + (pw === PRACTICE_ARROWS ? ' No arrows from now on.' : ''));
        render(); buzz([40, 60, 40]); return;
      }
      if (wonNow) setTimeout(function () {
        winBanner(day.pours.length, left);
        confetti(true);   // the board's glow already started when the water finished
      }, 250);
      if (r.count >= P.par) buzz([40, 60, 40]);
      if (!practice && diff === 'w' && isDone()) { hint(r.count >= P.par ? 'Weekly map cleared! See where you rank this week.' : 'Out of tries this week. A new Weekly map comes on Monday.'); return; }
      if (!practice && isDone()) {
        var ts = trailState(key);
        if (ts.state === 'playing' && nextMap()) hint(r.count >= P.par ? '' : 'Out of tries. See the answer, or go on to ' + DIFF[nextMap()].name + '.');
        else { var was = diff + key, go = function () { if (!opened) { opened = true; document.removeEventListener('pointerdown', go, true); if (!practice && diff + key === was) afterPops(openDone); } }, opened = false;   // the win lands: results after 4 s, or sooner with a tap
          setTimeout(function () { document.addEventListener('pointerdown', go, true); }, 900); setTimeout(go, 4000); }
      }
      else if (r.count >= P.par) hint(tipFor(r));
      else hint(r.count + ' of ' + P.par + ' fires out. ' + (!practice && left === 1 ? 'Last try! ' : '') + tipFor(r));   // tries left are on the dots
    });
  }
  /* A fire the water passed right by flares up, so a near miss reads as "so close" */
  function nearMiss(r) {
    var near = P.flowers.filter(function (f) {
      if (r.wet[f]) return false;
      var x = f % W, y = f / W | 0;
      return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { var nx = x + d[0], ny = y + d[1]; return nx >= 0 && ny >= 0 && nx < W && ny < W && r.wet[ny * W + nx]; });
    });
    near.forEach(function (f) { var c = cells[f]; if (!c) return; c.classList.remove('near'); void c.offsetWidth; c.classList.add('near'); setTimeout(function () { c.classList.remove('near'); }, 1300); });
    if (near.length) buzz([15, 40, 15]);
  }
  /* A clear "you did it" moment on the board itself: big words, how many tries it took. */
  function winBanner(n, spare) {
    var bd = $('board'), old = bd.querySelector('.winban'); if (old) old.remove();
    var el = document.createElement('div'); el.className = 'winban'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="wb-card"><i class="wb-badge"><svg viewBox="0 0 48 48" aria-hidden="true"><circle class="wb-ring" cx="24" cy="24" r="20"/><path class="wb-tick" d="M15 24.5l6.5 6.5L33.5 18"/></svg></i>' +
      '<b>All fires out!</b><span>' + (n === 1 ? 'First try' : 'In ' + n + ' tries') + (day && day.hints ? ', with a hint' : '') + '</span></div>';
    bd.appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 380); }, 1100);   // short, so the finished river is on show
  }
  function replay(n) {
    var x = day.pours[n];
    perfect = false; clearSel();
    day.stones = x.s.slice();
    view = runPour(x.p, x.s);
    save(); render();
    animate(view, null, { label: 'Try ' + (n + 1) });   // a replayed try says which one it is
  }

  var settings = { sound: store.get('sound', true), haptics: store.get('haptics', true), nums: numsPref(), anim: store.get('anim', 'normal'), contrast: store.get('contrast', false), arrows: store.get('arrows', true), music: store.get('music', false) };
  /* Height numbers: one choice for every level (it used to be saved per level). */
  function numsPref() { var v = store.get('nums', null); return v === null ? store.get('nums:' + (typeof diff === 'string' ? diff : 'i'), true) : v; }
  var IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var canVibrate = typeof navigator.vibrate === 'function' || IOS;
  /* iPhone haptics: Safari has no vibrate(), but its native switch control taps the Taptic Engine.
     A hidden <label><input type=checkbox switch></label> over a button makes the player's own tap fire it.
     Technique from github.com/tijnjh/ios-haptics (MIT). Works on iOS 17.4 to 26.4. */
  function iosHaptic(el) {
    if (!IOS || !el || el.querySelector(':scope > [data-haptic]')) return;
    var lb = document.createElement('label'), sw = document.createElement('input');
    lb.setAttribute('data-haptic', ''); lb.setAttribute('aria-hidden', 'true');
    lb.style.cssText = 'position:absolute;inset:0;touch-action:manipulation;-webkit-tap-highlight-color:transparent;z-index:20';
    sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
    sw.style.cssText = 'position:absolute;width:1px;height:1px;margin:0;visibility:hidden';
    sw.addEventListener('click', function (e) { e.stopPropagation(); if (!settings.haptics) e.preventDefault(); });
    lb.appendChild(sw);
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.appendChild(lb);
  }
  function iosHapticsOn(root) { if (IOS) (root || document).querySelectorAll('.board .cell, #pourGo, .cta, #nextBox button').forEach(iosHaptic); }
  function loadSettings() {
    settings.sound = store.get('sound', true); settings.haptics = store.get('haptics', true); settings.nums = numsPref();
    settings.anim = store.get('anim', 'normal'); settings.contrast = store.get('contrast', false); settings.arrows = store.get('arrows', true);
    settings.music = store.get('music', false); settings.theme = store.get('theme', 'auto'); settings.calm = store.get('calm', false); settings.large = store.get('large', false);
  }
  loadSettings();
  function applyTheme() {
    var t = settings.theme, root = document.documentElement;
    var dark = t === 'dark' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    root.setAttribute('data-theme', dark ? 'dark' : 'light');   // Auto resolves to the phone's mode, so every dark-mode style applies on a dark phone too
    barTo(document.documentElement.classList.contains('themevt') ? 550 : 0);   // the phone's top bar follows the theme at the same pace as the page
  }
  /* The phone's top bar (theme-color) eases along with the page: with the theme change, and dimmed with the page while a sheet is open. */
  var barCur = null, barRaf = 0;
  function rgbOf(c) { var m = String(c || '').match(/[\d.]+/g); return m && m.length >= 3 ? [+m[0], +m[1], +m[2]] : null; }
  function barTarget() {
    var bg = rgbOf(getComputedStyle(document.body).backgroundColor) || (document.documentElement.dataset.theme === 'dark' ? [115, 29, 39] : [255, 244, 230]);
    if (document.querySelector('dialog[open]:not(.closing)')) bg = bg.map(function (v, i) { return v * .58 + [26, 12, 9][i] * .42; });   // the same tint as the sheet's backdrop
    return bg;
  }
  function setBar(c) {
    var h = '#' + c.map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join('').toUpperCase();
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.removeAttribute('media'); if (m.getAttribute('content') !== h) m.setAttribute('content', h); });
  }
  function barTo(ms) {
    var to = barTarget(), from = barCur || to, t0 = performance.now();
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 0;
    cancelAnimationFrame(barRaf);
    (function step(now) {
      var k = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1, e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      barCur = from.map(function (v, i) { return v + (to[i] - v) * e; }); setBar(barCur);
      if (k < 1) barRaf = requestAnimationFrame(step);
    })(t0);
  }
  function setTheme(v, from) {
    var go = function () { settings.theme = v; store.set('theme', v); applyTheme(); applySettings(); };
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce || settings.theme === v) { go(); return; }
    var r = from && from.getBoundingClientRect ? from.getBoundingClientRect() : null, root = document.documentElement;
    root.style.setProperty('--vx', (r ? r.left + r.width / 2 : innerWidth / 2) / zk() + 'px'); root.style.setProperty('--vy', (r ? r.top + r.height / 2 : innerHeight / 2) / zk() + 'px');
    root.classList.add('themevt');
    try { var t = document.startViewTransition(go); t.finished.then(function () { root.classList.remove('themevt'); }, function () { root.classList.remove('themevt'); }); } catch (e) { root.classList.remove('themevt'); go(); }
  }
  function buzz(ms) {   // phones can't feel pulses under ~20 ms, so taps get 25+ ms
    if (!settings.haptics || !navigator.vibrate) return;
    try { navigator.vibrate(typeof ms === 'number' ? Math.max(32, ms * 2) : ms); } catch (e) {}
  }

  /* Soft water drips made in the browser (no sound files). Off by default. */
  var actx = null;
  function tone(freq, start, dur, vol, soft) {
    if (document.hidden) return;                       // never make sound while the app isn't on screen
    try {
      var X = audioCtx(); if (X.state !== 'running' && X.state !== 'closed') X.resume();
      var o = X.createOscillator(), g = X.createGain(), t = X.currentTime + start;
      o.type = soft ? 'triangle' : 'sine'; o.frequency.setValueAtTime(freq, t); if (!soft) o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);   // a soft start: no click
      o.connect(g); g.connect(sndOut()); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  var SCALE = [392, 440, 523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];

  /* Sound effects: ZzFX micro synth by Frank Force (MIT, github.com/KilledByAPixel/ZzFX), sharing our one AudioContext. */
  function audioCtx() { return (actx = actx || new (window.AudioContext || window.webkitAudioContext)()); }
  /* iPhone Safari: sound only starts from a tap, and the ringer's silent switch mutes web sound unless the page
     says it is playing on purpose. So the first touch unlocks the sound, and with Music on we ask for 'playback'. */
  function wakeCtx() {
    try { var X = audioCtx(); if (X.state === 'running' || X.state === 'closed') return;
      X.resume(); var b = X.createBufferSource(); b.buffer = X.createBuffer(1, 1, 22050); b.connect(X.destination); b.start(0);   // a silent blip, played inside the tap, is what iOS needs
    } catch (e) {}
  }
  function audioMode() { try { if (navigator.audioSession) navigator.audioSession.type = settings.music ? 'playback' : 'ambient'; } catch (e) {} }
  function unlockAudio() {
    if ((!settings.sound && !settings.music) || document.hidden) return;
    audioMode(); wakeCtx();
    if (settings.sound) loadEffects();
    if (settings.music && !musicTimer) startMusic();
  }
  ['touchend', 'pointerup', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, unlockAudio, true); });
  var sndBus = null;   // every sound goes through one gentle limiter, so stacked sounds never crackle or jump in loudness
  function sndOut() {
    var X = audioCtx();
    if (!sndBus || sndBus.context !== X) { var c = X.createDynamicsCompressor(); c.threshold.value = -14; c.knee.value = 12; c.ratio.value = 4; c.attack.value = 0.004; c.release.value = 0.18;
      var g = X.createGain(); g.gain.value = 0.9; g.connect(c); c.connect(X.destination); sndBus = g; }
    return sndBus;
  }
  var zzfxCore = (p=1,k=.05,b=220,e=0,r=0,t=.1,q=0,D=1,u=0,y=0,v=0,z=0,l=0,E=0,A=0,F=0,c=0,w=1,m=0,B=0
,N=0)=>{let M=Math,d=2*M.PI,R=44100,G=u*=500*d/R/R,C=b*=(1-k+2*k*M.random(k=[]))*d/R,
g=0,H=0,a=0,n=1,I=0,J=0,f=0,h=N<0?-1:1,x=d*h*N*2/R,L=M.cos(x),Z=M.sin,K=Z(x)/4,O=1+K,
X=-2*L/O,Y=(1-K)/O,P=(1+h*L)/2/O,Q=-(h+L)/O,S=P,T=0,U=0,V=0,W=0;e=R*e+9;m*=R;r*=R;t*=
R;c*=R;y*=500*d/R**3;A*=d/R;v*=d/R;z*=R;l=R*l|0;p*=.3;for(h=e+m+r+t+c|0;a<h;k[a++]
=f*p)++J%(100*F|0)||(f=q?1<q?2<q?3<q?4<q?(g/d%1<D/2)*2-1:Z(g**3):M.max(M.min(M.tan(g)
,1),-1):1-(2*g/d%2+2)%2:1-4*M.abs(M.round(g/d)-g/d):Z(g),f=(l?1-B+B*Z(d*a/l):1)*(4<q?
f:(f<0?-1:1)*M.abs(f)**D)*(a<e?a/e:a<e+m?1-(a-e)/m*(1-w):a<e+m+r?w:a<h-c?(h-a-c)/t*w:
0),f=c?f/2+(c>a?0:(a<h-c?1:(h-a)/c)*k[a-c|0]/2/p):f,N?f=W=S*T+Q*(T=U)+P*(U=f)-Y*V-X*(
V=W):0),x=(b+=u+=y)*M.cos(A*H++),g+=x+x*E*(a*a*d%2-1),n&&++n>z&&(b+=v,C+=v,n=0),!l||++I%l
||(b=C,u=G,n=n||1);X=audioCtx(),p=X.createBuffer(1,h,R);p.getChannelData(0).set(k);b=X.
createBufferSource();b.buffer=p;b.connect(sndOut());b.start()};
  var SFX = {
    stone: [.7, .05, 140, .005, .02, .07, 4, 1.6, , , , , , .4, , , , .7],        // a stone clacking down
    lift:  [.4, .05, 260, .005, .02, .05, 1, 1.2, 6],                         // picking it back up
    fizz:  [.9, .1, 900, .01, .08, .35, 4, 1.8, -2, , , , , .8, , .2, , .5, .1], // fire hissing out into steam
    pour:  [.35, .05, 330, .04, .18, .3, 0, 1.4, 3, , , , , , , , .05, .6]        // the water setting off
  };
  function noise(X) {   // two seconds of soft (brown-ish) noise, made once
    if (!noiseBuf || noiseBuf.sampleRate !== X.sampleRate) { noiseBuf = X.createBuffer(1, X.sampleRate * 2, X.sampleRate); var ch = noiseBuf.getChannelData(0), b = 0; for (var i = 0; i < ch.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); ch[i] = b * 6; } }
    return noiseBuf;
  }
  function env(X, g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function burst(X, t, type, f0, f1, q, peak, a, d) {   // a shaped puff of noise: clicks, splashes and steam are all made from this
    var n = X.createBufferSource(), f = X.createBiquadFilter(), g = X.createGain();
    n.buffer = noise(X); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    env(X, g, t, peak, a, d); n.connect(f); f.connect(g); g.connect(sndOut()); n.start(t, Math.random() * 1.5); n.stop(t + a + d + 0.05);
  }
  function blip(X, t, type, f0, f1, peak, a, d) {
    var o = X.createOscillator(), g = X.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    env(X, g, t, peak, a, d); o.connect(g); g.connect(sndOut()); o.start(t); o.stop(t + a + d + 0.05);
  }
  var FX = {
    /* Interface sounds, quiet and watery so they sit under the game's own sounds */
    open: function (X, t) { blip(X, t, 'sine', 420, 760, 0.045, 0.01, 0.12); blip(X, t + 0.05, 'sine', 880, 1180, 0.018, 0.006, 0.08); },   // a drop rising: a sheet comes up
    close: function (X, t) { blip(X, t, 'sine', 640, 360, 0.04, 0.008, 0.11); },   // and falling back
    tap: function (X, t) { blip(X, t, 'sine', 880, 1240, 0.034, 0.003, 0.055); blip(X, t + 0.012, 'triangle', 1760, 1500, 0.01, 0.002, 0.03); },   // any other button: a small water drop
    tick: function (X, t) { blip(X, t, 'triangle', 1500, 1300, 0.03, 0.002, 0.035); },   // a switch or a choice
    swish: function (X, t) { blip(X, t, 'sine', 520, 700, 0.03, 0.01, 0.09); },   // moving between pages of a sheet
    step: function (X, t) { blip(X, t, 'sine', 660, 660, 0.04, 0.006, 0.14); blip(X, t + 0.09, 'sine', 990, 990, 0.035, 0.006, 0.18); },   // the tutorial moves on
    stone: function (X, t) { var p = 0.92 + Math.random() * 0.16;   // a pebble set down on wet ground: a woody knock with a tiny tick on top
      blip(X, t, 'triangle', 230 * p, 120 * p, 0.46, 0.003, 0.11); burst(X, t, 'highpass', 2600, 2600, 0.7, 0.2, 0.001, 0.025); blip(X, t + 0.01, 'sine', 520 * p, 380 * p, 0.06, 0.002, 0.05); },
    lift: function (X, t) { blip(X, t, 'sine', 480, 920, 0.11, 0.004, 0.07); burst(X, t, 'bandpass', 1800, 3200, 2, 0.04, 0.002, 0.05); },   // a soft pluck upward
    undo: function (X, t) { blip(X, t, 'sine', 700, 420, 0.09, 0.004, 0.09); blip(X, t + 0.06, 'triangle', 210, 140, 0.18, 0.003, 0.09); },   // a quick step back, then the stone lands
    fizz: function (X, t) { burst(X, t, 'bandpass', 5200, 1300, 1.1, 0.2, 0.012, 0.5);   // steam: a hiss that sinks, with a small soft pop as the flame goes
      blip(X, t, 'sine', 190, 80, 0.16, 0.004, 0.14); burst(X, t + 0.04, 'highpass', 6000, 3500, 0.5, 0.05, 0.02, 0.35); },
    short: function (X, t) { blip(X, t, 'sine', 523, 470, 0.05, 0.01, 0.2); blip(X, t + 0.13, 'sine', 440, 392, 0.045, 0.01, 0.3); },   // the water settles short: two soft falling notes, a nudge, not a buzzer
    map: function (X, t) { burst(X, t, 'bandpass', 900, 1700, 1.2, 0.05, 0.03, 0.22); blip(X, t + 0.03, 'sine', 392, 587, 0.035, 0.01, 0.16); },   // a new map sweeps in
    trickle: function (X, t) { burst(X, t, 'lowpass', 900, 1600, 0.7, 0.09, 0.05, 0.45); blip(X, t + 0.02, 'sine', 330, 560, 0.04, 0.01, 0.14); },   // the water spreads back over a finished map
    pour: function (X, t) { burst(X, t, 'lowpass', 1500, 500, 0.8, 0.18, 0.02, 0.32); blip(X, t, 'sine', 300, 520, 0.06, 0.01, 0.12); }   // instant water: one splash
  };
  var uiAt = 0;
  function uiSound(n) { var now = Date.now(); if (now - uiAt < 90) return; uiAt = now; sfx(n); }   // never two interface sounds on top of each other
  /* Every button, link and switch makes a sound. Buttons with a sound of their own (a sheet opening, a stone, a pour)
     keep it; any press that made no sound within a moment gets the soft tap. */
  var sndAt = 0;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button, a[href], [role="button"], [role="tab"], [role="switch"], summary, label, select, input[type="checkbox"], input[type="radio"]');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true' || b.closest('#board, .tstone, [data-nosnd]') || b.id === 'pourGo') return;   // the board, stones and Pour have their own sounds
    var at = Date.now();
    setTimeout(function () { if (sndAt < at - 5) uiSound('tap'); }, 70);
  });
  /* Recorded sounds (build 139): real recordings for the common moments, mixed so the quiet, frequent ones sit low
     and the rare ones are fuller. Effects (about 80 KB) load on the first tap with sound on; the music loop loads only
     when Music is turned on. Until a file has arrived, the generated sound above plays instead. */
  var SAMPLES = { tap: ['tap', 0.3], stone: [['stone_1', 'stone_2'], 0.85], lift: ['lift', 0.62], fizz: ['fire_out', 0.7], short: ['short', 0.6], win: ['win', 0.75], pour: ['pour', 0.75] };   // levels set from each file's measured loudness (sound.py check), so frequent sounds sit low
  var sampleBuf = {}, sampleAsked = {}, SND_V = '2';
  function loadSample(file, then) {
    if (sampleBuf[file]) { if (then) then(sampleBuf[file]); return; }
    if (sampleAsked[file]) return; sampleAsked[file] = 1;
    try { var X = audioCtx();
      fetch('sounds/' + file + '.m4a?v=' + SND_V).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then(function (a) { return new Promise(function (ok, no) { X.decodeAudioData(a, ok, no); }); })
        .then(function (b) { sampleBuf[file] = b; if (then) then(b); }, function () { sampleAsked[file] = 0; });   // a failed load can be tried again later
    } catch (e) { sampleAsked[file] = 0; }
  }
  function loadEffects() { Object.keys(SAMPLES).forEach(function (k) { [].concat(SAMPLES[k][0]).forEach(function (f) { loadSample(f); }); }); }
  var lastTake = {};
  function playSample(name, when) {
    var spec = SAMPLES[name]; if (!spec) return false;
    var takes = [].concat(spec[0]), f = takes.length > 1 ? takes[(lastTake[name] = ((lastTake[name] || 0) + 1 + ((Math.random() * (takes.length - 1)) | 0)) % takes.length)] : takes[0];   // never the same take twice in a row
    var b = sampleBuf[f]; if (!b) { loadSample(f); return false; }
    var X = audioCtx(), src = X.createBufferSource(), g = X.createGain(), t = X.currentTime + (when || 0) + 0.005;
    src.buffer = b; src.playbackRate.value = name === 'win' || name === 'short' ? 1 : 0.96 + Math.random() * 0.08;   // a little change in pitch, so a sound heard often never repeats exactly
    g.gain.value = spec[1]; src.connect(g); g.connect(sndOut()); src.start(t);
    duckMusic(b.duration);
    return true;
  }
  function sfx(name, when) {
    if (!settings.sound || document.hidden) return;
    sndAt = Date.now();
    try { var X = audioCtx(); if (X.state !== 'running' && X.state !== 'closed') X.resume(); if (playSample(name, when)) return; (FX[name] ? FX[name](X, X.currentTime + (when || 0) + 0.005) : zzfxCore.apply(null, SFX[name])); } catch (e) {}
  }
  function drip(k, n) { if (settings.sound) tone(SCALE[Math.min(SCALE.length - 1, k)], 0, 0.14, 0.05); }
  /* The water's sound, laid out on the audio clock for the whole pour at once, so it moves with the water:
     a soft running-water bed (filtered noise with a slow gurgle) that lasts exactly as long as the water runs,
     plus one small rising bubble each time the water steps onto new squares. Stops with stopFlow(). */
  var flowNow = null, noiseBuf = null;
  function flowSound(n, stepMs, lead) {
    stopFlow();
    if (!settings.sound || document.hidden || n < 1) return;
    try {
      var X = audioCtx(); if (X.state !== 'running' && X.state !== 'closed') X.resume();
      var t0 = X.currentTime + 0.03 + (lead || 0), dur = Math.max(0.25, n * stepMs / 1000), end = t0 + dur;
      var src = X.createBufferSource(), bp = X.createBiquadFilter(), g = X.createGain(), lfo = X.createOscillator(), lg = X.createGain();
      src.buffer = noise(X); src.loop = true;
      bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.9;
      lfo.frequency.value = 5.5; lg.gain.value = 260; lfo.connect(lg); lg.connect(bp.frequency);   // the gurgle
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.11, t0 + 0.08);
      g.gain.setValueAtTime(0.11, Math.max(t0 + 0.09, end - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.28);   // fades as the water settles
      src.connect(bp); bp.connect(g); g.connect(sndOut());
      src.start(t0); lfo.start(t0); src.stop(end + 0.32); lfo.stop(end + 0.32);
      var nodes = [src, lfo];
      for (var k = 0; k < n; k++) {                       // a bubble per step, on the same clock as the squares lighting up
        var o = X.createOscillator(), og = X.createGain(), t = t0 + k * stepMs / 1000, f = 420 + Math.random() * 260 + Math.min(k, 12) * 18;
        o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.06);   // bubbles rise in pitch
        og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.045, t + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        o.connect(og); og.connect(sndOut()); o.start(t); o.stop(t + 0.08); nodes.push(o);
      }
      flowNow = { nodes: nodes, g: g, X: X };
    } catch (e) { flowNow = null; }
  }
  function stopFlow() {
    if (!flowNow) return;
    var f = flowNow; flowNow = null;
    try { var t = f.X.currentTime; f.g.gain.cancelScheduledValues(t); f.g.gain.setTargetAtTime(0.0001, t, 0.03); f.nodes.forEach(function (o) { try { o.stop(t + 0.12); } catch (e) {} }); } catch (e) {}
  }
  function chime(quiet) { if (settings.calm) return;
    if (settings.sound && !document.hidden && sampleBuf.win) { try { playSample('win'); } catch (e) {} }
    else if (settings.sound) [523.25, 659.25, 783.99, 1046.5].forEach(function (f, k) { tone(f, k * 0.085, 0.5, 0.07, true); tone(f * 2, k * 0.085 + 0.01, 0.25, 0.012, true); tone(f, k * 0.085 + 0.24, 0.45, 0.018, true); });   // up the chord, with a soft echo
    if (!quiet) buzz(30); }
  function thock() { sfx('stone'); }

  function applySettings() {
    document.body.classList.toggle('nums', settings.nums || settings.contrast);
    document.body.classList.toggle('calm', !!settings.calm);   // Calm mode stops the idle tile motion too
    document.body.classList.toggle('hc', settings.contrast);
    document.documentElement.classList.toggle('large', !!settings.large);
    document.querySelectorAll('[data-set]').forEach(function (b) {
      var k = b.dataset.set;
      if (b.dataset.val) { b.setAttribute('aria-pressed', String(settings[k] === b.dataset.val)); return; }
      if (k === 'nums') { b.setAttribute('aria-disabled', String(!!settings.contrast)); b.setAttribute('aria-checked', String(!!(settings.nums || settings.contrast))); return; }
      b.setAttribute('aria-checked', String(!!settings[k]));
    });
    var hr = $('rowHaptics'); if (hr) hr.hidden = !canVibrate;   // no vibration here: don't show a switch that can't work
    var nn = $('numsNote'); if (nn) nn.textContent = settings.contrast ? 'Always on with High contrast' : '1 is low, 9 is high';
    audioMode();
    if (settings.music && !musicTimer) startMusic();
    if (!settings.music) stopMusic();
    requestAnimationFrame(segSlide);   // the pill in each switch glides to the new choice
  }
  function setSetting(k, v) { uiSound('tick'); settings[k] = v; store.set(k, v); applySettings(); if (P) render(); if (k === 'haptics' && v) { try { navigator.vibrate && navigator.vibrate([45, 70, 45]); } catch (e) {} if (navigator.vibrate) toast('Vibration on. No buzz? Check silent mode.'); } }

  /* Days played across all levels: the friendly streak (any finished or attempted map counts). */
  function playedDays() {
    var set = {};
    var isDay = function (k) { return /^\d{4}-\d\d-\d\d$/.test(k); };   // a damaged key (an old version, a hand-edited backup) never bends the streak maths
    ['', ':b', ':p'].forEach(function (sfx) { Object.keys(store.get('hist' + sfx, {})).filter(isDay).forEach(function (k) { set[k] = (set[k] || 0) | 1; }); });
    var won = {};   // gold only when every fire is out on all three levels that day
    ['', ':b', ':p'].forEach(function (sfx) { var hh = store.get('hist' + sfx, {}); Object.keys(hh).filter(isDay).forEach(function (k) { if (hh[k].b >= hh[k].p) won[k] = (won[k] || 0) + 1; }); });
    Object.keys(won).forEach(function (k) { if (won[k] >= 3) set[k] = 3; });
    return set;
  }
  function helpIcon() { $('btnHelp').hidden = Object.keys(playedDays()).length >= 3; }   // after three days of play, How to play lives in the menu only
  function dayStep(k, n) { var d = new Date(Date.parse(k + 'T12:00:00')); d.setDate(d.getDate() + n); return R.dateKeyLocal(d); }
  /* Streak shields: every 7 days in a row earns one (you can hold 2). A missed day is covered by a shield automatically,
     so the streak carries on (the covered day doesn't add to it). */
  function shieldState() { var s = store.get('shield', null); if (!s || typeof s !== 'object') s = {}; s.have = Math.max(0, Math.min(2, s.have | 0)); if (!s.used || typeof s.used !== 'object') s.used = {}; return s; }
  function lifeStats() {
    var set = playedDays(), keys = Object.keys(set).sort(), today = todayKey(), used = shieldState().used;
    var streak = 0, k = set[today] ? today : dayStep(today, -1);
    while (set[k] || used[k]) { if (set[k]) streak++; k = dayStep(k, -1); }
    var best = 0, run = 0, prev = null;
    keys.concat(Object.keys(used).filter(function (x) { return !set[x]; })).sort().forEach(function (x) { run = prev && dayStep(prev, 1) === x ? run + (set[x] ? 1 : 0) : (set[x] ? 1 : 0); prev = x; if (run > best) best = run; });
    return { total: keys.length, streak: streak, best: best, last: keys[keys.length - 1] || '', first: keys[0] || '', set: set, used: used, shields: shieldState().have };
  }
  function applyShields() {   // on opening: cover the days missed since you last played, if you hold enough shields
    var st = shieldState(), set = playedDays(), today = todayKey(), lp = null;
    Object.keys(set).forEach(function (k) { if (k < today && (!lp || k > lp)) lp = k; });
    if (!lp || !st.have) return;
    var gap = [], k = dayStep(lp, 1);
    while (k < today && gap.length <= 2) { if (!st.used[k]) gap.push(k); k = dayStep(k, 1); }   // more than 2 missed days can't be covered: stop counting
    if (!gap.length || gap.length > st.have || gap.length > 2) return;
    var run = 0; k = lp; while (set[k] || st.used[k]) { if (set[k]) run++; k = dayStep(k, -1); }
    if (run < 2) return;   // nothing worth saving
    gap.forEach(function (x) { st.used[x] = 1; }); st.have -= gap.length; store.set('shield', st);
    var hv = store.get('badges', {}); if (!hv.shield) { hv.shield = today; store.set('badges', hv); }
    setTimeout(function () { toast('\uD83D\uDEE1\uFE0F Your streak shield saved your ' + run + '-day streak. Play today to keep it going!'); }, 1200);
  }
  function earnShield() {   // a 7, 14, 21... day streak earns one, once that day
    var L = lifeStats(), st = shieldState(), today = todayKey();
    if (!L.set[today] || L.streak < 7 || L.streak % 7 || st.got === today) return;
    st.got = today;
    if (st.have < 2) { st.have++; store.set('shield', st); setTimeout(function () { toast('\uD83D\uDEE1\uFE0F ' + L.streak + '-day streak! You earned a shield: it saves your streak on a missed day.'); }, 1800); }
    else store.set('shield', st);
  }
  function stats() {
    var hist = store.get(hk(), {}), keys = Object.keys(hist).sort();
    var out = { played: keys.length, perfectDays: 0, best: 0, bestRankIdx: R.RANKS.length - 1, streak: 0, maxStreak: 0 };
    keys.forEach(function (k) {
      var h = hist[k];
      if (h.b >= h.p) out.perfectDays++;
      if (h.b > out.best) out.best = h.b;
      var name = R.rank(h.b, h.p);
      for (var i = 0; i < R.RANKS.length; i++) if (R.RANKS[i].name === name && i < out.bestRankIdx) out.bestRankIdx = i;
    });
    var ls = lifeStats(); out.streak = ls.streak; out.maxStreak = ls.best;   // one streak everywhere: days played in a row
    return out;
  }

  var footTimer = 0;
  function renderFoot() {
    clearInterval(footTimer);
    var f = $('foot');
    var off = navigator.onLine === false ? 'Offline \u00B7 ' : '';
    if (practice) { f.textContent = off ? off.replace(' \u00B7 ', '') : ''; return; }   // Rush, Practice and past days already say what they are at the top: no repeated line under the board
    f.classList.remove('cd');
    if (!isDone()) { f.textContent = off ? off.replace(' \u00B7 ', '') : ''; return; }
    if (diff === 'w') { f.textContent = off + 'Weekly map \u00B7 a new one comes on Monday'; return; }
    f.classList.add('cd');   // the side panel already counts down on wide screens
    var fEnd = R.nextLocalMidnight();   // fixed, so it stops at 0 instead of wrapping to 23:59
    var tick = function () {
      var s = Math.max(0, (fEnd - Date.now()) / 1000 | 0);
      var pad = function (v) { return (v < 10 ? '0' : '') + v; };
      if (!s) { f.textContent = off + 'New maps are ready'; clearInterval(footTimer); return; }
      f.textContent = off + 'New maps in ' + pad(s / 3600 | 0) + ':' + pad(s % 3600 / 60 | 0) + ':' + pad(s % 60);
    };
    tick(); footTimer = setInterval(tick, 1000);
  }

  /* Drag stones: from the tray onto the map, around the map, or off the map to take them back.
     Tapping still works (tap a tray stone, then a square). */
  var drag = null, suppressClick = false;
  function zk() { return window.RUNNEL_K || 1; }   // screen pixels per page pixel (1 except on wide-but-tall screens, see boot.js)
  function cellAt(x, y) {
    var el = document.elementFromPoint(x, y);
    var c = el && el.closest && el.closest('#board .cell');
    return c ? +c.dataset.i : -1;
  }
  function arrowsHere() {   // arrows explain the first pour; before it you read the heights yourself. Rush (from map 5) and Practice (after 4 wins) drop them.
    if (!day || !day.pours || !day.pours.length) return false;
    if (!practice) return diff === 'b';
    if (practice.rush) return !rush || rush.maps < 4;
    if (practice.past) return practice.pd === 'b';
    return (practice.k || 1) <= PRACTICE_ARROWS;
  }
  function canEdit() { return !anim && !perfect && !isDone() && !(rush && rush.busy) && !(practice && practice.rush && !rush); }   // no stones during the Rush countdown or between maps, nor (Build 138) on a finished Rush map left behind its results
  document.addEventListener('pointerdown', function (e) {
    if (!canEdit()) return;
    if (e.target.closest && e.target.closest('#dlgLearn')) return;   // the tutorial's stone has its own drag
    var t = e.target.closest && e.target.closest('.tstone');
    var i = t ? -1 : cellAt(e.clientX, e.clientY);
    if (!t && (i < 0 || day.stones.indexOf(i) < 0)) return;
    drag = { from: t ? -1 : i, over: -1, x: e.clientX, y: e.clientY, moved: false, ghost: null, trayEl: t || null };
  });
  document.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 8) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.ghost = document.createElement('div'); drag.ghost.className = 'ghoststone';
      drag.gs = Math.round(Math.max(36, Math.min(72, (cells[0] ? cells[0].offsetWidth : 40) * 1.12)));   // the stone in your hand is a touch bigger than one on the board
      drag.ghost.style.width = drag.ghost.style.height = drag.gs + 'px'; document.body.appendChild(drag.ghost);
      if (drag.from >= 0) cells[drag.from].classList.add('lifted');
      if (drag.trayEl) drag.trayEl.classList.add('dragging');
      clearSel(); armed = false;
    }
    drag.ghost.style.transform = 'translate(' + (e.clientX / zk() - drag.gs / 2) + 'px,' + (e.clientY / zk() - drag.gs / 2 - 8) + 'px)';
    var i = cellAt(e.clientX, e.clientY);
    if (i !== drag.over) {
      if (drag.over >= 0) cells[drag.over].classList.remove('drop');
      drag.over = i;
      if (i >= 0 && day.stones.indexOf(i) < 0) cells[i].classList.add('drop');
    }
    e.preventDefault();
  }, { passive: false });
  function endDrag(commit) {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.ghost) d.ghost.remove();
    if (d.trayEl) d.trayEl.classList.remove('dragging');
    if (d.from >= 0) cells[d.from].classList.remove('lifted');
    if (d.over >= 0) cells[d.over].classList.remove('drop');
    if (!d.moved) return;
    suppressClick = true; setTimeout(function () { suppressClick = false; }, 60);
    if (!commit) { render(); return; }
    if (d.over >= 0 && day.stones.indexOf(d.over) >= 0 && d.over !== d.from) { toast('That square already has a stone.'); render(); return; }
    if (d.over >= 0 && isRock(d.over)) { toast('Stones can\u2019t go on a rock.'); render(); return; }
    if (d.over >= 0 && !canHoldStone(d.over)) { toast(d.over === P.spring ? 'Drip has to stay clear: the water starts there.' : 'Keep the fires clear: the water has to reach them.'); render(); return; }
    if (d.over >= 0 && day.stones.indexOf(d.over) < 0) placeStone(d.over, d.from);
    else if (d.over < 0 && d.from >= 0) {
      pushStones(); day.stones.splice(day.stones.indexOf(d.from), 1); view = null; save(); render(); toast('Stone back in the tray.');
    } else render();
  }
  document.addEventListener('pointerup', function () { endDrag(true); });
  document.addEventListener('pointercancel', function () { endDrag(false); });

  function openYesterday() {
    var yk = new Date(Date.parse(todayKey()) - 864e5).toISOString().slice(0, 10);
    if (R.puzzleNumber(yk) < 1) { toast('Runnel started today, so there\u2019s no yesterday yet.'); return; }
    ensureMaps(yk, function () { showYesterday(yk); });   // ready-made map file first, so the page never freezes
  }
  function showYesterday(yk) {
    var Y = puzzleFor(yk), mine = store.get(hk(), {})[yk];
    $('ydayInfo').textContent = '#' + Y.number + ' \u00B7 ' + Y.par + ' fires' + (mine ? ' \u00B7 you put out ' + mine.b : '');
    var el = $('ydayBoard'), list = [];
    el.innerHTML = ''; el.style.gridTemplateColumns = 'repeat(' + Y.w + ', minmax(0, 1fr))';
    el.classList.add('perfect');
    Array.prototype.forEach.call(Y.heights, function (v, i) { var c = makeCell(v, i, Y.w, Y.heights.feat, Y); c.tabIndex = -1; el.appendChild(c); list.push(c); });
    var ys = answerOf(Y), r = R.simulate(Y.heights, Y.w, Y.w, Y.pour, ys); r.pour = Y.pour;   // yesterday's answer, worked out here
    paint(list, Y.w, r, ys, null, true);
    pushDlg('dlgYday');
  }
  var toastTimer = 0;
  /* Outside an open modal sheet, live text is silent to screen readers, so pop-ups live in the sheet on top. */
  function topDialog() { var top = null; document.querySelectorAll('dialog[open]').forEach(function (d) { if (!top || (+d.dataset.openedAt || 0) >= (+top.dataset.openedAt || 0)) top = d; }); return top; }
  function liveHost(el) { var host = topDialog() || document.body; if (el.parentNode !== host) { if (el.hidePopover) try { el.hidePopover(); } catch (e) {} host.appendChild(el); } }
  /* Toasts wait their turn: a new one never wipes out one the player hasn't had time to read. */
  var toastQ = [], toastAt = 0;
  function toast(msg) {
    if (toastQ.indexOf(msg) >= 0 || ($('toast').classList.contains('on') && $('toast').textContent === msg)) return;
    var busy = Date.now() - toastAt < 1400;   // busy from the moment a note is shown, so a second one waits its turn
    if (busy) { if (toastQ.length < 3) toastQ.push(msg); return; }
    showToast(msg);
  }
  /* Notes about a mode (Weekly, Practice, Past days) show once each time the game is opened, not on every visit to it. */
  function onceThisVisit(k) { try { if (sessionStorage.getItem('runnel:told:' + k)) return false; sessionStorage.setItem('runnel:told:' + k, '1'); } catch (e) {} return true; }
  function dropToast(re) {   // takes down a note that no longer fits (and any copy still waiting its turn)
    toastQ = toastQ.filter(function (m) { return !re.test(m); });
    var t = $('toast'); if (!t || !t.classList.contains('on') || !re.test(t.textContent)) return;
    clearTimeout(toastTimer); t.classList.remove('on'); toastAt = 0;
    toastTimer = setTimeout(function () { if (t.classList.contains('on')) return; if (t.hidePopover) try { t.hidePopover(); } catch (e) {} if (toastQ.length) showToast(toastQ.shift()); }, 300);
  }
  function say(msg) {   // screen readers hear it from a quiet live region, inside the sheet on top when one is open
    var sr = $('srLive'); if (!sr) { sr = document.createElement('div'); sr.id = 'srLive'; sr.className = 'sr'; sr.setAttribute('role', 'status'); document.body.appendChild(sr); } liveHost(sr);
    sr.textContent = ''; setTimeout(function () { sr.textContent = msg; }, 30);
  }
  function showToast(msg) {
    if ($('boot')) { setTimeout(function () { showToast(msg); }, 350); return; }   // never over the launch screen: it waits until the game is on screen
    toastAt = Date.now();
    var t = $('toast');                      // a popover: it shows above open sheets, not behind them
    liveHost(t);
    if (t.showPopover) try { if (!t.matches(':popover-open')) t.showPopover(); } catch (e) {}
    t.textContent = msg;   // the text is there before it slides in, so its width never jumps
    /* On the map it never covers the map, the level button or the tries: it sits between the level row and the map when
       there is room, and otherwise in the message line's slot just above Pour (which it covers for a moment) */
    var tTop = '', k = zk(), row = !document.querySelector('dialog[open]:not(.closing)') && document.querySelector('.ctl-top .status');
    if (row) {
      var rb = row.getBoundingClientRect(), bb = $('board').getBoundingClientRect(), th = (t.offsetHeight || 48) * k, vh = innerHeight;
      var slot = $('hint'), sb = slot && slot.offsetHeight ? slot.getBoundingClientRect() : null, pd = $('pourDock'), pb = pd && !pd.hidden && pd.offsetHeight ? pd.getBoundingClientRect() : null;
      if (rb.bottom > 0 && bb.top - rb.bottom >= th + 8) tTop = rb.bottom + (bb.top - rb.bottom - th) / 2;
      else if (sb && sb.top >= bb.bottom - 1 && sb.bottom <= vh) {
        var lo = bb.bottom + 4, hi = (pb ? pb.top : sb.bottom + th) - 4;
        tTop = hi - lo >= th ? Math.max(lo, Math.min(hi - th, sb.top + (sb.height - th) / 2)) : lo;
      }
      if (tTop !== '') tTop = Math.round(Math.max(4, tTop) / k) + 'px';
    }
    t.style.setProperty('top', tTop, 'important');
    say(msg);
    if (!t.classList.contains('on')) { void t.offsetWidth; requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('on'); }); }); }   // the hidden state is drawn once first, so it always slides in instead of jumping
    clearTimeout(toastTimer); toastTimer = setTimeout(function () {
      t.classList.remove('on');
      setTimeout(function () { if (t.hidePopover && !t.classList.contains('on')) try { t.hidePopover(); } catch (e) {} if (toastQ.length) showToast(toastQ.shift()); }, 300);
    }, Math.min(7000, Math.max(2600, 55 * String(msg).length)));   // longer notes stay up longer: about 55 ms a character
  }

  /* ---------- dialogs ---------- */
  function openDlg(id, how) {
    var d = $(id);
    if (d.classList.contains('closing')) { clearTimeout(d._ct); d.classList.remove('closing', 'swap', 'pop'); }   // reopened while sliding away: keep it
    var fresh = !d.open;
    how = how || d._how; d._how = null;
    if (fresh) { d.classList.remove('push', 'pushback'); if (how) d.classList.add(how); }
    var sb = d.querySelector('.sback'); if (sb && fresh) { sb.hidden = !d.dataset.back; sb.setAttribute('aria-label', d.dataset.back === 'done' ? 'Back to results' : d.dataset.back === 'menu' ? 'Back to menu' : 'Back'); }
    if (fresh && !how && !$('boot')) uiSound('open');
    if (fresh) { d.dataset.openedAt = Date.now(); try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } backArm(); }
    if (fresh) {                                   // re-rendering an open dialog keeps your place
      d.scrollTop = 0;
      var body = d.querySelector('.dlg-body'); if (body) body.scrollTop = 0;
      d.tabIndex = -1; try { d.focus({ preventScroll: true }); } catch (e) {}
    }
    syncDlg(); requestAnimationFrame(segSlide);   // pills inside a sheet only get a width once it shows
    var tp = $('topop');
    if (tp.hidePopover && popBusy) try { if (tp.matches(':popover-open')) { tp.hidePopover(); tp.showPopover(); } } catch (e) {}
  }
  /* Sheets slide away while still on top, then close. (Letting the browser animate the close dropped the sheet out of
     its layer for a frame, so it flashed at the bottom of the page with a broken layout: the "glitch" on every close.) */
  function closeDlg(d, fromY) {
    if (!d || !d.open || d.classList.contains('closing')) return;
    var done = false, shut = function () { if (done) return; done = true; clearTimeout(d._ct); d.removeEventListener('animationend', end); d.classList.remove('closing', 'swap', 'pop', 'push', 'pushback', 'swiped'); d.dataset.back = ''; sheetShutAt = Date.now(); try { d.close(); } catch (e) { d.removeAttribute('open'); } };
    var end = function (e) { if (!d.classList.contains('closing')) { d.removeEventListener('animationend', end); return; } if (e.target === d && /^dlg/.test(e.animationName)) shut(); };   // reopened meanwhile: let go
    if (!d.classList.contains('swap')) uiSound('close');
    d.classList.add('closing'); clearTimeout(d._ct); d._shut = shut;
    if (fromY !== undefined && d.animate) {         // swiped down: carry on from where the finger let go, never jump back up first
      d.classList.add('swiped');
      var h = d.offsetHeight || 600, left = Math.max(0, 1 - fromY / h), sa;
      try { sa = d.animate([{ transform: 'translateY(' + fromY + 'px)' }, { transform: 'translateY(' + (h + 24) + 'px)' }], { duration: Math.round(140 + 200 * left), easing: 'cubic-bezier(.25, .6, .45, 1)', fill: 'forwards' }); } catch (e) {}
      d.style.transform = '';
      if (sa) { sa.onfinish = function () { shut(); try { sa.cancel(); } catch (e) {} }; d._ct = setTimeout(shut, 700); barTo(260); return; }
    }
    d.addEventListener('animationend', end);        // shut once the fade has really finished, never halfway
    d._ct = setTimeout(shut, 700); barTo(380);      // in case the animation never runs
  }
  /* Build 138, one rule for taps after a sheet: once a sheet has started closing, a tap on anything under it works on the
     first try, exactly once. A sheet that is still sliding away is still modal, so the press ends the slide at once; the
     browser may then send the click to the button (fine), to the sheet that has just gone, or not at all. The gate below
     decides, per tap, whether to let the click through, to pass it on to the button under the finger, or to drop a late
     copy of a tap that was already pressed. It holds no DOM, so tests/tapgate.test.js runs it in node.
     (The other lost first tap was the heads-up tip: it slid in over the header just after a sheet closed and took the
     tap meant for Menu. Tips and pop-ups now never take a tap; see headsUp.) */
  /* tapgate:begin */
  function tapGate() {
    var thru = null, pressedAt = 0;
    return {
      down: function (now, x, y, shutting) { pressedAt = 0; thru = shutting ? { x: x, y: y, t: now } : null; return thru; },   // every new press starts clean
      late: function (tok) { if (!tok || thru !== tok) return false; thru = null; return true; },   // after the press ends with no click: true = press the button under the finger
      pressed: function (now) { pressedAt = now; },   // we pressed it ourselves: a click that still comes from the same tap is a copy
      click: function (now, gone, onControl) {   // gone: the click landed in a sheet that has closed; onControl: on a live control
        if (pressedAt) { var dup = now - pressedAt < 700; pressedAt = 0; if (dup) return 'drop'; }
        var tt = thru; thru = null;
        if (!tt || now - tt.t > 1500) return 'pass';
        if (!gone && onControl) return 'pass';   // the browser found the button itself
        return 'route';   // pass it on to the button under tt, or drop it if there is none and it landed in the gone sheet
      },
      at: function () { return thru; }
    };
  }
  /* Build 139: the header's buttons (Menu, Help, the level button) also keep a tap that ended on them while a sheet was
     closing, or just after, until that sheet has gone, then press it once, if neither the browser's click nor the gate
     above has already done it. This held the last lost Menu tap: with the sheet still sliding away the page under it
     is inert and the closing sheet takes no pointer, so some taps reached no button at all (Menu only got its focus back
     from the closed sheet). It holds no DOM either, so tests/tapgate.test.js runs it too. */
  function tapQueue() {
    var want = null;
    return {
      arm: function (now, id) { want = { id: id, t: now }; },   // a tap began and ended on this control while a sheet was going
      done: function (id) { if (want && want.id === id) want = null; },   // the control's own click ran: nothing left to do
      due: function (now, closing, sheetOpen) {   // the id to press now (once), or null: not yet, or nothing to do
        if (!want) return null;
        if (sheetOpen || now - want.t > 2500) { want = null; return null; }   // something opened (the menu itself, say), or far too late
        if (closing || now - want.t < 160) return null;   // wait for the sheet to finish, and give the browser's own click its moment
        var id = want.id; want = null; return id;
      },
      pending: function () { return !!want; }
    };
  }
  /* tapgate:end */
  var gate = tapGate(), tapSelf = false, queue = tapQueue(), qDown = null, sheetShutAt = 0, QUEUE_IDS = ['btnMenu', 'btnHelp', 'btnDiff'];
  function queueHit(x, y) {   // by the button's box, not by hit-testing, which is what failed while the page was inert
    for (var i = 0; i < QUEUE_IDS.length; i++) {
      var el = $(QUEUE_IDS[i]); if (!el || el.disabled || el.hidden || !el.offsetParent) continue;
      var r = el.getBoundingClientRect(); if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4) return QUEUE_IDS[i];
    }
    return null;
  }
  function queueRun() {
    var id = queue.due(Date.now(), !!document.querySelector('dialog.closing[open]'), !!document.querySelector('dialog[open]:not(.closing)'));
    if (id) { var el = $(id); if (el && !el.disabled) { pressFor(el); gate.pressed(Date.now()); } return; }   // a late copy of the same tap is then dropped by the gate
    if (queue.pending()) setTimeout(queueRun, 60);
  }
  function underFinger(tt) {
    var el = tt && document.elementFromPoint(tt.x, tt.y), hit = el && el.closest('button, a, summary, [role="button"]');
    return hit && !hit.disabled && !(hit.closest('dialog') && !hit.closest('dialog[open]')) && !document.querySelector('dialog[open]:not(.closing)') ? hit : null;
  }
  function pressFor(hit) { tapSelf = true; try { hit.click(); } finally { tapSelf = false; } }
  window.addEventListener('pointerdown', function (e) {
    var shutting = document.querySelectorAll('dialog.closing[open]'), through = shutting.length && !document.querySelector('dialog[open]:not(.closing)');
    if (through) shutting.forEach(function (d) { if (d._shut) d._shut(); });   // the sheet is going anyway: let the page have this tap
    gate.down(Date.now(), e.clientX, e.clientY, !!through);
    var soon = through || document.querySelector('dialog.closing[open]') || Date.now() - sheetShutAt < 450;
    qDown = soon && !document.querySelector('dialog[open]:not(.closing)') ? queueHit(e.clientX, e.clientY) : null;
  }, true);
  window.addEventListener('pointerup', function (e) {
    if (qDown) { var qid = qDown; qDown = null; if (queueHit(e.clientX, e.clientY) === qid) { queue.arm(Date.now(), qid); setTimeout(queueRun, 60); } }
    var tt = gate.at(); if (!tt) return;
    setTimeout(function () {   // no click from this tap (the press began on the sheet): press the button under the finger ourselves, once
      if (!gate.late(tt)) return;
      var hit = underFinger(tt); if (hit) { pressFor(hit); gate.pressed(Date.now()); }
    }, 120);
  }, true);
  window.addEventListener('click', function (e) {
    if (tapSelf) return;
    var tg = e.target, gone = !!(tg && tg.closest && tg.closest('dialog') && !tg.closest('dialog[open]')),
      onControl = !!(tg && tg.closest && tg.closest('button, a, input, select, textarea, label, summary, [role="button"]'));   // a sheet's own tabindex="-1" is not a control
    var tt = gate.at(), how = gate.click(Date.now(), gone, onControl);
    var hit = how === 'route' ? underFinger(tt) : null;
    if (how === 'pass' || (how === 'route' && !hit && !gone)) return;   // nothing better under the finger: the click stays where it landed (a square of the map, say)
    e.preventDefault(); e.stopPropagation();
    if (hit) pressFor(hit);
  }, true);
  /* A page opened from the menu slides in from the side, over the menu; Back slides it away the same way. */
  /* Any sheet opened from another sheet slides in with a Back to the one it came from (and that one keeps its own Back). */
  function topDlg(but) {
    var t = null;
    document.querySelectorAll('dialog[open]').forEach(function (x) { if (x !== but && !x.classList.contains('closing') && (!t || +x.dataset.openedAt > +t.dataset.openedAt)) t = x; });
    return t;
  }
  function pushDlg(id) {
    var d = $(id);
    if (d.open && !d.classList.contains('closing')) { openDlg(id); return; }
    var m = topDlg(d);
    d.dataset.back = !m ? '' : m.id === 'dlgMenu' ? 'menu' : m.id === 'dlgDone' ? 'done' : m.id;
    d._panel = m && m.id === 'dlgMenu' ? m.dataset.panel : m ? m._panel : '';
    d._fromBack = m ? m.dataset.back || '' : '';
    if (m) { m.classList.add('swap'); closeDlg(m); }
    openDlg(id, m ? 'push' : '');
  }
  function sheetBack(d) {
    var to = d.dataset.back;
    d.dataset.back = ''; d.classList.add('pop'); closeDlg(d);
    if (to === 'done') { $('dlgDone')._how = 'pushback'; openDone(); }   // Badges opened from the results go back to the results
    else if (to !== 'menu' && $(to) && $(to).tagName === 'DIALOG') { var x = $(to); x.dataset.back = d._fromBack || ''; x._panel = d._panel; openDlg(to, 'pushback'); }
    else { menuPanel(d._panel || 'home'); openDlg('dlgMenu', 'pushback'); }
    backArm();
  }
  /* The phone's Back button closes the open sheet instead of leaving the game: one history step stands for "a sheet is open". */
  var backSkip = false;
  function backArm() { try { if (!(history.state && history.state.rd)) history.pushState({ rd: 1 }, ''); } catch (e) {} }
  window.addEventListener('popstate', function () {
    if (backSkip) { backSkip = false; if (document.querySelector('dialog[open]:not(.closing)')) backArm(); return; }   // Build 137: a sheet opened before our step back landed keeps its Back step
    var open = Array.prototype.slice.call(document.querySelectorAll('dialog[open]:not(.closing)'));
    if (!open.length) return;
    open.sort(function (a, b) { return (+b.dataset.openedAt || 0) - (+a.dataset.openedAt || 0); });
    var top = open[0];
    if (top.id === 'dlgMenu' && top.dataset.panel && top.dataset.panel !== 'home') { menuPanel('home'); backArm(); return; }
    if (top.dataset.back) { sheetBack(top); return; }   // Back from a page opened in the menu returns to the menu
    closeDlg(top);
    if (open.length > 1) backArm();
  });
  document.querySelectorAll('dialog').forEach(function (d) { d.addEventListener('close', function () {
    setTimeout(function () {   // the last sheet closed some other way: drop our history step so Back works normally again
      if (!document.querySelector('dialog[open]') && history.state && history.state.rd) { backSkip = true; history.back(); }
    }, 0);
  }); });
  document.querySelectorAll('dialog').forEach(function (d, i) {   // every sheet gets its heading as its name
    var h = d.querySelector('h2'); if (!h || d.hasAttribute('aria-labelledby')) return;
    if (!h.id) h.id = 'dlgh' + i; d.setAttribute('aria-labelledby', h.id);
  });
  function syncDlg() {   // the solve clock only runs while the map itself is in front of you
    var open = !!document.querySelector('dialog[open]');
    document.body.classList.toggle('dlgopen', open);
    document.documentElement.classList.toggle('dlgopen', open);   // the page under a sheet doesn't scroll
    if (!open && topAfterSheet) { if (Date.now() - topAfterSheet < 4000) toTop(); topAfterSheet = 0; }
    if (!open && practice && practice.rush && !rush) backFromRush();   // Build 138: a finished Rush map stays behind its results until every sheet is closed (Play again starts a new run instead)
    barTo(300);
    if (open || splashOn) pauseMapClock(); else if (!mapOpenedAt) startMapClock();
    if (rush && rush.endAtSet) {   // Rush stops while any sheet (How to play, the menu) is open: the clock and the quick-clear timer both wait
      if (open && !rush.pausedAt) { if (!document.hidden && !anim && !rush.busy) rush.left = Math.max(0, rush.endAt - Date.now()); rush.pausedAt = Date.now(); }   // during a pour the clock is already held
      else if (!open && rush.pausedAt) { if (rush.mapAt && !rush.pourAt) rush.mapAt += Date.now() - rush.pausedAt; rush.pausedAt = 0; rush.endAt = Date.now() + rush.left; }
    }
  }
  document.querySelectorAll('dialog').forEach(function (d) { d.addEventListener('close', function () {
    ['toast', 'topop'].forEach(function (id) { var el = $(id); if (el && d.contains(el)) { var on = el.matches && el.matches(':popover-open'); liveHost(el); if (on && el.showPopover) try { el.showPopover(); } catch (e) {} } });   // a closing sheet doesn't take the message with it
    setTimeout(syncDlg, 0);
  }); });

  var cdTimer = 0;
  function openDone() {
    window.__doneAt = Date.now();
    if (practice) return;
    renderInstall();
    var k = key, ts = trailState(k), tot = 0, won = 0, perf = 0, tiles = '';
    ORDER.forEach(function (d, n) {
      var m = mapInfo(d, k), open = mapOpen(d, k), g = m.perfect ? (m.tries === 1 ? 'S' : m.tries === 2 ? 'A' : 'B') : m.closed ? 'D' : '';
      if (m.tries) tot += m.best; if (m.perfect) { won++; perf++; }
      tiles += '<button class="tmap' + (d === diff ? ' on' : '') + (open && m.tries ? '' : ' off') + '" data-mapv="' + d + '" aria-pressed="' + (d === diff) + '"' + (m.tries ? '' : ' disabled') + '>' +
        '<span class="tg lvtg g' + (g || 'x') + '">' + lvPlant(d) + (m.perfect ? '<em>' + (m.tries === 1 ? ICO.star : ICO.ok) + '</em>' : m.closed ? '<em>' + ICO.no + '</em>' : open ? '' : '<em>' + ICO.lock + '</em>') + '</span>' +   // the level's plant, with how it went in a small badge (as on the greeting)
        '<b>' + DIFF[d].name + '</b> <small>' + (m.perfect ? (m.tries === 1 ? 'first try' : 'in ' + m.tries + ' tries') + ((store.get(dk(k, d), {}).ms) ? ' \u00B7 ' + clock(store.get(dk(k, d), {}).ms) : '') : m.tries ? m.best + ' of ' + m.par + ' fires' : open ? 'not played' : 'locked') + '</small>' + (m.tries && m.hints ? '<small class="tm-hint">with a hint</small>' : '') + '</button>';
    });
    $('doneMaps').innerHTML = tiles;
    var fresh = Object.keys(playedDays()).length < 3;   // Rush and Practice wait until day 3, so the first days stay about the daily map
    var hinted = ORDER.filter(function (d) { return mapInfo(d, k).hints; }).length;   // a hint is shown with the result, never hidden behind "first try"
    $('doneRank').textContent = ts.state === 'cleared' ? (!hinted && ORDER.every(function (d) { return mapInfo(d, key).tries === 1; }) ? 'Perfect day!' : 'All three cleared!') : ts.state === 'over' ? 'Done for today' : 'Today so far';
    var fl = ORDER.reduce(function (a, d) { return a + puzzleFor(k, d).par; }, 0), triesAll = ORDER.reduce(function (a, d) { return a + mapInfo(d, k).tries; }, 0);
    $('doneScore').innerHTML = FIRE_ICON + ' ' + tot + ' <small>of ' + fl + ' fires out</small>';
    $('doneSub').textContent = won + ' of 3 maps cleared \u00B7 ' + (won === 3 && triesAll === 3 ? 'all on the first try' : triesAll + (triesAll === 1 ? ' try' : ' tries') + ' in total') + (hinted ? ', with ' + (hinted === 1 ? 'a hint' : hinted + ' hints') : '');
    $('doneVerdict').textContent = ts.state === 'cleared' ? (triesAll === 3 && !hinted ? 'First try on every map. Perfect!' : 'Every fire is out! New maps at midnight.') :
      ts.state === 'over' ? 'Out of tries on ' + ts.lost.map(function (d) { return DIFF[d].name; }).join(', ').replace(/, ([^,]*)$/, ' and $1') + '.' :
      'Keep going: ' + DIFF[ts.at].name + ' is waiting.';
    $('doneVerdict').className = 'verdict ' + (ts.state === 'over' ? 'miss' : 'win');
    $('doneVerdict').hidden = ts.state === 'cleared';   // the title and the countdown already say it
    var fold = document.querySelector('#dlgDone details.more'); if (fold && ts.state === 'over') fold.open = true;   // after a loss the answer is the first thing you want
    showReward();
    var b = bestPour(); if (b) showBestWays(b, b.c >= P.par);
    $('doneMaps').onclick = function (e) {
      var t = e.target.closest('[data-mapv]'); if (!t || t.disabled) return;
      viewMap(t.dataset.mapv);
      document.querySelectorAll('.tmap').forEach(function (x) { x.classList.toggle('on', x === t); });
      var bb = bestPour(); if (bb) showBestWays(bb, bb.c >= P.par);
    };
    doneLeaderboard();
    $('shareLead').textContent = ts.state === 'cleared' ? 'You cleared today’s maps! Send your result to a friend and see how far they get.' : 'Send today’s maps to a friend and see how far they get.';
    var vsc = vsScore();
    $('doneVs').hidden = vsc === null;
    if (vsc !== null) $('doneVs').textContent = (b && b.c > vsc) ? 'You beat your friend\u2019s score of ' + vsc + ' on ' + DIFF[diff].name + '!' : 'Your friend put out ' + vsc + (vsc === 1 ? ' fire' : ' fires') + ' on ' + DIFF[diff].name + '.';
    var LS = lifeStats(), dw = $('doneWeek'), wk = daysHtml(dayStep(k, -6), 7, LS, tally());   // Build 139: the same strip and key as Stats (see daysHtml)
    var cnt = function (c) { return (wk.match(new RegExp('class="' + c + '[ "]', 'g')) || []).length; }, wGold = cnt('w-gold'), wGood = cnt('w-good');
    dw.classList.remove('week'); dw.classList.add('cal');
    dw.innerHTML = wk;
    dw.hidden = false;
    var wlg = document.querySelector('#dlgDone .weeklegend'); if (wlg) { weekKey(wlg, wk); wlg.hidden = dw.hidden; }   // no strip, no key for it
    var wtip = $('doneWeekTip'); if (!wtip && wlg) { wtip = document.createElement('p'); wtip.id = 'doneWeekTip'; wtip.className = 'cal-tip'; wtip.setAttribute('aria-live', 'polite'); wlg.insertAdjacentElement('afterend', wtip); dw.addEventListener('click', dayTip(dw, wtip)); }
    if (wtip) { wtip.textContent = tapWord() + ' a day to see how it went.'; wtip.hidden = dw.hidden; }
    dw.removeAttribute('role');   // the days are buttons now, each with its own label
    dw.setAttribute('aria-label', 'Last 7 days: ' + (wGold + wGood) + ' played, ' + wGold + ' with all 3 maps cleared');
    $('doneBonus').hidden = true;
    if (ts.state !== 'playing') store.set('trailSeen:' + k, true);
    openDlg('dlgDone');
    clearInterval(cdTimer);
    var cdEnd = R.nextLocalMidnight();   // fixed when the results open, so it stops at 0 instead of wrapping to 23:59
    var tick = function () {
      var s = Math.max(0, (cdEnd - Date.now()) / 1000 | 0);
      var pad = function (v) { return (v < 10 ? '0' : '') + v; };
      if (!s) { $('countdown').textContent = 'New maps are ready. Close this to play them.'; clearInterval(cdTimer); return; }
      $('countdown').innerHTML = 'New maps in <b>' + pad(s / 3600 | 0) + ':' + pad(s % 3600 / 60 | 0) + ':' + pad(s % 60) + '</b>';
      if (!$('dlgDone').open) clearInterval(cdTimer);
    };
    tick(); cdTimer = setInterval(tick, 1000);
  }
  /* Look at another map of today's levels (behind the results, or from the trail sheet) */
  function viewMap(d) {
    pauseMapClock();
    modeFx = d === diff ? 0 : ORDER.indexOf(d) > ORDER.indexOf(diff) ? 1 : -1;
    diff = d; settings.nums = numsPref(); applySettings();
    P = puzzleFor(key); W = P.w; missNote = 0;
    day = readDay(key, diff); dayOf = { k: key, d: diff };
    hintCells = Array.isArray(day.glow) ? day.glow.filter(function (c) { return c === (c | 0) && c >= 0 && c < W * W; }) : []; perfectSol = null;
    startBoard();
  }

  /* One map on the finish screen: switch between your river and the perfect one; every top setup
     is a tiny picture you can tap to watch on that same map. */
  var waysCache = {};
  function wayThumb(x) {
    var h = '';
    for (var i = 0; i < W * W; i++) {
      var cls = i === x.pour ? 's' : x.stones.indexOf(i) >= 0 ? 'k' : '';
      h += '<i' + (cls ? ' class="' + cls + '"' : '') + ' style="background:var(--h' + P.heights[i] + ')"></i>';
    }
    return '<span class="thumb" style="grid-template-columns:repeat(' + W + ',1fr)">' + h + '</span>';
  }
  function showBestWays(b, won) {
    var data = { list: [], perfect: 0, total: 0 };
    var stonesTxt = function (n) { return n ? n + (n === 1 ? ' stone' : ' stones') : 'no stones'; };
    var show = function (which, sol) {
      document.querySelectorAll('[data-rv]').forEach(function (x) { x.setAttribute('aria-pressed', x.dataset.rv === which); });
      requestAnimationFrame(segSlide);
      if (which === 'mine') { mountReplay($('doneReplay'), P, b); $('doneRvText').textContent = 'Your best try, step by step.'; }
      else {
        var x = sol || { pour: P.pour, stones: answerOf(P), count: P.par };
        mountReplay($('doneReplay'), P, { p: x.pour, s: x.stones, c: x.count });
        $('doneRvText').textContent = 'The answer: stones on these squares send water to every fire.';
      }
    };
    document.querySelectorAll('[data-rv]').forEach(function (x) { x.onclick = function () { show(x.dataset.rv); }; });
    show(won ? 'mine' : 'best');
    return;
  }

  /* Sharing is rewarded once a day (small, never pushy). */
  var missNote = 0;
  /* "0 of 3 fires out"; narrow phones show "0/3" so the status row stays on one line (screen readers still hear the words) */
  function parHtml(n) { return '<span class="sr">' + n + ' of ' + P.par + ' fires out</span><span aria-hidden="true">' + FIRE_ICON + ' <b>' + n + '</b><span class="parw"> of </span><span class="parn">/</span>' + P.par + '<span class="parw"> fires out</span></span>'; }   // screen readers get one plain sentence
  function markShared() {
    if (practice || store.get('sharedDay', '') === todayKey()) return;
    store.set('sharedDay', todayKey());
    var n = store.get('sharedDays', 0) + 1; store.set('sharedDays', n);
    var gift = 5;                                   // the same for everyone, whichever level is open
    store.set('xp', store.get('xp', 0) + gift);
    var have = store.get('badges', {});
    if (n >= 3 && !have.spreader) { have.spreader = key; store.set('badges', have); setTimeout(function () { badgeToast('spreader'); }, 1800); }
    render();
  }
  var HOWTO = 'Put stones in the water\u2019s way so it reaches every fire.';
  var SHARE_IC = '<svg class="bic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M8 11.5H6.5A2.5 2.5 0 0 0 4 14v4.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V14a2.5 2.5 0 0 0-2.5-2.5H16"/></svg>';
  /* The invite: what it is, why it's nice, where to play. Short enough to read in a chat bubble. */
  function inviteText() { return 'Runnel \uD83D\uDCA7 a daily water puzzle\nSteer the water with a few stones and put out every fire. Three new maps every day, free.\n\n' + SHARE_LINK; }
  function manualCopy(text) {
    $('ioText').value = text; $('ioText').readOnly = true;
    $('ioTitle').textContent = 'Copy and send'; $('ioHelp').textContent = tapWord() === 'Tap' ? 'Your phone blocked automatic copying. Press and hold the text below, choose Select all, then Copy.' : 'Your browser blocked automatic copying. The text below is selected: press Ctrl+C (Cmd+C on a Mac) to copy it.';
    $('ioGo').textContent = 'Close'; $('ioGo').dataset.act = 'close'; $('ioConfirm').hidden = true;
    $('ioText').oncopy = function () { $('ioText').oncopy = null; markShared(); };   // reward only once the text is really copied
    openDlg('dlgIO');
    try { $('ioText').focus(); $('ioText').select(); } catch (e) {}
  }
  /* Sharing opens a small card: what will be sent, then Copy or Share. So the message after always says what really
     happened: "Copied" for Copy, "Shared" for Share. The reward comes only once something was really copied or shared. */
  var sendText = '';
  function shareText(text, title, pic) {
    sendText = text;
    $('sendPic').hidden = !pic;   // today's result can go as words or as a picture, both from this one sheet
    $('sendTitle').textContent = title || 'Share';
    $('sendPrev').textContent = text;
    $('sendShare').hidden = !navigator.share; $('sendCopy').className = 'cta' + (navigator.share ? ' alt' : '');
    var c = $('sendPrev').parentNode; c.classList.remove('sendin'); void c.offsetWidth; c.classList.add('sendin');
    pushDlg('dlgSend');
  }
  $('sendPic').addEventListener('click', function () { openPostcard(); });
  function sendDone(msg) { closeDlg($('dlgSend')); toast(msg); markShared(); sfx('pour'); buzz(12); }
  $('sendCopy').addEventListener('click', function () {
    var t = sendText;
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { sendDone('Copied! Paste it in any chat.'); }, function () { closeDlg($('dlgSend')); manualCopy(t); });
    else { closeDlg($('dlgSend')); manualCopy(t); }
  });
  $('sendShare').addEventListener('click', function () {
    var t = sendText;
    navigator.share({ text: t }).then(function () { sendDone('Shared!'); }, function (e) { if (e && e.name !== 'AbortError') toast('Couldn’t open sharing here. Use Copy instead.'); });
  });
  function clock(ms) { var s = Math.max(1, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function share() {
    // Like Wordle and friends: a short title with the score, a spoiler-free grid, the link last on its own line.
    // One row per level, led by its mark (sprout, sapling, tree: the level grows); one square per try:
    // blue = every fire out, yellow = some, white = none. Each row ends with its tries, or X when it ran out.
    var tot = 0, all = 0, MARK = { b: '🌱', i: '🌿', p: '🌳' }, lines = ORDER.map(function (d) {
      var m = mapInfo(d, key), pz = puzzleFor(key, d), rec = store.get(dk(key, d), { pours: [] });
      all += pz.par; if (m.tries) tot += Math.max(0, m.best);
      var sq = rec.pours.map(function (x) { return x.c >= pz.par ? '🟦' : x.c ? '🟨' : '⬜'; }).join('');
      var tail = (m.perfect ? '  ' + (m.tries === 1 ? 'first try' : m.tries + ' of ' + triesFor(d, key) + ' tries') : m.closed ? '  X' : '') + (m.tries && m.hints ? (m.perfect || m.closed ? ', ' : '  ') + 'with a hint' : '');   // "2/4" read like a score, so the words say it
      return MARK[d] + ' ' + (sq || '🔒') + tail;
    });
    var ts = trailState(key), perfectDay = ts.state === 'cleared' && ORDER.every(function (d) { var mi = mapInfo(d, key); return mi.tries === 1 && !mi.hints; });
    var stk = lifeStats().streak;
    var badge = perfectDay ? ' ✨' : tot >= all ? ' 💧' : '';
    var text = 'Runnel #' + R.puzzleNumber(key) + ' · 🔥 ' + tot + ' of ' + all + ' fires out' + badge + '\n\n' + lines.join('\n') + '\n' + (stk > 1 ? '\n' + stk + '-day streak 🔥' : '') + '\n' + SHARE_LINK + '?' + R.puzzleNumber(key);   // a new address each day, so chat apps fetch a fresh preview
    shareText(text, 'Share today', true);
  }


  /* Wordle-style record: how many tries each finished map took (1, 2, 3, 4, or out of tries). */
  /* Every Stats number, the calendar and the tries chart come from one tally of the per-map records (core.js mapTally),
     so they can't disagree. */
  function tally() { return R.mapTally({ b: store.get('hist:b', {}), i: store.get('hist', {}), p: store.get('hist:p', {}) }, function (d, k) { return store.get(dk(k, d), null); }, todayKey(), triesFor); }
  function triesSpread(T) { T = T || tally(); var s = T.spread; return { 1: s[1], 2: s[2], 3: s[3], 4: s[4], x: s.x, maps: T.known, all: T.maps }; }
  function spreadHtml(mark, T) {
    var d = triesSpread(T);
    if (!d.maps) return '';
    var lbl = { 1: '1 try', 2: '2 tries', 3: '3 tries', 4: '4 tries', x: 'Not cleared' }, pc = function (n) { return Math.round(n / d.maps * 100); };
    return '<div class="spread" role="img" aria-label="Tries per map, out of ' + d.maps + (d.maps === 1 ? ' map: ' : ' maps: ') +
      ['1', '2', '3', '4', 'x'].map(function (k) { return lbl[k] + ', ' + d[k] + (d[k] === 1 ? ' map, ' : ' maps, ') + (d[k] ? pc(d[k]) : 0) + '%'; }).join('; ') + '">' + ['1', '2', '3', '4', 'x'].map(function (k) {   // Build 140: each row reads "7 maps, 70%" (the count and its share ran together as "770%")
      var n = d[k], w = n ? Math.max(4, pc(n)) : 0;   // one shared scale: the bar is the share of all your maps
      return '<div class="sp-row sp-' + k + (mark === k ? ' me' : '') + (n ? '' : ' zero') + '" aria-hidden="true"><span class="sp-l">' + lbl[k] + '</span><span class="sp-track"><i style="width:' + w + '%"></i></span><b class="sp-n">' + n + '<span class="sp-sr"> ' + (n === 1 ? 'map' : 'maps') + ', </span><small>' + (n ? pc(n) : 0) + '%</small></b></div>';
    }).join('') + '</div><p class="sp-note">' + (d.all > d.maps ? 'Based on ' + d.maps + ' of your ' + d.all + ' maps played (the oldest ones didn\u2019t keep how many tries they took).' : (d.maps === 1 ? 'Based on your 1 map played.' : 'Based on all ' + d.maps + ' maps played.')) + ' Not cleared: the tries ran out with a fire still burning.</p>';   // says plainly how it matches "Maps played" above
  }
  function renderDays(T) {
    T = T || tally();
    var L = lifeStats(), today = todayKey(), cell = function (v, l) { return '<div class="stat"><b>' + v + '</b><span>' + l + '</span></div>'; };
    var dys = function (n) { return n === 1 ? ' day' : ' days'; }, clear = T.allClear;
    $('daysGrid').innerHTML = statCell(L.total, L.total === 1 ? 'Day played' : 'Days played', 'cal', 'blue', 'Days you played at least one daily map.') +
      statCell(L.streak, 'Current streak', 'flame', 'fire', 'Days in a row you\u2019ve played. Every 7 days in a row earns a streak shield (you can hold 2): it covers a day you miss, so the streak carries on.' + (L.shields ? ' You have ' + L.shields + (L.shields === 1 ? ' shield.' : ' shields.') : ''), dys(L.streak), L.shields ? '\uD83D\uDEE1\uFE0F' + L.shields : '') +
      statCell(L.best, 'Longest streak', 'up', 'purple', 'Your most days in a row, ever.', dys(L.best)) +
      statCell(clear, clear === 1 ? 'All-clear day' : 'All-clear days', 'star', 'gold', 'Days you put out every fire on all 3 daily maps.');
    $('daysDef').textContent = '';
    // show only the weeks since you started (up to 4), so a new player doesn't see a big empty grid
    var since = L.first ? Math.round((Date.parse(today) - Date.parse(L.first)) / 864e5) : 0, rows = Math.min(4, Math.max(1, Math.ceil((since + 1) / 7)));
    var html = daysHtml(dayStep(today, -(rows * 7 - 1)), rows * 7, L, T);
    $('calGrid').innerHTML = html; weekKey($('calGrid').nextElementSibling, html); $('calTip').textContent = tapWord() + ' a day to see how it went.';
    $('calGrid').previousElementSibling.textContent = rows === 1 ? 'This week' : 'Last ' + rows + ' weeks'; $('calGrid').setAttribute('aria-label', 'Days you played ' + (rows === 1 ? 'this week' : 'in the last ' + rows + ' weeks'));
    var cg = $('calGrid'), few = L.total < 1; cg.hidden = few; cg.previousElementSibling.hidden = few; cg.nextElementSibling.hidden = few; $('calTip').hidden = few;
  }
  /* Build 139: one week strip for Stats and Results: the same day circles (a button each, the date inside, tap for how the
     day went) and the same key under them, so both screens look and read the same. Only days played on the day count;
     a Past days replay never does. */
  function daysHtml(start, n, L, T) {
    var today = todayKey(), html = '';
    for (var j = 0; j < n; j++) {
      var k = dayStep(start, j), v = L.set[k], before = !L.first || k < L.first;
      var sh = !v && L.used[k];
      var cls = k === today ? (v ? (v === 3 ? 'w-gold' : 'w-good') + ' w-today' : 'w-today') : v === 3 ? 'w-gold' : v ? 'w-good' : sh ? 'w-shield' : before ? 'w-before' : 'w-none';
      var dc = T.days[k] || { cleared: 0, open: 0 };
      var says = v === 3 ? 'all 3 maps cleared' : v ? 'played, ' + dc.cleared + ' of 3 cleared' + (dc.open ? ' so far' : '') : k === today ? 'not played yet' : sh ? 'missed, but a streak shield kept your streak' : before ? 'before you started' : 'no play';
      html += '<button type="button" class="' + cls + '" data-says="' + dayName(k) + (k === today ? ' (today)' : '') + ': ' + says + '" aria-label="' + dayName(k) + ': ' + says + '">' + Number(k.slice(8)) + '</button>';
    }
    return html;
  }
  function weekKey(el, html) {   // the key lists what the strip above it shows: the four marks always, "before you started" and "shield" only when there
    if (!el) return;
    var kh = '<span><i class="w-good"></i> played</span> <span><i class="w-gold"></i> all 3 cleared</span> <span><i class="w-none"></i> no play</span> <span><i class="w-today"></i> today</span>' +
      (html.indexOf('w-before') >= 0 ? ' <span class="lg-before"><i class="w-before"></i> before you started</span>' : '') +
      (html.indexOf('w-shield') >= 0 ? ' <span class="lg-shield"><i class="w-shield"></i> shield</span>' : '');
    if (el.innerHTML !== kh) el.innerHTML = kh;
    el.classList.add('weeklegend');
  }
  function dayTip(grid, tip) {   // a tap on a day says how it went, in the line under the key
    return function (e) { var b = e.target.closest('button'); if (!b) return; grid.querySelectorAll('.pick').forEach(function (x) { x.classList.remove('pick'); }); b.classList.add('pick'); tip.textContent = b.dataset.says; };
  }
  function dayName(k) { var d = new Date(Date.parse(k + 'T12:00:00')); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]; }
  /* Menu: a short list first; stats, settings and the rest open only when asked for. */
  var MENU_TITLES = { home: 'Menu', stats: 'Your stats', more: 'More to play', settings: 'Settings' };
  function menuPanel(name) {
    var d = $('dlgMenu');
    d.querySelectorAll('.mpanel').forEach(function (p) { var on = p.dataset.panel === name, was = !p.hidden; p.hidden = !on; if (on && !was) { p.classList.remove('pin'); void p.offsetWidth; p.classList.add('pin', name === 'home' ? 'back' : 'fwd'); p.classList.toggle('back', name === 'home'); } });   // panels slide in the way you're going
    if (d.dataset.panel && d.dataset.panel !== name) uiSound('swish');
    $('menuTitle').textContent = MENU_TITLES[name];
    $('menuBack').hidden = name === 'home';
    d.dataset.panel = name;
    var body = d.querySelector('.dlg-body'); if (body) body.scrollTop = 0;
    if (name === 'stats') renderStats();
    if (name === 'more') { var rb = store.get('rushBest', 0); $('rushNote').textContent = rb ? '90 seconds, one pour per map. Your best: ' + rb : '90 seconds, one pour per map'; }
    if (name === 'settings') { applySettings(); renderName(); showForget(); }
    if (name !== 'home') { try { $('menuTitle').focus({ preventScroll: true }); } catch (e) {} }
    else if (menuFrom) { var f = $(menuFrom); menuFrom = ''; if (f && usingKeys) try { f.focus({ preventScroll: true }); } catch (e) {} }   // only keyboard users need their place back; on touch it left a ring on the row
  }
  var menuFrom = '';
  function openMenu() { renderName();
    menuPanel('home');
    openDlg('dlgMenu');
  }
  var STAT_IC = {"cal": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"3\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>", "flame": "<path d=\"M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8a7 7 0 0 0 7 7z\"/>", "up": "<path d=\"M3 17l6-6 4 4 8-8M15 7h6v6\"/>", "star": "<path d=\"m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z\"/>", "map": "<path d=\"M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z\"/><path d=\"M9 4v14M15 6v14\"/>", "drop": "<path d=\"M12 3c-3 4.5-6 7.5-6 11a6 6 0 0 0 12 0c0-3.5-3-6.5-6-11z\"/>", "target": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"5\"/><circle cx=\"12\" cy=\"12\" r=\"1.5\"/>", "x": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m9 9 6 6M15 9l-6 6\"/>"};
  /* A stat card: the number, its unit, a plain label, and one line saying what it counts (tap to read it). */
  function statCell(v, l, ic, tone, def, unit, sub) { return '<button type="button" class="stat st-' + tone + '" data-def="' + def + '" aria-expanded="false"><i class="st-ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + STAT_IC[ic] + '</svg></i><b>' + v + (unit ? '<small>' + unit + '</small>' : '') + '</b><span>' + l + (sub ? ' <em>' + sub + '</em>' : '') + '</span></button>'; }
  function statTap(e) {
    var b = e.target.closest('.stat'), box = e.currentTarget, out = box.nextElementSibling; if (!b) return;
    var on = !b.classList.contains('on');
    box.querySelectorAll('.stat.on').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-expanded', 'false'); });
    if (on) { b.classList.add('on'); b.setAttribute('aria-expanded', 'true'); }
    out.textContent = on ? b.dataset.def : '';
  }
  function renderStats() {
    var T = tally();
    renderDays(T);
    applySettings();
    var won = T.won;
    var L = lifeStats(), none = !T.maps && !L.total; $('statsEmpty').hidden = !none; ['statsSum', 'daysTitle', 'statsTitle', 'statsGrid', 'daysGrid'].forEach(function (id) { $(id).hidden = none; }); document.querySelector('.daysbox').hidden = none;   // nothing to show yet: one friendly line, not a wall of zeros
    var of = function (n) { return T.maps ? n + '<small>/' + T.maps + '</small>' : '\u2013'; }, pct = function (n) { return T.maps ? Math.round(n / T.maps * 100) + '%' : ''; };
    $('statsSum').innerHTML = none ? '' : 'You\u2019ve played on <b>' + L.total + (L.total === 1 ? ' day' : ' days') + '</b>' + (T.maps ? ' and put out every fire on <b>' + won + ' of ' + T.maps + (T.maps === 1 ? ' map' : ' maps') + '</b>.' : '.');
    $('statsGrid').innerHTML = statCell(T.maps, T.maps === 1 ? 'Map played' : 'Maps played', 'map', 'blue', 'Daily maps you cleared or ran out of tries on.') +
      statCell(of(won), 'Cleared', 'drop', 'green', 'Maps where you put out every fire, in any number of tries.', '', pct(won)) +
      statCell(of(T.first), 'First try', 'target', 'gold', 'Maps where your very first pour put out every fire.', '', pct(T.first)) +
      statCell(T.lost, 'Not cleared', 'x', 'grey', 'Maps where the tries ran out with a fire still burning.');
    $('statsDef').textContent = '';
    var spr = spreadHtml(undefined, T); $('statsSpread').innerHTML = spr ? '<h3 class="st-h">Tries per map <small>All time</small></h3>' + spr : '';
  }

  /* How-to: three tiny boards that run the real rules, replaying on a loop while open. */
  var DEMOS = [
    { w: 4, h: [7, 3, 1, 1, 5, 7, 9, 2, 3, 3, 2, 2], pour: 0, stones: [], fires: [3, 10] },
    { w: 4, h: [7, 3, 1, 1, 5, 7, 9, 2, 3, 3, 2, 2], pour: 0, stones: [1], fires: [3, 10] },
    { w: 4, h: [4, 9, 4, 8, 3, 9, 3, 5, 2, 6, 2, 5], pour: 1, stones: [], fires: [8, 10] }   // the same 4 x 3 size as the other two
  ];
  var demoTimer = 0;
  function openHelp() {
    var sc = function (d) { var b = blurb(d).match(/(\d+) stones?/); return b ? +b[1] : 0; }, n1 = sc('b');
    $('fieldGuide').innerHTML = Object.keys(R.DNA).map(function (k) {
      return '<div class="dnacell">' + emblem(k) + '<span>' + R.DNA[k].name + '</span><small>' + R.DNA[k].line + '</small></div>';
    }).join('');
    pushDlg('dlgHelp');
    var boards = DEMOS.map(function (d, n) {
      var el = $('demo' + (n + 1)), list = [];
      el.innerHTML = '';
      el.style.gridTemplateColumns = 'repeat(' + d.w + ', minmax(0, 1fr))';
      d.h.forEach(function (v, i) { var c = makeCell(v, i, d.w, null, { spring: d.pour, flowers: d.fires || [] }); c.tabIndex = -1; el.appendChild(c); list.push(c); });
      var r = R.simulate(Int8Array.from(d.h), d.w, d.h.length / d.w, d.pour, d.stones);
      r.pour = d.pour;
      return { d: d, list: list, r: r };
    });
    var s = 0, longest = Math.max.apply(null, boards.map(function (b) { return b.r.steps.length; }));
    clearInterval(demoTimer);
    demoTimer = setInterval(function () {
      if (!$('dlgHelp').open) { clearInterval(demoTimer); return; }
      if (s === 0) boards.forEach(function (b) { b.list[0].parentNode.classList.remove('dfade'); });
      boards.forEach(function (b) {
        var shown = new Uint8Array(b.d.h.length);
        for (var k = 0; k < Math.min(s, b.r.steps.length); k++) b.r.steps[k].forEach(function (i) { shown[i] = 1; });
        paint(b.list, b.d.w, b.r, b.d.stones, shown, false);
      });
      if (s === longest + 3) boards.forEach(function (b) { b.list[0].parentNode.classList.add('dfade'); });   // hold the full river, fade it out
      s = s >= longest + 3 ? 0 : s + 1;   // then replay, fading in from Drip
    }, 380);
  }

  /* ---------- River DNA emblems (drawn from the shape names, same in app and postcard) ---------- */
  var EMBLEM = {
    straight: 'M6 20H34', meander: 'M6 10C20 10 20 30 34 30', fork: 'M6 20H18M18 20L34 8M18 20L34 32',
    confluence: 'M6 8L22 20M6 32L22 20M22 20H34', fan: 'M6 20H16M16 20L34 6M16 20H34M16 20L34 34',
    braided: 'M6 12C16 12 24 28 34 28M6 28C16 28 24 12 34 12'
  };
  function emblem(key) {
    return '<svg class="emblem" viewBox="0 0 40 40" aria-hidden="true"><path d="' + EMBLEM[key] + '" fill="none" stroke="var(--water)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* ---------- Flow Replay: play, pause and step through any river ---------- */
  function mountReplay(el, puz, pour) {
    if (el._rpStop) el._rpStop();          // the last replay's timer stops with it
    var w = puz.w, list = [], r = R.simulate(puz.heights, w, w, pour.p, pour.s);
    r.pour = pour.p;
    var n = r.steps.length, k = n, timer = 0;
    var dna = R.riverShape(r, w, w);
    var srTxt = puz.flowers ? R.wateredCount(r, puz.flowers) + ' of ' + puz.flowers.length + ' fires out.' : r.count + ' squares.';
    if (el._rp && el._rp.puz === puz && el.contains(el._rp.list[0])) {   // same map: keep the squares and buttons, only the water changes
      list = el._rp.list; el.querySelector('p.sr').textContent = srTxt;
      var rb = el.firstChild; rb.classList.remove('rpswap'); list.forEach(function (c) { c.classList.remove('bloom', 'outagain', 'wet', 'end'); }); rb.classList.add('nolerp'); requestAnimationFrame(function () { requestAnimationFrame(function () { rb.classList.remove('nolerp'); }); }); void rb.offsetWidth; rb.classList.add('rpswap');   // the burnt logs jump to their new corner, never glide across the square; every fire goes out again on the new river, not only the ones the last river missed
    } else {
      el.innerHTML = '<div class="mini rp-board" aria-hidden="true" inert style="grid-template-columns:repeat(' + w + ',minmax(0,1fr))"></div>' +
        '<div class="rp-ctl"><button data-rp="start" aria-label="Back to start">&#8676;</button><button data-rp="back" aria-label="Step back">&lsaquo;</button>' +
        '<button data-rp="play" class="rp-play" aria-label="Play">&#9654;</button><button data-rp="fwd" aria-label="Step forward">&rsaquo;</button>' +
        '<span class="rp-step" aria-live="polite"></span></div>' +
        '<p class="sr">' + srTxt + '</p>';
      var board = el.firstChild;
      Array.prototype.forEach.call(puz.heights, function (v, i) { var c = makeCell(v, i, w, puz.heights.feat, puz); c.tabIndex = -1; c.disabled = true; board.appendChild(c); list.push(c); });
      el._rp = { puz: puz, list: list };
    }
    function show() {
      var shown = new Uint8Array(w * w), cnt = 0;
      for (var j = 0; j < k; j++) r.steps[j].forEach(function (i) { shown[i] = 1; cnt++; });
      paint(list, w, r, pour.s, shown, false);
      var fw = 0; (puz.flowers || []).forEach(function (f) { if (shown[f]) fw++; });
      el.querySelector('.rp-step').textContent = puz.flowers ? fw + ' of ' + puz.flowers.length + ' fires out' : 'Step ' + k + '/' + n;
    }
    function stop() { if (timer && k < n) stopFlow(); clearInterval(timer); timer = 0; var b = el.querySelector('.rp-play'); if (b.getAttribute('aria-label') !== 'Play') { b.innerHTML = '&#9654;'; b.setAttribute('aria-label', 'Play'); } }
    el._rpStop = stop;
    function play() {
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { k = n; show(); return; }
      if (k >= n) k = 0;
      var b = el.querySelector('.rp-play'); b.innerHTML = '&#10074;&#10074;'; b.setAttribute('aria-label', 'Pause');
      flowSound(n - k, 240, 0.17);
      timer = setInterval(function () { k++; show(); if (k >= n) stop(); }, 240);   // an unhurried pace, so each stretch of river grows in smoothly
    }
    el.onclick = function (e) {
      var b = e.target.closest('[data-rp]'); if (!b) return;
      var a = b.dataset.rp;
      if (a === 'play') { if (timer) stop(); else play(); return; }
      stop();
      if (a === 'start') k = 0; else if (a === 'back') k = Math.max(0, k - 1); else if (a === 'fwd') k = Math.min(n, k + 1);
      show();
    };
    show();
    return { dna: dna, river: r };
  }

  /* ---------- River Postcard: a shareable picture of your day ---------- */
  var postcardFull = false, postcardFmt = 'post';
  function drawPostcard(full) {
    var b = bestPour(), r = runPour(b.p, b.s), dna = R.riverShape(r, W, W), rk = R.rank(b.c, P.par);
    var cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
    var g = cv.getContext('2d'), css = getComputedStyle(document.documentElement);
    var col = function (v) { return css.getPropertyValue(v).trim() || '#000'; };
    var F = '"Fredoka", system-ui, sans-serif';
    var rr = function (x, y, w, h, rad) { g.beginPath(); g.moveTo(x + rad, y); g.arcTo(x + w, y, x + w, y + h, rad); g.arcTo(x + w, y + h, x, y + h, rad); g.arcTo(x, y + h, x, y, rad); g.arcTo(x, y, x + w, y, rad); g.closePath(); };
    g.fillStyle = '#731D27'; g.fillRect(0, 0, 1080, 1350);
    rr(40, 40, 1000, 1270, 48); g.fillStyle = '#FFF4E6'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#3A1A12'; g.stroke();
    if (LOGO_IMG.complete && LOGO_IMG.naturalWidth) g.drawImage(LOGO_IMG, 96, 88, 104, 104); else drawLogo(g, 100, 92, 96, '#731D27');
    g.fillStyle = '#731D27'; g.font = '700 92px ' + F; g.fillText('Runnel', 214, 172);
    g.fillStyle = '#7A5A4E'; g.font = '500 40px ' + F; var pst = lifeStats().streak; g.fillText('#' + P.number + ' \u00B7 ' + (pst > 1 ? DIFF[diff].name + ' \u00B7 ' + pst + '-day streak' : dayName(key) + ' \u00B7 ' + DIFF[diff].name), 100, 240);   // a streak is the brag; the date is the fallback
    var gr = b.c >= P.par ? String(day.pours.length) : b.c + '/' + P.par, okW = b.c >= P.par;
    g.beginPath(); g.arc(930, 150, 62, 0, 7); g.fillStyle = okW ? (day.pours.length === 1 ? '#F5A623' : '#2F80D1') : '#E9D7BD'; g.fill();
    g.lineWidth = 8; g.strokeStyle = '#3A1A12'; g.stroke();
    g.fillStyle = okW && day.pours.length > 1 ? '#FFF4E6' : '#3A1A12'; g.font = '700 ' + (okW ? 76 : 50) + 'px ' + F; g.textAlign = 'center'; g.fillText(gr, 930, okW ? 177 : 168);
    g.font = '600 26px ' + F; g.fillStyle = '#7A5A4E'; g.fillText(okW ? (day.pours.length === 1 ? 'TRY' : 'TRIES') : 'FIRES OUT', 930, 245); g.textAlign = 'left';
    var bx = 170, by = 290, bs = 730, gap = 10, cs = (bs - gap * (W + 1)) / W;
    rr(bx - 14, by - 14, bs + 28, bs + 28, 34); g.fillStyle = '#E9D7BD'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#3A1A12'; g.stroke();
    if (!full) {
      // Spoiler-free: the river's DNA emblem and its real shape stats, never its position on the map.
      // a quiet tile pattern (no heights, so nothing is given away) under the river's shape
      for (var t = 0; t < W * W; t++) { rr(bx + gap + (t % W) * (cs + gap), by + gap + ((t / W) | 0) * (cs + gap), cs, cs, 14); g.fillStyle = (t % W + ((t / W) | 0)) % 2 ? '#DCC7A6' : '#E2CFB1'; g.fill(); }   // the real grid size, with no heights
      g.save(); g.translate(bx + 70, by + 60); g.scale(15, 15);
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = '#FFF4E6'; g.lineWidth = 7.5; g.stroke(new Path2D(EMBLEM[dna.key]));
      g.strokeStyle = '#2F80D1'; g.lineWidth = 5; g.stroke(new Path2D(EMBLEM[dna.key])); g.restore();
      rr(bx + 150, by + bs - 30, bs - 300, 64, 32); g.fillStyle = '#FFF4E6'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#3A1A12'; g.stroke();   // the label sits on the frame, clear of the grid
      g.fillStyle = '#3A1A12'; g.font = '600 36px ' + F; g.textAlign = 'center';
      var bits = [day.pours.indexOf(b) + 1 === 1 ? 'first try' : 'try ' + (day.pours.indexOf(b) + 1) + ' of ' + maxPours(), dna.forks + (dna.forks === 1 ? ' split' : ' splits')];
      g.fillText(bits.join(' \u00B7 '), bx + bs / 2, by + bs + 13); g.textAlign = 'left';
    }
    var cx = function (i) { return bx + gap + (i % W) * (cs + gap) + cs / 2; }, cy = function (i) { return by + gap + ((i / W) | 0) * (cs + gap) + cs / 2; };
    for (var i = 0; full && i < W * W; i++) {
      var x = cx(i) - cs / 2, y = cy(i) - cs / 2;
      rr(x, y, cs, cs, 14);
      g.fillStyle = col('--h' + P.heights[i]); g.fill();
      g.lineWidth = 4; g.strokeStyle = 'rgba(58,26,18,.5)'; g.stroke();
      if (full) { g.fillStyle = 'rgba(58,26,18,.28)'; g.fillRect(x + 4, y + cs - (P.heights[i] * 1.6 + 4), cs - 8, P.heights[i] * 1.6); }
      var ft = P.heights.feat;
      if (ft && ft.rock && ft.rock.indexOf(i) >= 0) {
        rr(x, y, cs, cs, 14); g.fillStyle = '#77716B'; g.fill();
        g.beginPath(); [[.18, .1], [.52, 0], [.86, .14], [1, .52], [.84, .92], [.44, 1], [.08, .84], [0, .4]].forEach(function (q, k) {
          var px = x + cs * .12 + q[0] * cs * .76, py = y + cs * .12 + q[1] * cs * .76; if (k) g.lineTo(px, py); else g.moveTo(px, py); });
        g.closePath(); g.fillStyle = '#5E5A56'; g.fill();
      }
      if (ft && ft.sink && ft.sink.indexOf(i) >= 0) {
        g.beginPath(); g.arc(x + cs / 2, y + cs / 2, cs * .32, 0, 7); g.fillStyle = '#2B5D8A'; g.fill();
        g.beginPath(); g.arc(x + cs / 2, y + cs / 2, cs * .17, 0, 7); g.fillStyle = '#0B1722'; g.fill();
      }
    }
    g.strokeStyle = SKIN.w; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = cs * 0.42;
    for (i = 0; full && i < W * W; i++) {
      if (!r.wet[i]) continue;
      [[1, -W], [2, W], [4, -1], [8, 1]].forEach(function (d) {
        if (r.inc[i] & d[0]) { g.beginPath(); g.moveTo(cx(i), cy(i)); g.lineTo(cx(i + d[1]), cy(i + d[1])); g.stroke(); }
      });
      g.beginPath(); g.arc(cx(i), cy(i), cs * 0.21, 0, 7); g.fillStyle = SKIN.w; g.fill();
    }
    if (full) { g.beginPath(); g.arc(cx(b.p), cy(b.p), cs * 0.34, 0, 7); g.fillStyle = SKIN.wd; g.fill(); g.lineWidth = 8; g.strokeStyle = '#FFF4E6'; g.stroke(); }
    if (full) b.s.forEach(function (sx) { g.beginPath(); g.arc(cx(sx), cy(sx), cs * 0.36, 0, 7); g.fillStyle = SKIN.st; g.fill(); g.lineWidth = 7; g.strokeStyle = SKIN.edge; g.stroke(); });
    g.fillStyle = '#3A1A12'; g.font = '700 120px ' + F; g.fillText(b.c + '', 100, 1160);
    var sw = g.measureText(b.c + '').width;
    g.fillStyle = '#7A5A4E'; g.font = '500 54px ' + F; g.fillText('/ ' + P.par, 110 + sw, 1160);
    var won = b.c >= winNeed(P.par);
    var firstTry = b.c >= P.par && day.pours.indexOf(b) === 0 && !day.hints;
    g.fillStyle = firstTry ? '#B86E00' : won ? '#1F7A45' : '#731D27'; g.font = '700 60px ' + F; g.textAlign = 'right'; g.fillText(firstTry ? 'Perfect!' : won ? 'Cleared!' : b.c ? 'So close' : 'Out of tries', 980, 1110);   // "Perfect" only for a first-try win with no hint
    g.fillStyle = '#7A5A4E'; g.font = '600 40px ' + F; g.fillText(DIFF[diff].lvl + ' map', 980, 1165); g.textAlign = 'left';
    // the win bar, with its win mark
    rr(100, 1200, 880, 26, 13); g.fillStyle = '#E9D7BD'; g.fill();
    rr(100, 1200, Math.max(26, 880 * Math.min(1, b.c / P.par)), 26, 13); g.fillStyle = b.c >= P.par ? '#F5A623' : won ? '#2F9E5B' : '#2F80D1'; g.fill();
    rr(100, 1200, 880, 26, 13); g.lineWidth = 4; g.strokeStyle = '#3A1A12'; g.stroke();
    g.fillStyle = '#7A5A4E'; g.font = '500 36px ' + F; g.fillText(full ? 'Full map · spoiler' : 'Spoiler-free', 100, 1275);
    g.textAlign = 'right'; g.fillText(SHARE_URL, 980, 1275); g.textAlign = 'left';
    return cv;
  }
  var LOGO_IMG = new Image(); LOGO_IMG.crossOrigin = 'anonymous'; LOGO_IMG.src = 'icons/logo-light.png?v=106';   // so a copy served from a CDN can't block saving the picture
  /* The Runnel logo, drawn for pictures: tile frame, 3x3 map, river */
  function drawLogo(g, x, y, s, frame) {
    var u = s / 48, rr = function (a, b, w, h, rad) { g.beginPath(); g.moveTo(a + rad, b); g.arcTo(a + w, b, a + w, b + h, rad); g.arcTo(a + w, b + h, a, b + h, rad); g.arcTo(a, b + h, a, b, rad); g.arcTo(a, b, a + w, b, rad); g.closePath(); };
    rr(x + 1.5 * u, y + 1.5 * u, 45 * u, 45 * u, 11 * u); g.fillStyle = frame; g.fill(); g.lineWidth = 2.5 * u; g.strokeStyle = '#3A1A12'; g.stroke();
    var tc = ['#F2DDB0', '#B5C46E', '#9DB862', '#E6CB94', '#A9BF67', '#4F8A3C', '#A3BA63', '#7FA552', '#2F6B3A'];
    for (var k = 0; k < 9; k++) { rr(x + (6 + (k % 3) * 13.5) * u, y + (6 + ((k / 3) | 0) * 13.5) * u, 11 * u, 11 * u, 2.5 * u); g.fillStyle = tc[k]; g.fill(); }
    g.beginPath(); g.moveTo(x + 11.5 * u, y + 11.5 * u); g.lineTo(x + 25 * u, y + 11.5 * u); g.lineTo(x + 25 * u, y + 25 * u); g.lineTo(x + 38.5 * u, y + 25 * u); g.lineTo(x + 38.5 * u, y + 38.5 * u);
    g.lineWidth = 5.5 * u; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#2E7CD6'; g.stroke();
    g.beginPath(); g.arc(x + 11.5 * u, y + 11.5 * u, 4.6 * u, 0, 7); g.fillStyle = '#1D5FAE'; g.fill(); g.lineWidth = 1.6 * u; g.strokeStyle = '#FFF4E6'; g.stroke();
  }
  /* Picture shapes: Post (4:5), Square (1:1) and Story (9:16), all built from the same card. */
  function shaped(cv, fmt) {
    if (fmt === 'post') return cv;
    var out = document.createElement('canvas'), g = out.getContext('2d'), F = '"Fredoka", system-ui, sans-serif';
    out.width = 1080; out.height = fmt === 'square' ? 1080 : 1920;
    g.fillStyle = '#731D27'; g.fillRect(0, 0, out.width, out.height);
    if (fmt === 'square') { g.drawImage(cv, 108, 0, 864, 1080); return out; }
    g.fillStyle = '#FFF4E6'; g.textAlign = 'center';
    g.font = '700 70px ' + F; g.fillText(vsLine(), 540, 200);
    g.drawImage(cv, 0, 285);
    g.font = '500 44px ' + F; g.fillStyle = '#F5A623'; g.fillText('A new water puzzle every day', 540, 1745);
    g.fillStyle = '#FFF4E6'; g.fillText(SHARE_URL, 540, 1815);
    return out;
  }
  function vsLine() { var c = day.pours.length ? bestPour().c : 0; return c && c < P.par ? 'Can you beat ' + c + (c === 1 ? ' fire?' : ' fires?') : 'Can you put out every fire?'; }
  function openPostcard() {
    var go = function () {
      var cv = shaped(drawPostcard(postcardFull), postcardFmt);
      document.querySelectorAll('[data-fmt]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.fmt === postcardFmt); });
      $('pcImg').src = cv.toDataURL('image/png');
      $('pcImg').alt = 'Picture of your Runnel #' + P.number + ' result';
      document.querySelectorAll('[data-pc]').forEach(function (b) { b.setAttribute('aria-pressed', (b.dataset.pc === 'full') === postcardFull); });
      $('pcWarn').hidden = !postcardFull;
      pushDlg('dlgPostcard');
    };
    if (document.fonts && document.fonts.load) document.fonts.load('700 40px Fredoka').then(go, go); else go();
  }
  /* Save the picture straight to the phone: a real download (Android puts it in Downloads, which the gallery shows);
     on iPhone and iPad the share sheet's "Save Image" puts it in Photos. */
  function savePostcard() {
    var cv = shaped(drawPostcard(postcardFull), postcardFmt), name = 'runnel-' + P.number + (postcardFull ? '-map' : '') + '.png';
    var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    cv.toBlob(function (blob) {
      if (!blob) { toast(TAP === 'Tap' ? 'Press and hold the picture to save it.' : 'Right-click the picture to save it.'); return; }
      var file = window.File ? new File([blob], name, { type: 'image/png' }) : null;
      if (ios && file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).then(function () { toast('Saved.'); }, function () {}); return; }
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Saved. Find it in your gallery or Downloads.');
    }, 'image/png');
  }
  function sharePostcard() {
    var cv = shaped(drawPostcard(postcardFull), postcardFmt);
    cv.toBlob(function (blob) {
      var file = blob && window.File ? new File([blob], 'runnel-' + P.number + '.png', { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], text: HOWTO + ' ' + SHARE_LINK }).then(markShared, function () {});   // paid only when the picture was really shared
      } else {
        toast(TAP === 'Tap' ? 'Press and hold the picture to save or share it.' : 'Right-click the picture to save it.');
      }
    }, 'image/png');
  }

  /* ---------- River Atlas: your month of rivers, kept on this phone ---------- */
  var atlasMonth = null, puzCache = {};
  /* Daily maps come ready-made from maps/YYYY-MM.json (the same files the leaderboard checks against).
     If that download fails, a background worker builds them, so the screen never freezes. */
  /* Maps from CURVE_FROM are kept under v5, so no phone keeps a map made before the level curve. */
  function pzKey(d, k) { return (k >= R.GEN_FROM ? 'pz:v6:' : k >= R.CURVE_FROM ? 'pz:v5:' : 'pz:v4:') + d + k; }   // v6: the hardest-of-several maps
  function savePacked(k, d, m) {
    var u = R.unpackMap(m);
    store.set(pzKey(d, k), { w: u.w, h: Array.prototype.slice.call(u.heights), par: u.par, pour: u.spring, fl: u.flowers, k: u.stoneMax, f: u.heights.feat || null });
  }
  /* A downloaded map worth keeping: the right size and something to win (the files carry no answer since build 123). */
  function packedOk(m) { return !!(m && typeof m.h === 'string' && m.w > 0 && m.h.length === m.w * m.w && Array.isArray(m.flowers) && m.flowers.length && m.par > 0); }
  /* The stones that win this map. Maps no longer carry their answer, so it is worked out here, on this phone, the first
     time a hint or the answer is needed (no server needed, so a copy with no leaderboard still has hints), then kept on the map. */
  function answerOf(p) {
    if (!p) return [];
    if (!Array.isArray(p.stones)) p.stones = R.solveMap(p) || [];
    return p.stones;
  }
  /* A map saved on this phone, unless it is an older Pro map for a day that now has the harder Pro map. */
  function savedMap(d, k) {
    var sv = store.get(pzKey(d, k), null);
    return sv && d === 'p' && k >= R.PRO_FROM && k < R.CURVE_FROM && sv.k !== R.PRO.stones ? null : sv;
  }
  function missingMaps(k) { return ORDER.filter(function (d) { return !savedMap(d, k); }); }
  function ensureMaps(k, done) {
    var finished = false, finish = function () { if (!finished) { finished = true; setTimeout(done, 0); } };   // run outside the fetch promise so errors aren't swallowed
    if (!missingMaps(k).length || !window.fetch) return finish();
    var started = false;   // the 4 s timer and a late file must not both start a worker
    var viaWorker = function () {
      if (started) return; started = true;
      var need = missingMaps(k);
      if (!need.length) return finish();
      if (!window.Worker) return finish();                  // last resort: puzzleFor builds it itself
      try {
        var wk = new Worker('worker-gen.js'), left = need.length;
        wk.onmessage = function (e) { savePacked(e.data.k, e.data.d, e.data.m); if (--left === 0) { wk.terminate(); finish(); } };
        wk.onerror = function () { wk.terminate(); finish(); };
        need.forEach(function (d) { wk.postMessage({ k: k, d: d }); });
      } catch (e) { finish(); }
    };
    var timer = setTimeout(viaWorker, 4000);
    fetch('maps/' + k.slice(0, 7) + '.json?v=' + BUILD).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      clearTimeout(timer);
      if (j && j[k]) missingMaps(k).forEach(function (d) { if (packedOk(j[k][d])) savePacked(k, d, j[k][d]); });
      viaWorker();
    }).catch(function () { clearTimeout(timer); viaWorker(); });
  }
  function puzzleFor(k, d) {
    d = d || diff;
    var c = d + k;
    if (puzCache[c]) return puzCache[c];
    var saved = savedMap(d, k), p;
    if (saved && saved.h && saved.h.length === saved.w * saved.w) {
      p = { key: k, number: d === 'w' ? 0 : R.puzzleNumber(k), diff: d, w: saved.w, h: saved.w, heights: Int8Array.from(saved.h), par: saved.par, pour: saved.pour, spring: saved.pour, flowers: saved.fl, stoneMax: saved.k };   // no stones: answerOf works them out when needed
      if (saved.f) p.heights.feat = saved.f;
    } else {
      p = d === 'w' ? R.makeWeekly(k) : R.makeDaily(k, d);
      store.set(pzKey(d, k), { w: p.w, h: Array.prototype.slice.call(p.heights), par: p.par, pour: p.pour, fl: p.flowers, k: p.stoneMax, f: p.heights.feat || null });   // the answer is never stored
    }
    return (puzCache[c] = p);
  }
  function fingerprint(k, rec) {
    var b = null; rec.pours.forEach(function (x) { if (!b || x.c > b.c) b = x; });
    var pz = puzzleFor(k), r = R.simulate(pz.heights, pz.w, pz.w, b.p, b.s), w = pz.w, d = '';
    var c = function (i) { return ((i % w) * 10 + 5) + ' ' + (((i / w) | 0) * 10 + 5); };
    for (var i = 0; i < w * w; i++) if (r.wet[i]) {
      [[1, -w], [2, w], [4, -1], [8, 1]].forEach(function (q) { if (r.inc[i] & q[0]) d += 'M' + c(i) + 'L' + c(i + q[1]); });
      d += 'M' + c(i) + 'h0';
    }
    return '<svg viewBox="0 0 70 70" aria-hidden="true"><path d="' + d + '" stroke="var(--water)" stroke-width="5" stroke-linecap="round" fill="none"/></svg>';
  }
  function openAtlas(shift) {
    var now = new Date(Date.parse(todayKey()));
    if (!atlasMonth || !shift) atlasMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    else atlasMonth = new Date(Date.UTC(atlasMonth.getUTCFullYear(), atlasMonth.getUTCMonth() + shift, 1));
    var y = atlasMonth.getUTCFullYear(), m = atlasMonth.getUTCMonth();
    var names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    $('atlasTitle').textContent = names[m] + ' ' + y;
    var days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
    var html = '', played = 0;
    for (var i = 0; i < lead; i++) html += '<span></span>';
    for (var d = 1; d <= days; d++) {
      var k = y + '-' + (m < 9 ? '0' : '') + (m + 1) + '-' + (d < 10 ? '0' : '') + d;
      var rec = store.get(dk(k), null), has = rec && rec.pours && rec.pours.length && R.puzzleNumber(k) >= 1;
      if (has) played++;
      html += has ? '<button class="aday" data-day="' + k + '" data-d="' + diff + '" aria-label="' + dayName(k) + ', played on ' + DIFF[diff].name + '">' + fingerprint(k, rec) + '<i>' + d + '</i></button>'
        : '<span class="aday empty' + (k === todayKey() ? ' today' : '') + '"><i>' + d + '</i></span>';
    }
    $('atlasGrid').innerHTML = html;
    $('atlasInfo').textContent = played ? 'You played ' + played + ' of ' + days + ' days this month. ' + tapWord() + ' one to replay it.' : 'No days played this month yet. Each day you play adds one.';
    pushDlg('dlgAtlas');
  }
  function openDay(k, d) {   // d: the level that day was played on (the one the calendar was showing)
    d = DIFF[d] && d !== 'w' ? d : diff;
    var rec = store.get(dk(k, d), null); if (!rec) return;
    var b = null; rec.pours.forEach(function (x) { if (!b || x.c > b.c) b = x; });
    var pz = puzzleFor(k, d);
    $('dayTitle').textContent = dayName(k) + ' \u00B7 Runnel #' + pz.number;
    mountReplay($('dayReplay'), pz, b);
    $('dayInfo').innerHTML = 'Best: <b>' + b.c + '</b> of ' + pz.par + (pz.par === 1 ? ' fire' : ' fires') + ' \u00B7 ' + DIFF[d].name + ' level';
    pushDlg('dlgDay');
  }

  /* ---------- Export / restore progress (a copyable code) ---------- */
  // The code never carries this phone's secret leaderboard key: only a one-time ticket that moves the name to one other phone.
  var NOT_IN_CODE = { 'runnel:v1:dev': 1, 'runnel:v1:lastBackup': 1, 'runnel:v1:acct': 1, 'runnel:v1:outbox': 1, 'runnel:v1:keyRotated': 1 };
  function exportCode(ticket) {
    var data = {};
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('runnel:v1:') === 0 && !NOT_IN_CODE[k]) data[k] = localStorage.getItem(k); }); } catch (e) {}
    if (ticket) data._t = ticket;
    var av = acct(); if (av && av.av >= 0) data._av = av.av;   // the picture you chose comes along too
    return 'RUNNEL1:' + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  }
  function doExport() {
    var a = acct(), show = function (ticket, note) { $('ioText').value = exportCode(ticket); $('ioHelp').textContent = note; };
    $('ioText').value = ''; $('ioText').readOnly = true; $('ioText').oncopy = null;
    $('ioTitle').textContent = 'Move to another device';
    $('ioHelp').textContent = 'Making your code\u2026';
    if (a && a.uid && a.token) api('transfer', { uid: a.uid, token: a.token }).then(function (j) {
      if (j && j.ok && j.code) show(j.code, 'Paste this into Restore on your other device within 24 hours. It works once: your name moves there, and this device gets a new nickname. Don\u2019t share it.');
      else if (j && j.status === 410 && j.gone) { var ag = acct(); if (ag && ag.uid === a.uid) newId(); show(null, 'This code brings your progress. Your leaderboard data was deleted, so there\u2019s no name to move.'); }
      else show(null, 'This code brings your progress. Your leaderboard name stays here (try again when online to move it too).');
    }, function () { show(null, 'This code brings your progress. Your leaderboard name stays here (try again when online to move it too).'); });
    else show(null, 'This code brings your stats, badges and settings to another device.');
    $('ioGo').textContent = 'Copy code'; $('ioGo').dataset.act = 'copy'; $('ioConfirm').hidden = true;
    pushDlg('dlgIO');   // from the menu it slides in with a Back to where you were
  }
  function doRestorePrompt() {
    $('ioText').value = ''; $('ioText').readOnly = false; $('ioText').oncopy = null;
    $('ioTitle').textContent = 'Restore progress'; $('ioHelp').textContent = 'Paste a backup code. This replaces the progress on this device.';
    $('ioGo').textContent = 'Restore'; $('ioGo').dataset.act = 'restore'; $('ioConfirm').hidden = false; $('ioAgree').checked = false;
    pushDlg('dlgIO');   // from the menu it slides in with a Back to where you were
  }
  function ioGo() {
    if ($('ioGo').dataset.act === 'close') { closeDlg($('dlgIO')); return; }
    if ($('ioGo').dataset.act === 'copy') {
      var t = $('ioText'); t.select();
      if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(function () { toast('Backup code copied.'); }, function () { toast('Select the code and copy it.'); });
      return;
    }
    if (!$('ioAgree').checked) { toast('Tick the box to confirm replacing this device’s progress.'); return; }
    try {
      var raw = $('ioText').value.trim();
      if (raw.indexOf('RUNNEL1:') !== 0) throw 0;
      var data = JSON.parse(decodeURIComponent(escape(atob(raw.slice(8)))));
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw 0;
      var ticket = typeof data._t === 'string' && /^[0-9a-f]{24}$/.test(data._t) ? data._t : null;
      var okKey = /^runnel:v1:(gd:[bipw]:\d{4}-\d\d-\d\d|day:(b:|p:)?\d{4}-\d\d-\d\d|hist(:b|:p|:w)?|pz:(v[3456]:)?[bipw]\d{4}-\d\d-\d\d|xp|rushBest|rushRuns|dna|badges|friends|shield|pastWins|pastTried|pastTold|practiceTold|installAsk|bonusDay|diff|stoneSkin|waterSkin|sound|music|haptics|nums(:[bip])?|anim|arrows|contrast|seenHelp|practiceN|theme|large|calm|learned|trainPours|greetDay|sharedDays?|seenRocks(Day)?(:[\w-]+)?|seenHoles|trailSeen:[\d-]+|bonusN|pz:v[456]:[bip]?[\d-]+|vs(Hide)?:[\w:-]+|bonus:[\w:-]+|practiceWins|badgeQ)$/;
      var keys = Object.keys(data).filter(function (k) { return okKey.test(k); });   // unknown old keys are skipped
      if (!keys.length || keys.length > 5000) throw 0;
      keys.forEach(function (k) { if (typeof data[k] !== 'string' || data[k].length > 20000) throw 0; JSON.parse(data[k]); });
      store.set('lastBackup', exportCode());               // recovery copy of what was here before
      var mine = function () { return Object.keys(localStorage).filter(function (k) { return k.indexOf('runnel:v1:') === 0 && !NOT_IN_CODE[k]; }); };
      var before = {}; mine().forEach(function (k) { before[k] = localStorage.getItem(k); });
      mine().forEach(function (k) { localStorage.removeItem(k); });   // this phone's account and unsent scores stay unless a name moves here
      try { keys.forEach(function (k) { localStorage.setItem(k, data[k]); }); }
      catch (full) {   // storage full halfway: put this device's own progress back, never leave it half replaced
        mine().forEach(function (k) { localStorage.removeItem(k); });
        Object.keys(before).forEach(function (k) { try { localStorage.setItem(k, before[k]); } catch (e) {} });
        toast('Not enough storage on this device to restore that code. Nothing was changed.'); return;
      }
      closeDlg($('dlgIO')); diff = store.get('diff', 'i'); loadSettings(); applyTheme(); applyCosmetics();
      applySettings(); goToday(); helpIcon();   // a restored history can put How to play into the menu right away
      var pic = typeof data._av === 'number' && data._av >= 0 && data._av < AV_COUNT ? data._av : -1;
      var setPic = function () { var a = acct(); if (pic < 0 || !a || !a.uid) return; a.av = pic; store.set('acct', a); renderName(); };   // only onto a real account
      setPic();
      var next = hex(16);
      if (ticket) api('claim', { code: ticket, next: next }).then(function (j) {   // the name moves here; the old phone and any copy of the code stop working
        if (j && j.ok && j.uid) { store.set('acct', { uid: j.uid, token: next, name: j.name || null, num: j.num || undefined }); store.set('keyRotated', 1); setPic(); renderName(); toast('Progress restored. You are ' + (j.name || 'back on the leaderboard') + ' on this device now.'); }
        else toast('Progress restored. That code was already used, so you get a new nickname here.');
      }, function () { toast('Progress restored. Go online and restore again to bring your leaderboard name.'); });
      else toast('Progress restored.');
    } catch (e) { toast('That code didn’t work. Make sure you copied all of it, then try again.'); }
  }

  /* ---------- Daily bonus goal ---------- */
  var bonusCache = {};
  function bonusFor() { return null; }
  function bonusForOld() {
    var ck = diff + key;
    if (!(ck in bonusCache)) {
      var saved = store.get('bonus:' + ck, null);
      bonusCache[ck] = saved || R.bonusGoal(P);
      if (!saved && bonusCache[ck]) store.set('bonus:' + ck, bonusCache[ck]);
    }
    return bonusCache[ck];
  }

  /* ---------- Friend challenge links: #vs-<level>-<yyyymmdd>-<score> ---------- */
  var vs = null;
  function readChallenge() {
    var m = /^#vs-([bip])-(\d{4})(\d\d)(\d\d)-(\d{1,2})$/.exec(location.hash);
    if (!m) return false;
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    vs = { diff: m[1], key: m[2] + '-' + m[3] + '-' + m[4], score: +m[5] };
    if (vs.key !== todayKey()) { toast('That challenge was for another day\u2019s map. Here\u2019s today\u2019s!'); vs = null; return false; }
    store.set('vs:' + vs.diff + vs.key, vs.score);
    if (diff !== vs.diff) { diff = vs.diff; store.set('diff', diff); }
    return true;
  }
  function vsScore() { return store.get('vs:' + diff + key, null); }
  function renderVs() {
    var sc = practice ? null : vsScore(), bar = $('vsBar');
    bar.hidden = sc === null || store.get('vsHide:' + diff + key, false);
    if (sc !== null) $('vsText').textContent = (isDone() ? (bestPour().c > sc ? 'You beat your friend\u2019s score of ' : bestPour().c === sc ? 'You tied your friend\u2019s score of ' : 'Your friend\u2019s score of ') + sc + (isDone() && bestPour().c < sc ? ' still stands.' : '!') : 'A friend scored ' + sc + ' on this map. Can you beat it?');
  }
  function challengeUrl() {
    return SHARE_LINK + '#vs-' + diff + '-' + key.replace(/-/g, '') + '-' + (day.pours.length ? bestPour().c : 0);
  }

  /* ---------- Leaderboards (server checks every score by replaying it) ---------- */
  var API = '/api/', apiDown = false, apiDownT = 0;
  window.addEventListener('online', function () { apiDown = false; });
  function acct() { return store.get('acct', null); }
  /* This phone makes its own leaderboard id and secret key, so a resent first score can never make a second player. */
  function hex(n) { var b = new Uint8Array(n), o = ''; (window.crypto || window.msCrypto).getRandomValues(b); for (var i = 0; i < n; i++) o += (b[i] < 16 ? '0' : '') + b[i].toString(16); return o; }
  /* What a player reads when the server says no: our own friendly lines, never its raw text. Only the name checks
     ("That name is taken", ...) are passed on as they are, because they tell the player what to change. */
  var NAME_SAYS = /^(Use 3 to 16 letters|Please choose a different name|That name is taken)/;
  function serverSays(j, fallback, nameCheck) {
    if (j && j.status === 429) return 'That was a lot in a short time. Wait a few minutes, then try again.';
    if (nameCheck && j && typeof j.error === 'string' && NAME_SAYS.test(j.error)) return j.error;
    return fallback;
  }
  function myAcct(fresh) {
    var a = acct();
    if (fresh || !a || !a.uid || !a.token) { a = { uid: hex(8), token: hex(16), name: fresh ? null : (a && a.name) || null }; store.set('acct', a); store.set('keyRotated', 1); }   // a key made here was never inside a backup code, so it needs no swap
    return a;
  }
  /* A brand-new leaderboard id has no earlier maps on the server, so an Intermediate or Pro score waiting in the outbox would be
     refused ("Clear the earlier map first") and lost. So every waiting day goes again from its first try (core.js resendFromStart). */
  function rebuildOutbox() {
    var box = store.get('outbox', []);
    if (box.length) store.set('outbox', R.resendFromStart(box, function (d, k) { return store.get(dk(k, d), null); }, store.get('offBoard', '')));
  }
  function newId(rebuild) { myAcct(true); renderName(); if (rebuild !== false) rebuildOutbox(); }
  /* The key swap's reply was lost but the server took the new key: use it (keeps the name, picture and number). */
  function adoptPending() {
    var a = acct();
    if (!a || !a.pending || a.pending === a.token) return false;
    a.token = a.pending; delete a.pending; store.set('acct', a); return true;
  }
  var API_MS = 8000;   // a request that hangs longer is given up (a hung one would leave scores waiting forever)
  function api(path, body) {
    if (apiDown) return Promise.reject(new Error('down'));
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = 0;
    var opts = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {};
    if (ctl) opts.signal = ctl.signal;
    var req = fetch(API + path, opts)
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { if (!j || typeof j !== 'object') j = { ok: false }; if (r.status === 503 || r.status === 404 && !j.error) { apiDown = true; clearTimeout(apiDownT); apiDownT = setTimeout(function () { apiDown = false; }, 60000); } if (r.status >= 500) j = { ok: false }; j.status = r.status; return j; }); });
    // the timer gives up even where AbortController is missing (the request then just finishes unheard)
    var limit = new Promise(function (_, no) { tm = setTimeout(function () { if (ctl) try { ctl.abort(); } catch (e) {} no(new Error('timeout')); }, API_MS); });
    return Promise.race([req, limit]).then(function (j) { clearTimeout(tm); return j; }, function (e) { clearTimeout(tm); throw e; });   // a dropped connection is not a dead server: try again later
  }
  /* Scores go through a saved outbox, in order, so a bad connection or a closed tab never loses a try. */
  var flushing = false, rotating = false, forgetting = false;   // forgetting: a Delete is on its way, so nothing else is sent meanwhile
  function submitScore(r) {
    var box = store.get('outbox', []);
    if (store.get('offBoard', '') === key && diff !== 'w') return;   // they deleted their data today: today's maps stay off the board (the server can't see the earlier maps any more)
    box.push({ diff: diff, date: key, stones: r.stones.slice(), t: day.pours.length });   // t = which try this is, so a resend never counts twice
    store.set('outbox', box.slice(-100));   // a whole week of tries fits
    flushScores();
  }
  function rotateKey() {
    var a = acct();
    if (!a || !a.uid || !a.token || store.get('keyRotated', 0) || flushing || forgetting) return;
    rotating = true;   // scores wait, so none is sent with the old key mid-swap
    var next = a.pending || hex(16);
    a.pending = next; store.set('acct', a);   // saved before asking, so a lost reply can't strand this phone
    api('rotate', { uid: a.uid, token: a.token, next: next }).then(function (j) {
      var cur = acct();   // read again: a name or picture saved meanwhile stays, and a newer id is never written over
      if (j && j.ok && cur && cur.uid === a.uid) { if (!j.fresh) cur.token = next; delete cur.pending; store.set('acct', cur); }
      if (j && j.ok) store.set('keyRotated', 1);
      rotating = false; flushScores();
    }, function () { rotating = false; });
  }
  setTimeout(rotateKey, 4000);   // once per phone, quietly, after the game has loaded
  setTimeout(function () {   // has this phone's name moved to another phone? Then say so now, not at the next score
    var a = acct(); if (!a || !a.uid || !a.token || rotating || !store.get('keyRotated', 0)) return;
    api('check', { uid: a.uid, token: a.token }).then(function (j) {
      if (j && j.status === 401 && !(a.pending && a.pending !== a.token)) { newId(); toast('Your leaderboard name moved to another device. This one has a new nickname now.'); }
    }, function () {});
  }, 6000);
  function flushScores() {
    var box = store.get('outbox', []);
    if (flushing || rotating || forgetting || !box.length) return;
    if (apiDown) { retryFlush(); return; }   // the server said it's away: ask again in a minute, not only when the page is shown again
    var x = box[0], a = myAcct();
    flushing = true;
    api('score', { uid: a.uid, token: a.token, diff: x.diff, date: x.date, pour: 0, stones: x.stones, t: x.t }).then(function (j) {
      flushing = false;
      if (j && j.ok) store.set('hasRecords', true);
      if (j && j.ok && j.uid && j.token) store.set('acct', { uid: j.uid, token: j.token, name: a.name || null });
      if (j && j.status === 401) {
        if (adoptPending()) { flushScores(); return; }   // a key swap whose reply was lost
        var a1 = acct(); if (a1 && a1.uid === a.uid) newId();   // (another tab may have moved on already)
        toast('Your leaderboard name moved to another device. This one has a new nickname now.'); flushScores(); return;
      }
      if (j && j.status === 410 && j.gone) {   // this id was deleted (maybe a Delete whose reply never arrived): it never comes back, so start a new nickname
        var a2 = acct(), again = !x.re && (x.diff === 'w' || store.get('offBoard', '') !== x.date);   // ...and send these scores once more under it, instead of dropping them (a resent one never loops)
        if (a2 && a2.uid === a.uid) newId(again); else if (again) rebuildOutbox();
        if (again) { flushScores(); return; }
      }
      if (j && j.closed && !flushScores.toldLate) { flushScores.toldLate = true; toast('A late score from ' + (x.diff === 'w' ? 'an earlier week' : dayName(x.date)) + ' missed the leaderboard. It\u2019s still saved on this device.'); }   // dropped below: say so once, never silently
      if (j && j.status === 429) { retryFlush(); return; }   // too busy: keep the score and send it later
      if (j && (j.ok || (j.error && !apiDown))) { var b = store.get('outbox', []), sx = JSON.stringify(x), at = -1; for (var q = 0; q < b.length; q++) if (JSON.stringify(b[q]) === sx) { at = q; break; } if (at >= 0) b.splice(at, 1); store.set('outbox', b); flushScores(); }   // remove the score this request sent (another tab may have sent it already)   // sent, or refused for good (a 4xx)
      else retryFlush();   // a server hiccup: keep the score and try again later
    }, function () { flushing = false; retryFlush(); });
  }
  function retryFlush() { clearTimeout(retryFlush.t); retryFlush.t = setTimeout(flushScores, 61000); }
  window.addEventListener('online', flushScores);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) flushScores(); });
  function doneLeaderboard() {
    var box = $('doneLb'), a = acct();
    box.hidden = true;
    api('board?diff=t&date=' + key + (a ? '&uid=' + a.uid : '')).then(function (j) {
      if (!j || !j.ok || !j.top.length) return;
      var t = j.top[0], me = j.me, pct = me && j.total > 1 && me.below ? Math.floor(me.below / (j.total - 1) * 100) : 0;
      var tied = me ? (j.top || []).filter(function (x) { return x.rank === me.rank; }).length - 1 : 0;
      $('doneLbText').innerHTML = me ? (j.total === 1 ? '<b>First</b> on today\u2019s board' : '<b>' + (tied > 0 ? 'Tied #' : '#') + numHtml(me.rank) + '</b> of ' + numHtml(j.total) + ' today') : 'Today\u2019s leaderboard';
      box.hidden = false;
      if (me && me.rank <= 10 && j.total >= 10) { var hv = store.get('badges', {}); if (!hv.top10) { hv.top10 = key; store.set('badges', hv); badgeToast('top10'); } }
      if (me && me.rank === 1 && j.total >= 3) { var hb = store.get('badges', {}); if (!hb.champion) { hb.champion = key; store.set('badges', hb); badgeToast('champion'); } }
    }, function () {});
  }
  var boardDiff = 't', boardDay = 0;
  function segSlide() {                                   // the pill behind the pressed tab glides to it
    document.querySelectorAll('#dlgBoard .fmts, .pillseg').forEach(function (g) {
      var on = g.querySelector('[aria-pressed="true"]'), ind = g.querySelector('.seg-ind');
      if (!ind) { ind = document.createElement('i'); ind.className = 'seg-ind'; ind.setAttribute('aria-hidden', 'true'); g.insertBefore(ind, g.firstChild); }
      ind.style.opacity = on ? '' : '0';                // nothing pressed (the weekly list has no levels): no pill left behind
      if (!on || !on.offsetWidth) return;
      var first = !ind._ok; if (first) ind.style.transition = 'none';   // the first time it just sits there; after that it glides
      ind.style.width = on.offsetWidth + 'px'; ind.style.height = on.offsetHeight + 'px'; ind.style.transform = 'translate(' + on.offsetLeft + 'px,' + on.offsetTop + 'px)';
      if (first) { void ind.offsetWidth; ind.style.transition = ''; ind._ok = true; }
    });
  }
  window.addEventListener('resize', function () { requestAnimationFrame(segSlide); });
  document.addEventListener('toggle', function (e) { if (e.target.tagName === 'DETAILS' && e.target.open) requestAnimationFrame(segSlide); }, true);
  function openBoard(d, bday) {
    boardDiff = d || 't'; boardDay = bday || 0;
    closeDlg($('dlgDone'));
    renderName(); pushDlg('dlgBoard'); loadBoard(); requestAnimationFrame(function () { $('dlgBoard').classList.add('segready'); segSlide(); });
  }
  function loadBoard() {
    document.querySelectorAll('[data-bd]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.bd === boardDiff); });
    if (boardDay === 'all') boardDiff = 't';                // all time is one list: every level added up
    if (boardDay === 'week') boardDiff = 'w';               // the weekly challenge is one map: no levels
    else if (boardDiff === 'w') boardDiff = 't';
    document.querySelectorAll('[data-bd]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.bd === boardDiff); b.disabled = (boardDay === 'all' && b.dataset.bd !== 't') || boardDay === 'week'; });
    document.querySelectorAll('[data-bday]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.bday === String(boardDay))); });
    var k = boardDay === 'all' ? 'all' : boardDay === 'week' ? weekNow() : dayStep(todayKey(), boardDay), a = acct();
    $('boardList').classList.add('loading'); $('boardReplay').innerHTML = ''; $('boardHow').textContent = '';   // the old list stays (dimmed) until the new one arrives: the sheet never jumps
    if (!$('boardList').children.length) $('boardList').innerHTML = '<li class="lbskel"></li><li class="lbskel"></li><li class="lbskel"></li>';
    segSlide(); var ask = loadBoard.n = (loadBoard.n || 0) + 1;
    api('board?diff=' + boardDiff + '&date=' + k + (a ? '&uid=' + a.uid : '')).then(function (j) {
      if (ask !== loadBoard.n) return;                    // a newer tab was pressed meanwhile
      if (!j || !j.ok) throw j || 0;
      noteNum(j.num); $('dlgBoard').classList.remove('lbfail');
      $('boardList').classList.remove('loading'); $('boardList').classList.remove('swap'); void $('boardList').offsetWidth; $('boardList').classList.add('swap');
      var mine = boardDiff === 't' ? null : store.get(dk(k, boardDiff), null), finished = boardDiff !== 't' && (boardDay < 0 || (mine && (mine.done || mine.reward || mine.closed)));
      $('boardInfo').textContent = j.total ? j.total + (j.total === 1 ? ' player' : ' players') + (j.me ? ' \u00B7 you are #' + j.me.rank : '') +
        (boardDiff === 't' ? ' \u00B7 most fires out first, then fewest tries' : finished ? ' \u00B7 ' + tapWord().toLowerCase() + ' a name to see how they did it' : ' \u00B7 finish this map to see how others did it') : '';
      if (k === todayKey() && boardDiff !== 'w' && store.get('offBoard', '') === k) $('boardInfo').textContent = 'You deleted your data today, so your scores for today stay off this board. From tomorrow they count again.' + ($('boardInfo').textContent ? ' \u00B7 ' + $('boardInfo').textContent : '');
      $('boardList').innerHTML = j.top.map(function (r, n) {
        var tie = j.top.filter(function (x) { return x.rank === r.rank; }).length > 1;   // "=2" for shared places; gold, silver and bronze for the top 3
        return '<li><button class="lbrow' + (r.me ? ' me' : '') + (r.rank <= 3 ? ' top' + numHtml(r.rank) : '') + '" data-row="' + n + '"><span class="lbn">' + (tie ? '=' : '') + numHtml(r.rank) + '</span><img class="lbav" src="' + avSrc(r.av) + '" alt="" width="34" height="34" loading="lazy"><span class="lbname">' + esc(lbName(r)) + (r.me ? ' (you)' : '') + '</span>' + lbScore(r) + '</button></li>';
      }).join('') || '<li class="lbempty"><img src="' + avSrc(myAv()) + '" alt="" width="56" height="56"><b>No scores yet</b><span>' + (boardDay === 'all' || boardDay === 'week' || boardDay < 0 || finished || (boardDiff === 't' && trailState(todayKey()).state !== 'playing') ? 'Scores show here once players finish.' : 'Finish this map and you\u2019re first on the board.') + '</span></li>';
      $('boardList').onclick = function (e) {
        var b = e.target.closest('[data-row]'); if (!b) return;
        if (boardDiff === 't') { var rr2 = j.top[+b.dataset.row]; $('boardHow').textContent = lbName(rr2) + (rr2.pid ? ' (#' + rr2.pid + ')' : '') + ': ' + rr2.count + (rr2.count === 1 ? ' fire' : ' fires') + ' in ' + rr2.tries + (rr2.tries === 1 ? ' try' : ' tries') + '.' + (boardDay === 'all' ? '' : ' ' + tapWord() + ' a level above to watch their tries.'); return; }
        if (!finished) { $('boardHow').textContent = 'Finish this map first, so nothing gets spoiled.'; return; }
        var r = j.top[+b.dataset.row];
        if (!Array.isArray(r.stones)) { $('boardHow').textContent = 'Their stones show once you\u2019ve finished this map (from your fourth day of play), or a few days after it.'; return; }   // the server keeps answers hidden until then
        (boardDiff === 'w' ? ensureWeekly : ensureMaps)(k, function () {   // ready-made map file first, so the page never freezes building one
          mountReplay($('boardReplay'), puzzleFor(k, boardDiff), { p: r.pour, s: r.stones, c: r.count });
          $('boardHow').textContent = lbName(r) + '\u2019s try: ' + r.count + (r.count === 1 ? ' fire' : ' fires') + '. ' + tapWord() + ' \u25B6 to watch it.';
        });
      };
    }).catch(function (e) {   // a calm card with a way to try again, not bare text over an empty sheet
      if (ask !== loadBoard.n) return; $('boardList').classList.remove('loading'); $('boardInfo').textContent = ''; $('dlgBoard').classList.add('lbfail');
      var busy = !!(e && e.status === 429), head = busy ? 'Busy right now' : 'Can\u2019t reach the leaderboard', line = busy ? 'Try again in a minute.' : 'Your scores are saved on this device and are sent once it can be reached.';
      var again = loadBoard.retried, refocus = again || (document.activeElement && document.activeElement.id === 'boardRetry'); loadBoard.retried = false;
      $('boardList').innerHTML = '<li class="lbempty lberr"><span class="lberr-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.2 4.7 4.7 0 0 0 7 18.5z"/><path d="M12 9.5v4M12 16.4v.1"/></svg></span><b>' + head + '</b><span>' + line + '</span><button class="cta alt lbretry" type="button" id="boardRetry">Try again</button></li>';
      $('boardList').onclick = function (ev) { if (ev.target.closest('#boardRetry')) { apiDown = false; clearTimeout(apiDownT); loadBoard.retried = true; loadBoard(); } };   // Try again really asks the server again, even right after it said it was down
      if (refocus || $('dlgBoard').contains(document.activeElement)) try { $('boardRetry').focus({ preventScroll: true }); } catch (x) {}
      say(busy ? 'Busy right now. Try again in a minute.' : (again ? 'Still can\u2019t reach the leaderboard. ' : 'Can\u2019t reach the leaderboard. ') + line);
    });
  }
  /* Leaderboard rows: a friendly stand-in name for players who haven't chosen one, and a score that reads in words. */
  function lbName(r) { return r.name || r.alias || 'Anonymous'; }
  function lbScore(r) {
    return '<b class="lbs"><em class="fnum">' + numHtml(r.count) + '</em> <small>' + (r.count === 1 ? 'fire' : 'fires') + '</small>' + (r.tries ? ' <small>\u00B7</small> <em class="fnum">' + numHtml(r.tries) + '</em> <small>' + (r.tries === 1 ? 'try' : 'tries') + '</small>' : '') + '</b>';   // both numbers in one size and style
  }
  /* A number from the server, made safe to put in the page: always a plain whole number, never markup. */
  function numHtml(x) { var n = Number(x); return isFinite(n) ? String(Math.round(n)) : '0'; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  /* Same nickname the server gives a player with no name (functions/api aliasFor). */
  var NICK_A = ["Amber", "Ancient", "Autumn", "Bold", "Brave", "Breezy", "Bright", "Brisk", "Calm", "Clever", "Cloudy", "Cosmic", "Cosy", "Crisp", "Curious", "Daring", "Dewy", "Dusty", "Eager", "Early", "Earthy", "Fancy", "Fiery", "Fizzy", "Fluffy", "Foggy", "Frosty", "Gentle", "Gilded", "Glad", "Glowing", "Golden", "Grand", "Happy", "Hardy", "Hasty", "Hidden", "Humble", "Icy", "Jolly", "Keen", "Kind", "Lively", "Lucky", "Lunar", "Mellow", "Merry", "Mighty", "Misty", "Mossy", "Nimble", "Noble", "Olive", "Pebbly", "Peppy", "Plucky", "Polar", "Proud", "Quick", "Quiet", "Rainy", "Rapid", "Rosy", "Royal", "Rusty", "Sandy", "Shady", "Shiny", "Silent", "Silver", "Sleepy", "Smooth", "Snowy", "Solar", "Sparky", "Speedy", "Steady", "Stormy", "Sunny", "Swift", "Tidy", "Tiny", "Velvet", "Vivid", "Warm", "Wavy", "Wild", "Windy", "Wise", "Witty", "Woolly", "Zesty", "Zippy", "Cheery", "Dreamy", "Mild", "Lofty", "Sturdy", "Spotty", "Hushed"];
  var NICK_B = ["Otter", "Heron", "Frog", "Newt", "Beaver", "Trout", "Duck", "Salmon", "Turtle", "Swan", "Crab", "Moose", "Eel", "Vole", "Badger", "Bison", "Robin", "Wren", "Finch", "Falcon", "Hawk", "Owl", "Raven", "Crane", "Stork", "Puffin", "Seal", "Walrus", "Whale", "Dolphin", "Shark", "Squid", "Oyster", "Clam", "Lobster", "Shrimp", "Pike", "Carp", "Minnow", "Toad", "Gecko", "Lizard", "Iguana", "Koala", "Panda", "Lemur", "Llama", "Alpaca", "Camel", "Zebra", "Hippo", "Rhino", "Tiger", "Lion", "Lynx", "Puma", "Jaguar", "Ocelot", "Fox", "Wolf", "Coyote", "Hare", "Rabbit", "Mole", "Shrew", "Ferret", "Mink", "Marten", "Weasel", "Stoat", "Raccoon", "Skunk", "Possum", "Gopher", "Marmot", "Beetle", "Cricket", "Firefly", "Moth", "Bee", "Wasp", "Hornet", "Ant", "Snail", "Slug", "Pebble", "Brook", "River", "Canyon", "Glacier", "Meadow", "Willow", "Maple", "Cedar", "Birch", "Aspen", "Fern", "Lotus", "Comet", "Breeze"];
  /* Profile pictures: Open Peeps by Pablo Stanley (CC0), in icons/av/. Same default as the server (avFor). */
  var AV_COUNT = 40, pickAv = -1;
  function avFor(uid) { var h = 2166136261, u = String(uid || ''); for (var i = 0; i < u.length; i++) h = Math.imul(h ^ u.charCodeAt(i), 16777619) >>> 0; return (h >>> 4) % AV_COUNT; }
  function myAv() { var a = acct(); return a && a.av >= 0 && a.av < AV_COUNT ? a.av : avFor(a && a.uid); }
  var AV_VER = 2;   // bump when the pictures change, so phones fetch the new ones
  function avSrc(n) { return 'icons/av/' + ((n >= 0 && n < AV_COUNT ? n : 0) | 0) + '.webp?v=' + AV_VER; }
  /* Profile pictures: warm the cache once the page is idle, the player's own first, so menus and boards never wait on them */
  (function () {
    var go = function () { var order = [myAv()]; for (var i = 0; i < AV_COUNT; i++) if (i !== order[0]) order.push(i); order.forEach(function (n, k) { setTimeout(function () { var im = new Image(); im.decoding = 'async'; im.src = avSrc(n); }, k * 40); }); };
    try { (window.requestIdleCallback || function (f) { setTimeout(f, 1200); })(go, { timeout: 2500 }); } catch (e) {}
  })();
  function randomNick() {                              // a fresh nickname every press, short enough for the 16-letter limit
    for (var t = 0; t < 40; t++) {
      var n = NICK_A[Math.random() * NICK_A.length | 0] + ' ' + NICK_B[Math.random() * NICK_B.length | 0];
      if (n.length <= 16 && n !== $('nameInput').value) return n;
    }
    return 'River Fox';
  }
  var AV_PER = 15;   // pictures come in pages of 15 (five by three); swipe sideways for more
  function renderAvPick() {
    var box = $('avPick'), h = '', pages = Math.ceil(AV_COUNT / AV_PER), dots = '';
    for (var g = 0; g < pages; g++) {
      h += '<div class="avpg">';
      for (var k = g * AV_PER; k < Math.min(AV_COUNT, (g + 1) * AV_PER); k++) h += '<button type="button" role="radio" class="avopt" data-av="' + k + '" aria-checked="' + (k === pickAv) + '" aria-label="Picture ' + (k + 1) + '"><img src="' + avSrc(k) + '" alt="" width="52" height="52"' + (g ? ' loading="lazy"' : '') + '></button>';
      h += '</div>';
      dots += '<button type="button" data-avpg="' + g + '" aria-label="Pictures, page ' + (g + 1) + ' of ' + pages + '"></button>';
    }
    box.innerHTML = h; $('avDots').innerHTML = dots;
  }
  function avGo(g, instant) { var box = $('avPick'); requestAnimationFrame(function () { box.scrollTo({ left: g * box.clientWidth, behavior: instant ? 'instant' : 'smooth' }); avMark(g); }); }
  function avMark(g) {
    var pages = Math.ceil(AV_COUNT / AV_PER); g = Math.max(0, Math.min(pages - 1, g));
    $('avPage').textContent = 'Page ' + (g + 1) + ' of ' + pages;
    $('avDots').querySelectorAll('[data-avpg]').forEach(function (d) { d.setAttribute('aria-current', String(+d.dataset.avpg === g)); });
  }
  function aliasForNum(num) { var N = NICK_A.length * NICK_B.length, k = (Number(num) * 7919) % N; return NICK_A[k % NICK_A.length] + ' ' + NICK_B[Math.floor(k / NICK_A.length)]; }   // same as the server: one nickname per player number
  function myNum() { var a = acct(); return a && a.num ? a.num : 0; }
  function myAlias() { return myNum() ? aliasForNum(myNum()) : 'Your nickname'; }   // Build 136: a player whose number hasn't come back yet (a restored account) is never called new
  function noteNum(n) { var a = acct(); if (a && n && a.num !== n) { a.num = n; store.set('acct', a); renderName(); } }

  function renderName() { var a = acct(), nm = a && a.name ? a.name : a && a.uid ? myAlias() : '';
    if ($('mpAv').getAttribute('src') !== avSrc(myAv())) $('mpAv').src = avSrc(myAv());
    $('mpName').textContent = nm || 'Your profile'; $('mpPid').textContent = myNum() ? 'Player #' + myNum() : 'Picture, name and player number';
  }
  function saveName(name, again) {
    if (rotating) { setTimeout(function () { saveName(name, again); }, 250); return; }   // a key swap is on its way: send with the key it ends on
    var a = myAcct(), btn = $('nameSave');
    $('nameErr').textContent = ''; btn.disabled = true; btn.classList.add('busy');
    var done = function () { btn.disabled = false; btn.classList.remove('busy'); };
    api('name', { uid: a.uid, token: a.token, name: name, av: pickAv >= 0 ? pickAv : myAv() }).then(function (j) {
      if (j && j.status === 401 && adoptPending()) { done(); saveName(name, again); return; }   // a key swap whose reply was lost
      if (j && (j.status === 401 || j.status === 410) && !again) { newId(); done(); saveName(name, true); return; }   // this key stopped working, or this player was deleted: start again as a new player
      done();
      if (!j || !j.ok) { $('nameErr').textContent = serverSays(j, 'Couldn\u2019t save your name right now. Try again in a minute.', true); return; }
      var cur = acct(); cur = cur && cur.uid === j.uid ? cur : {};   // anything else kept on the account (a waiting key swap) stays
      cur.uid = j.uid; cur.token = j.token || cur.token || a.token; cur.name = j.name; cur.num = j.num || a.num; cur.av = j.av >= 0 ? j.av : (pickAv >= 0 ? pickAv : myAv());
      store.set('acct', cur);
      if (j.name) { var hv = store.get('badges', {}); if (!hv.named) { hv.named = key; store.set('badges', hv); badgeToast('named'); } }
      renderName(); var nb = $('dlgName').dataset.back; if (nb) sheetBack($('dlgName')); else closeDlg($('dlgName')); if (nb === 'dlgBoard' || $('dlgBoard').open) setTimeout(loadBoard, 260); toast(j.name ? 'Saved. You\u2019re ' + j.name + ' on leaderboards.' : 'Saved. You\u2019re ' + myAlias() + ' on leaderboards.');
    }, function () { done(); $('nameErr').textContent = 'Can\u2019t connect right now. Try again when you\u2019re online.'; });
  }

  /* ---------- Difficulty ---------- */
  function setDiff(d, announce) {
    if (!DIFF[d]) return;
    if (!mapOpen(d, todayKey())) { toast('Finish ' + DIFF[ORDER[ORDER.indexOf(d) - 1]].name + ' to open ' + DIFF[d].name + '.'); return; }
    modeFx = d === diff ? 0 : ORDER.indexOf(d) > ORDER.indexOf(diff) ? 1 : -1;
    diff = d; store.set('diff', d);
    settings.nums = numsPref(); applySettings();
    ['dlgDone'].forEach(function (id) { closeDlg($(id)); });
    loadDaily(true);
    if (announce) buzz(10);
  }

  /* ---------- Hints (Beginner): first the best place to pour, then a helpful stone ---------- */
  function useHint() {
    var used = day.hints || 0, hd = practice && practice.past ? practice.pd : diff;
    if (practice && !practice.past || used >= DIFF[hd].hints || isDone()) return;
    day.hints = used + 1; save();
    // keep the stones that belong to the answer, then place the next answer stone the water actually reaches
    var ans = answerOf(P), keep = day.stones.filter(function (x) { return ans.indexOf(x) >= 0; }), add = null;
    for (var q = 0; q < ans.length && add === null; q++) {
      var c = ans[q]; if (keep.indexOf(c) >= 0) continue;
      if (R.simulate(P.heights, W, W, P.spring, keep).wet[c]) add = c;
    }
    if (add === null) add = ans.filter(function (x) { return keep.indexOf(x) < 0; })[0];
    hintCells = add === undefined ? [] : [add];
    if (P.stoneMax === 1 && add !== undefined) {
      // Map 1 has one stone, so don't hand it over: glow the square where the water has to change direction
      var sim0 = R.simulate(P.heights, W, W, P.spring, []), stepOf = {}, nbs = [add - W, add + W, add % W ? add - 1 : -1, add % W < W - 1 ? add + 1 : -1];
      sim0.steps.forEach(function (layer, i) { layer.forEach(function (c) { if (stepOf[c] === undefined) stepOf[c] = i; }); });
      var turn, best = -1;   // the square the water reaches just before the answer square, so "right after the glowing one" is true
      nbs.forEach(function (c) { if (c >= 0 && c < W * W && stepOf[c] !== undefined && (stepOf[add] === undefined || stepOf[c] < stepOf[add]) && stepOf[c] > best) { best = stepOf[c]; turn = c; } });
      if (turn !== undefined) { hintCells = [turn]; hint('Hint: follow the water out of the glowing square. Put your stone on the very next square it flows into.'); }
      else hint('Hint: the stone belongs on the glowing square.');
    } else hint('Hint: one stone belongs on the glowing square. Work out the rest!');
    if (!practice) { day.glow = hintCells.slice(); save(); }
    buzz(15); chime(true);
    renderKeepHint();
  }
  function renderKeepHint() { var t = $('hint').textContent; render(); $('hint').textContent = t; }

  /* ---------- Rewards: drops, levels, unlocks, badges, river shapes ---------- */
  var RANK_PTS = { Trickle: 2, Brook: 4, Stream: 6, River: 9, Delta: 14 };
  var LEVELS = ['Spark', 'Bucket', 'Hose', 'Sprinkler', 'Rookie', 'Firefighter', 'Captain', 'Ranger', 'Chief', 'Smokejumper', 'Hotshot', 'Legend'];
  function levelOf(xp) {
    var lv = 0, need = 40;
    while (xp >= need && lv < LEVELS.length - 1) { xp -= need; lv++; need = 40 + lv * 20; }
    return { lv: lv, into: xp, need: need, name: LEVELS[lv], next: LEVELS[lv + 1] || '' };
  }
  /* Build 136: one reading of your rank, from your drops as they are now, for the results and the Collection alike */
  function rankNow() {
    var L = levelOf(store.get('xp', 0));
    L.title = 'Rank ' + (L.lv + 1) + ' \u00B7 ' + L.name;
    L.cap = L.next ? L.into + ' of ' + L.need + ' drops to Rank ' + (L.lv + 2) + ' \u00B7 ' + L.next : 'Top rank reached';
    L.pct = L.next ? Math.round(Math.min(1, L.into / L.need) * 100) : 100;
    return L;
  }
  var STONES = [
    { id: 'pebble', name: 'Pebble', c: '#8E8178', l: '#C4B9AF', k: '#62564F', e: '#4A3A33', lv: 0 }, { id: 'jade', name: 'Jade', c: '#5FA88A', lv: 1 },
    { id: 'ember', name: 'Ember', c: '#D9623B', lv: 3 }, { id: 'moon', name: 'Moonstone', c: '#B9C3D6', lv: 5 },
    { id: 'gold', name: 'Gold nugget', c: '#F5A623', badge: 'Lw3', old: 'delta3' }
  ];
  var WATERS = [
    { id: 'blue', name: 'Blue', c: '#2F80D1', d: '#1B5E9E', bank: '#0B3A70', sheen: '#D6EEFF', hi: '#E4F3FF', mid: '#7CC0FA', lv: 0 }, { id: 'glacier', name: 'Glacier', c: '#3BA7D4', d: '#1E7FA6', lv: 2 },
    { id: 'lagoon', name: 'Lagoon', c: '#1FA38A', d: '#137563', lv: 4 }, { id: 'aurora', name: 'Aurora', c: '#7B5CD6', d: '#5238A6', lv: 7 },
    { id: 'sunset', name: 'Sunset', c: '#E8743B', d: '#B84E1E', badge: 'spreader' }
  ];
  var BADGES = [
    { id: 'first', name: 'First drop', d: 'Pour water for the first time' },
    { id: 'day1', name: 'Day one', d: 'Finish a daily map' },
    { id: 'stream', name: 'Getting warm', d: 'Put out at least half the fires on a map' },
    { id: 'river', name: 'Fire tamer', d: 'Put out every fire on a map' },
    { id: 'delta', name: 'Steady hand', d: 'Put out every fire on a map in 2 tries or fewer' },
    { id: 'delta3', name: 'Hat trick', d: 'Put out every fire on 3 maps (unlocks the Gold nugget stone)' },
    { id: 'firsttry', name: 'First try', d: 'Put out every fire on your first try' },
    { id: 'streak3', name: 'Three days flowing', d: 'A 3-day streak' },
    { id: 'streak7', name: 'Week of water', d: 'A 7-day streak' },
    { id: 'dna3', hide: 1, name: 'Shape spotter', d: 'Make 3 different water shapes' },
    { id: 'dna6', hide: 1, name: 'Explorer', d: 'Make all 6 water shapes' },
    { id: 'pro', name: 'Pro at last', d: 'Reach Pro' },
    { id: 'prodelta', name: 'Summit', d: 'Put out every fire on Pro' },
    { id: 'nohint', name: 'On my own', d: 'Clear Beginner without a hint' },
    { id: 'bonus3', hide: 1, name: 'Bonus hunter', d: 'Complete 3 daily bonus goals' },
    { id: 'friend', name: 'Rival', d: 'Beat a friend\u2019s challenge score' },
    { id: 'win1', name: 'Off the mark', d: 'Clear your first daily map' },
    { id: 'win7', name: 'Seven wins', d: 'Clear 7 daily maps' },
    { id: 'gradeA', hide: 1, name: 'Straight A', d: '' },
    { id: 'sinkpro', name: 'Into the deep', d: 'Send water into a hole' },
    { id: 'rocks', name: 'Around the rocks', d: 'Clear Intermediate or Pro' },
    { id: 'long30', name: 'Long haul', d: 'Cover 30+ squares with water in one pour' },
    { id: 'early', name: 'Early riser', d: 'Finish a map before 8 in the morning' },
    { id: 'night', name: 'Night owl', d: 'Finish a map after 10 at night' },
    { id: 'comeback', name: 'Welcome back', d: 'Play again after missing a day' },
    { id: 'days10', name: 'Ten days', d: 'Play on 10 different days' },
    { id: 'days30', name: 'Regular', d: 'Play on 30 different days' },
    { id: 'named', name: 'Name on the map', d: 'Choose a leaderboard name' },
    { id: 'top10', name: 'Top ten', d: 'Reach the top 10 of a daily leaderboard' },
    { id: 'champion', name: 'Champion of the day', d: 'Be #1 on a daily leaderboard (3+ players)' },
    { id: 'rush100', name: 'Rush hour', d: 'Score 600+ in Rush' },
    { id: 'rush200', name: 'White water', d: 'Score 1,200+ in Rush' },
    { id: 'combo5', name: 'On a roll', d: 'Put out every fire 5 maps in a row in Rush' },
    { id: 'spreader', name: 'Messenger', d: 'Share Runnel on 3 different days (unlocks Sunset water)' },
    { id: 'all3', name: 'Triple tide', d: 'Finish all 3 daily maps on the same day' }
  ];
  /* Badges: a few that mean something, in four shelves, each with a Lucide icon (ISC licence, vendor/LUCIDE-LICENSE.txt) */
  var BADGE_ICON = {"weekly": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"15\" rx=\"3\"/><path d=\"M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4\"/>", "shield": "<path d=\"M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z\"/><path d=\"M9 12l2 2 4-4\"/>", "river": "<path d=\"M12 2c1 3 2.5 3.5 3.5 4.5A5 5 0 0 1 17 10a5 5 0 1 1-10 0c0-.3 0-.6.1-.9a2 2 0 1 0 3.3-2C8 4.5 11 2 12 2\" /> <path d=\"m5 22 14-4\" /> <path d=\"m5 18 14 4\" />", "firsttry": "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <circle cx=\"12\" cy=\"12\" r=\"6\" /> <circle cx=\"12\" cy=\"12\" r=\"2\" />", "prodelta": "<path d=\"m4.557 12.585 3.161 3.1a1 1 0 0 0 1.475-.082l1.835-2.248a1 1 0 0 1 1.49-.068l1.407 1.438a1 1 0 0 0 1.347.076l3.821-3.114\" /> <path d=\"M9.895 2.553a1 1 0 0 0-1.777-.021l-.06.135-6 17A1 1 0 0 0 3.001 21h18a1 1 0 0 0 .941-1.336l-5-14a1 1 0 0 0-1.717-.296l-1.208 1.993a1 1 0 0 1-1.752-.067z\" />", "streak3": "<path d=\"M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4\" />", "streak7": "<path d=\"M8 2v3\" /> <path d=\"M16 2v3\" /> <rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" /> <path d=\"M3 9h18\" /> <path d=\"m9 15 2 2 4-4\" />", "days10": "<path d=\"M8 2v3\" /> <path d=\"M16 2v3\" /> <rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" /> <path d=\"M3 9h18\" /> <path d=\"M8 13h.01\" /> <path d=\"M12 13h.01\" /> <path d=\"M16 13h.01\" /> <path d=\"M8 17h.01\" /> <path d=\"M12 17h.01\" /> <path d=\"M16 17h.01\" />", "days30": "<path d=\"M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15\" /> <path d=\"M11 12 5.12 2.2\" /> <path d=\"m13 12 5.88-9.8\" /> <path d=\"M8 7h8\" /> <circle cx=\"12\" cy=\"17\" r=\"5\" /> <path d=\"M12 18v-2h-.5\" />", "rush100": "<line x1=\"10\" x2=\"14\" y1=\"2\" y2=\"2\" /> <line x1=\"12\" x2=\"15\" y1=\"14\" y2=\"11\" /> <circle cx=\"12\" cy=\"14\" r=\"8\" />", "rush200": "<path d=\"M2 12q2.5 2 5 0t5 0 5 0 5 0\" /> <path d=\"M2 19q2.5 2 5 0t5 0 5 0 5 0\" /> <path d=\"M2 5q2.5 2 5 0t5 0 5 0 5 0\" />", "combo5": "<path d=\"M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z\" />", "named": "<path d=\"M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76\" /> <path d=\"m16 9-5.5 5.5L8 12\" />", "top10": "<path d=\"M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2\" /> <path d=\"M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2\" /> <path d=\"M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3\" /> <path d=\"M4 22h16\" /> <path d=\"M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z\" /> <path d=\"M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3\" />", "champion": "<path d=\"M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z\" /> <path d=\"M5 21h14\" />", "friend": "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\" /> <path d=\"M16 3.128a4 4 0 0 1 0 7.744\" /> <path d=\"M22 21v-2a4 4 0 0 0-3-3.87\" /> <circle cx=\"9\" cy=\"7\" r=\"4\" />", "spreader": "<circle cx=\"18\" cy=\"5\" r=\"3\" /> <circle cx=\"6\" cy=\"12\" r=\"3\" /> <circle cx=\"18\" cy=\"19\" r=\"3\" /> <line x1=\"8.59\" x2=\"15.42\" y1=\"13.51\" y2=\"17.49\" /> <line x1=\"15.41\" x2=\"8.59\" y1=\"6.51\" y2=\"10.49\" />", "win7": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\" /> <path d=\"M20 2v4\" /> <path d=\"M22 4h-4\" /> <circle cx=\"4\" cy=\"20\" r=\"2\" />"};
  var SHELVES = [["Fires", [{"id": "river", "name": "Fire tamer", "d": "Put out every fire on a map"}, {"id": "firsttry", "name": "Bullseye", "d": "Put out every fire on your first try"}, {"id": "prodelta", "name": "Summit", "d": "Put out every fire on Pro"}, {"id": "win7", "name": "Seven wins", "d": "Put out every fire on 7 daily maps"}, {"id": "weekly", "name": "Week champ", "d": "Put out every fire on a Weekly map"}]], ["Habit", [{"id": "streak3", "name": "Warming up", "d": "Play 3 days in a row"}, {"id": "streak7", "name": "Week of water", "d": "Play 7 days in a row"}, {"id": "days10", "name": "Regular", "d": "Play on 10 different days"}, {"id": "days30", "name": "Devoted", "d": "Play on 30 different days"}, {"id": "shield", "name": "Saved!", "d": "A streak shield kept your streak going"}]], ["Rush", [{"id": "rush100", "name": "Rush hour", "d": "Score 600+ in one Rush"}, {"id": "rush200", "name": "White water", "d": "Score 1,200+ in one Rush"}, {"id": "combo5", "name": "On a roll", "d": "Put out every fire on 5 Rush maps in a row"}]], ["Players", [{"id": "named", "name": "Name on the map", "d": "Pick a leaderboard name"}, {"id": "top10", "name": "Top ten", "d": "Finish in the top 10 of a daily leaderboard"}, {"id": "champion", "name": "Champion", "d": "Be #1 on a daily leaderboard (3+ players)"}, {"id": "friend", "name": "Rival", "d": "Beat a friend\u2019s challenge"}, {"id": "spreader", "name": "Messenger", "d": "Share Runnel on 3 different days \u00b7 unlocks Sunset water"}]]];
  /* ---- More badges: ladders that count something, each step rarer. c common (grey), u uncommon (green), r rare (blue), e epic (purple), l legendary (gold) ---- */
  var LIC = {   // small icons in the same line style as the Lucide ones above
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    drops: '<path d="M8 3c-2 3-4 5-4 7.5a4 4 0 0 0 8 0C12 8 10 6 8 3zM16 9c-1.5 2.3-3 3.8-3 5.7a3 3 0 0 0 6 0c0-1.9-1.5-3.4-3-5.7z"/>',
    sprout: '<path d="M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 14c0-3 2.5-5 6-5 0 3-2.5 5-6 5z"/>',
    mountain: '<path d="M3 20 10 7l4 6 2-3 5 10z"/><path d="m8.5 10 1.5 1.5L12 10"/>',
    crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
    sapling: '<path d="M12 21V5.5M12 16.5c0-2.9-2.2-4.6-6-4.6 0 2.9 2.2 4.6 6 4.6zM12 12.8c0-2.9 2.2-4.6 6-4.6 0 2.9-2.2 4.6-6 4.6zM12 8.4c0-2.3-1.6-3.9-4.2-4.2-.2 2.4 1.4 4 4.2 4.2z"/>',
    tree: '<path d="M12 21.5v-2.7M12 2.6 7.6 8.4h2.5l-4.3 5.3h2.9L4.6 18.8h14.8l-4.1-5.1h2.9l-4.3-5.3h2.5z"/>',
    gem: '<path d="M6 3h12l3 6-9 12L3 9z"/><path d="M3 9h18M9 3l3 6 3-6M12 21 9 9M12 21l3-12"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    flame: '<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8a7 7 0 0 0 7 7z"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    loop: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
    sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'
  };
  var LADDERS = [   // [metric, shelf, icon, [[count, rarity, name], ...], description with # for the count]
    ['w', 'Fires', 'trophy', [[3, 'c', 'Spark catcher'], [15, 'u', 'Hose handler'], [40, 'r', 'Smoke eater'], [100, 'e', 'Blaze breaker'], [250, 'l', 'Living legend']], 'Clear # daily maps'],
    ['ft', 'Fires', 'target', [[5, 'r', 'Sharp eye'], [15, 'e', 'Deadeye'], [40, 'l', 'Never misses']], 'Clear # maps on your first try'],
    ['nh', 'Fires', 'eye', [[5, 'c', 'No help needed'], [20, 'u', 'Self taught'], [60, 'r', 'Hint? What hint?']], 'Clear # maps without a hint'],
    ['fo', 'Fires', 'drops', [[25, 'c', 'Damp'], [100, 'u', 'Soaked'], [300, 'r', 'Flood plain'], [700, 'e', 'Monsoon'], [1500, 'l', 'The great flood']], 'Put out # fires in total'],
    ['bw', 'Levels', 'sprout', [[5, 'c', 'Sprout'], [25, 'c', 'Sapling'], [75, 'u', 'Old oak']], 'Clear Beginner # times'],
    ['iw', 'Levels', 'sapling', [[1, 'c', 'Over the rocks'], [10, 'u', 'Rock hopper'], [30, 'r', 'Stone mason'], [80, 'e', 'Quarry master']], 'Clear Intermediate # times'],
    ['pw', 'Levels', 'tree', [[3, 'r', 'Pro in training'], [15, 'e', 'Peak performer'], [50, 'l', 'Runnel royalty']], 'Clear Pro # times'],
    ['pft', 'Levels', 'gem', [[1, 'e', 'Pro bullseye'], [10, 'l', 'Flawless Pro']], 'Clear Pro on the first try # times'],
    ['pd', 'Levels', 'star', [[1, 'r', 'Clean sweep'], [7, 'e', 'Sweep week'], [30, 'l', 'Untouchable']], 'Clear all 3 daily maps on # days'],
    ['st', 'Habit', 'flame', [[14, 'r', 'Two weeks wet'], [30, 'e', 'Month of rain'], [60, 'e', 'Rainy season'], [100, 'l', 'Hundred tides'], [365, 'l', 'A year of water']], 'Play # days in a row'],
    ['dy', 'Habit', 'calendar', [[60, 'r', 'Regular visitor'], [120, 'e', 'Old regular'], [250, 'l', 'Lifer']], 'Play on # different days'],
    ['ru', 'Rush and Practice', 'zap', [[1800, 'e', 'Rapids'], [2500, 'l', 'Waterfall']], 'Score #+ in Rush'],
    ['pa', 'Rush and Practice', 'loop', [[10, 'c', 'Warm up'], [50, 'u', 'Training hard'], [150, 'r', 'Practice pays'], [400, 'e', 'Practice master']], 'Clear # Practice maps'],
    ['sh', 'Sharing', 'share', [[10, 'u', 'Word of mouth'], [30, 'r', 'Town crier'], [100, 'l', 'Runnel famous']], 'Share Runnel on # different days'],
    ['co', 'Collection', 'sun', [[10, 'u', 'Collector'], [25, 'r', 'Curator'], [45, 'e', 'Museum piece'], [65, 'l', 'Completionist']], 'Earn # badges']
  ];
  var RARITY = { river: 'c', firsttry: 'u', prodelta: 'r', win7: 'u', streak3: 'c', streak7: 'u', days10: 'c', days30: 'u', rush100: 'u', rush200: 'r', combo5: 'r', named: 'c', top10: 'r', champion: 'e', friend: 'u', spreader: 'u', weekly: 'r', shield: 'u' };
  var BADGE_TIER = {};
  var RNAME = { c: 'Common', u: 'Uncommon', r: 'Rare', e: 'Epic', l: 'Legendary' }, LADDER_OF = {};
  (function buildLadders() {
    var moveTo = { prodelta: 'Levels', spreader: 'Sharing' }, byName = {};
    SHELVES.forEach(function (sh) { byName[sh[0]] = sh; });
    if (byName.Rush) byName.Rush[0] = 'Rush and Practice';
    byName['Rush and Practice'] = byName.Rush;
    ['Levels', 'Sharing', 'Collection'].forEach(function (n) { if (!byName[n]) { byName[n] = [n, []]; SHELVES.push(byName[n]); } });
    SHELVES.forEach(function (sh) { sh[1] = sh[1].filter(function (b) { if (moveTo[b.id] && byName[moveTo[b.id]] !== sh) { byName[moveTo[b.id]][1].push(b); return false; } return true; }); });   // a badge that already sits on its new shelf stays there (it used to be moved again and lost: Summit and Messenger never showed)
    LADDERS.forEach(function (L) {
      L[3].forEach(function (st) {
        var id = 'L' + L[0] + st[0];
        byName[L[1]][1].push({ id: id, name: st[2], d: st[0] === 1 ? L[4].replace('# times', 'once').replace('# days', 'one day') : L[4].replace('#', st[0].toLocaleString('en-US')) });   // no "1 times"
        BADGE_ICON[id] = LIC[L[2]]; RARITY[id] = st[1]; LADDER_OF[id] = [L[0], st[0]]; BADGE_TIER[id] = ['I', 'II', 'III', 'IV', 'V'][L[3].indexOf(st)];   // Build 141: each step of a family gets its own mark on the shared icon
      });
    });
    var order = ['Fires', 'Levels', 'Habit', 'Rush and Practice', 'Players', 'Sharing', 'Collection'];
    SHELVES.sort(function (x, y) { return order.indexOf(x[0]) - order.indexOf(y[0]); });
    var rk = { c: 0, u: 1, r: 2, e: 3, l: 4 };
    SHELVES.forEach(function (sh) { sh[1].sort(function (x, y) { return rk[RARITY[x.id] || 'c'] - rk[RARITY[y.id] || 'c']; }); });
  })();
  function badgeMetrics() {
    var m = { w: 0, ft: 0, nh: 0, fo: 0, bw: 0, iw: 0, pw: 0, pft: 0, pd: 0 }, wonOn = {};
    ['b', 'i', 'p'].forEach(function (d) {
      var h = store.get(hk(d), {});
      Object.keys(h).forEach(function (k) {
        var r = h[k], win = r.b >= r.p; m.fo += r.b || 0;
        if (!win) return;
        m.w++; m[d + 'w']++; if (!r.h) m.nh++;
        var rec = store.get(dk(k, d), null), first = rec && rec.pours && rec.pours[0] && rec.pours[0].c >= r.p;
        if (first) { m.ft++; if (d === 'p') m.pft++; }
        wonOn[k] = (wonOn[k] || 0) + 1;
      });
    });
    Object.keys(wonOn).forEach(function (k) { if (wonOn[k] >= 3) m.pd++; });
    var L = lifeStats(); m.st = L.best; m.dy = L.total;
    m.ru = store.get('rushBest', 0); m.pa = store.get('practiceWins', 0); m.sh = store.get('sharedDays', 0);
    m.co = Object.keys(store.get('badges', {})).filter(shelfBadge).length;
    return m;
  }
  function awardLadders(silent, skip) {     // ladder badges are earned whenever their count is reached
    var have = store.get('badges', {}), m = badgeMetrics(), got = [];
    Object.keys(LADDER_OF).forEach(function (id) { var L = LADDER_OF[id]; if (L[0] !== 'co' && !(skip && skip.indexOf(L[0]) >= 0) && !have[id] && m[L[0]] >= L[1]) { have[id] = key || todayKey(); got.push(id); } });   // Build 137: a map cleared with a hint never hands out a no-hint badge, even one the count already reached
    var n = Object.keys(have).filter(shelfBadge).length;
    Object.keys(LADDER_OF).forEach(function (id) { var L = LADDER_OF[id]; if (L[0] === 'co' && !have[id] && n >= L[1]) { have[id] = key || todayKey(); got.push(id); n++; } });
    if (got.length) { store.set('badges', have); if (!silent) badgeToast(got); }
    return got;
  }
  function badgeProgress(id) {   // how close you are, for badges that count something
    var L = lifeStats(), rb = store.get('rushBest', 0), wins = 0;
    ['b', 'i', 'p'].forEach(function (d) { var h = store.get(hk(d), {}); Object.keys(h).forEach(function (k) { if (h[k].b >= h[k].p) wins++; }); });
    var m = { streak3: [L.best, 3], streak7: [L.best, 7], days10: [L.total, 10], days30: [L.total, 30], rush100: [rb, 600], rush200: [rb, 1200], win7: [wins, 7], spreader: [store.get('sharedDays', 0), 3] }[id];
    if (!m && LADDER_OF[id]) { var bm = badgeProgress.m || (badgeProgress.m = badgeMetrics()); m = [bm[LADDER_OF[id][0]] || 0, LADDER_OF[id][1]]; }
    return m ? [Math.min(m[0], m[1]), m[1]] : null;
  }
  function tierMark(id) { return BADGE_TIER[id] ? '<i class="mtier" aria-hidden="true">' + BADGE_TIER[id] + '</i>' : ''; }
  function openBadges(from) {
    badgeProgress.m = null; awardLadders(true);
    var have = store.get('badges', {}), total = 0, got = 0;
    var html = SHELVES.map(function (sh) {
      var gotN = sh[1].filter(function (b) { return have[b.id]; }).length;
      return '<h3 class="bshelf">' + sh[0] + '<small>' + gotN + '/' + sh[1].length + '</small></h3><div class="medals">' + sh[1].map(function (b) {
        var on = !!have[b.id], pr = on ? null : badgeProgress(b.id); total++; if (on) got++;
        return '<button class="medal rar-' + (RARITY[b.id] || 'c') + (on ? ' on' : '') + '" data-badge="' + b.id + '" aria-label="' + b.name + ', ' + RNAME[RARITY[b.id] || 'c'] + (on ? ', earned' : ', not yet') + '">' +
          '<span class="mdisc"><svg viewBox="0 0 24 24" aria-hidden="true">' + BADGE_ICON[b.id] + '</svg>' + tierMark(b.id) + '</span><span class="mname">' + b.name + '</span>' +
          (pr ? '<span class="mbar"><i style="width:' + Math.round(pr[0] / pr[1] * 100) + '%"></i></span>' : '') + '</button>';
      }).join('') + '</div>';
    }).join('');
    $('badgeShelves').innerHTML = html;
    $('badgeCount').textContent = got + ' of ' + total;
    $('badgeShelves').insertAdjacentHTML('afterbegin', '<span class="rarkey"><i class="rk-c">Common</i><i class="rk-u">Uncommon</i><i class="rk-r">Rare</i><i class="rk-e">Epic</i><i class="rk-l">Legendary</i></span>');
    $('badgeShelves').insertAdjacentHTML('beforeend', '<button class="cta alt badgeshare" id="badgeShare">' + SHARE_IC + 'Share my badges</button>');
    $('badgeInfo').innerHTML = '';
    $('badgeShare').onclick = shareBadges;
    if (from === 'done') { $('dlgBadges').dataset.back = 'done'; openDlg('dlgBadges', 'push'); return; }
    pushDlg('dlgBadges');
  }
  function badgeDetail(id) {                            // a little card floats up, waits, and goes; tap the same badge again to close it
    var b = shelfBadge(id); if (!b) return;
    var pop = $('badgePop'), cur = pop && pop.classList.contains('on') && pop.dataset.id === id;
    if (!pop) { pop = document.createElement('div'); pop.id = 'badgePop'; pop.className = 'badgepop'; pop.setAttribute('role', 'status'); $('dlgBadges').appendChild(pop); pop.addEventListener('click', function () { pop.classList.remove('on'); sel(null); }); }
    var sel = function (x) { document.querySelectorAll('.medal').forEach(function (m) { m.classList.toggle('sel', m.dataset.badge === x); }); };
    clearTimeout(pop._t);
    if (cur) { pop.classList.remove('on'); sel(null); return; }
    var when = store.get('badges', {})[id], pr = when ? null : badgeProgress(id), r = RARITY[id] || 'c';
    pop.dataset.id = id; pop.className = 'badgepop rar-' + r;
    pop.innerHTML = '<span class="bp-disc"><svg viewBox="0 0 24 24" aria-hidden="true">' + BADGE_ICON[id] + '</svg>' + tierMark(id) + '</span><span class="bp-t"><em>' + RNAME[r] + '</em><b>' + b.name + '</b><span>' + b.d + '</span>' +
      (when ? '<small>Earned' + (typeof when === 'string' ? ' ' + (/^\d{4}-\d\d-\d\d$/.test(when) ? dayName(when) : when) : '') + '</small>' : pr ? '<span class="bp-bar"><i style="width:' + Math.round(pr[0] / pr[1] * 100) + '%"></i></span><small>' + pr[0].toLocaleString('en-US') + ' of ' + pr[1].toLocaleString('en-US') + '</small>' : '<small>Not yet</small>') + '</span>';
    void pop.offsetWidth; pop.classList.add('on'); sel(id); buzz(8);
    var md = document.querySelector('.medal[data-badge="' + id + '"]');   // the card never covers the badge it describes
    if (md) requestAnimationFrame(function () { var mr = md.getBoundingClientRect(), cardTop = innerHeight - 18 - pop.offsetHeight; if (mr.bottom > cardTop - 8) try { md.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} });
    pop._t = setTimeout(function () { pop.classList.remove('on'); sel(null); }, 3400);
  }
  function shareBadges() {
    var have = store.get('badges', {}), rk = { c: 0, u: 1, r: 2, e: 3, l: 4 }, mine = Object.keys(have).filter(shelfBadge);
    mine.sort(function (x, y) { return rk[RARITY[y] || 'c'] - rk[RARITY[x] || 'c']; });
    var DOT = { c: '\u26AA', u: '\uD83D\uDFE2', r: '\uD83D\uDD35', e: '\uD83D\uDFE3', l: '\uD83D\uDFE1' };   // the rarity colours from the Badges page
    var top = mine.slice(0, 3).map(function (id) { var r = RARITY[id] || 'c'; return DOT[r] + ' ' + shelfBadge(id).name + ' (' + RNAME[r].toLowerCase() + ')'; }).join('\n');   // the rarity in words too: a friend doesn't know what the dot colours mean
    var total = SHELVES.reduce(function (a, sh) { return a + sh[1].length; }, 0);
    var txt = 'Runnel badges \uD83C\uDFC5 ' + mine.length + '/' + total + '\n\n' + (top ? top + '\n\n' : '') + SHARE_LINK;
    shareText(txt, 'Share your badges');
  }
  function noteDna(k) { var d = store.get('dna', {}); if (!d[k]) { d[k] = key; store.set('dna', d); } }
  function checkBadges(ctx) {
    var have = store.get('badges', {}), got = [];
    if (diff === 'w') {   // the weekly map has its own badge; daily badges come from daily maps only
      if (ctx.pour && ctx.pour.count >= P.par && !have.weekly) { have.weekly = key; store.set('badges', have); setTimeout(function () { badgeToast('weekly'); }, 2600); return ['weekly']; }
      return [];
    }
    var want = [], give = function (id) { if (!have[id] && want.indexOf(id) < 0) want.push(id); };
    var dnaN = Object.keys(store.get('dna', {})).length;
    if (ctx.pour && (ctx.pour.squares || 0) >= 30) give('long30');
    if (ctx.pour && P.heights.feat && P.heights.feat.sink && P.heights.feat.sink.some(function (k) { return ctx.pour.wet[k]; })) give('sinkpro');
    if (ctx.done) {
      var b = bestPour().c, f = b / P.par, st = stats();
      give('first'); give('day1');
      if (day.pours.length && day.pours[0].c >= P.par) give('firsttry');
      if (dnaN >= 3) give('dna3');
      if (dnaN >= 6) give('dna6');
      if (f >= 0.5) give('stream');                         // half the fires: also earned on the way to every fire
      if (b >= P.par) give('river');
      if (b >= P.par && day.pours.length <= 2) give('delta');
      var deltas = 0; ['b', 'i', 'p'].forEach(function (d) { var h = store.get(hk(d), {}); Object.keys(h).forEach(function (k) { if (h[k].b >= h[k].p) deltas++; }); });
      if (deltas >= 3) give('delta3');
      if (st.streak >= 3) give('streak3');
      if (st.streak >= 7) give('streak7');
      if (diff === 'p') { give('pro'); if (b >= P.par) give('prodelta'); }
      if (diff === 'b' && f >= 0.85 && !day.hints) give('nohint');
      var all = ['b', 'i', 'p'].every(function (d) { var r = store.get(dk(key, d), null); return r && r.pours && r.pours.length && (r.done || d === diff); });
      if (all) give('all3');
      if (store.get('bonusN', 0) >= 3) give('bonus3');
      var winN = 0, gradeLv = {};
      ['b', 'i', 'p'].forEach(function (d) { var hh = store.get(hk(d), {}); Object.keys(hh).forEach(function (k) { if (hh[k].b >= winNeed(hh[k].p)) winN++; if (hh[k].b >= 0.85 * hh[k].p) gradeLv[d] = 1; }); });
      if (winN >= 1) give('win1'); if (winN >= 7) give('win7');
      if (gradeLv.b && gradeLv.i && gradeLv.p) give('gradeA');
      if (diff !== 'b' && b >= winNeed(P.par)) give('rocks');
      var hr = new Date().getHours(); if (hr < 8) give('early'); if (hr >= 22) give('night');
      var LS = lifeStats(); if (LS.total >= 10) give('days10'); if (LS.total >= 30) give('days30');
      if (LS.total >= 2 && !LS.set[dayStep(key, -1)]) give('comeback');
      var vsc = vsScore(); if (vsc !== null && b > vsc) give('friend');
    }
    var PRI = ['river', 'prodelta', 'delta', 'win1', 'pro', 'all3', 'firsttry', 'nohint', 'rocks', 'delta3', 'streak7', 'streak3', 'first', 'day1'];
    var rank = function (id) { var i = PRI.indexOf(id); return i < 0 ? PRI.length : i; };
    want.sort(function (x, y) { return rank(x) - rank(y); });
    want.forEach(function (id) { have[id] = key; got.push(id); });   // every badge earned is kept; they wait quietly in the results fold
    if (ctx.done) store.set('badgeQ', []);
    if (got.length) store.set('badges', have);
    if (ctx.done) got = got.concat(awardLadders(true, day.hints ? ['nh'] : null));
    return got;
  }
  function noHelpBadge(id) { return id === 'nohint' || (LADDER_OF[id] && LADDER_OF[id][0] === 'nh'); }   // the badges that say "without a hint"
  function shelfBadge(id) { var f = null; SHELVES.forEach(function (sh) { sh[1].forEach(function (x) { if (x.id === id) f = x; }); }); return f; }
  function badgeName(id) { var f = shelfBadge(id); if (f) return f; for (var i = 0; i < BADGES.length; i++) if (BADGES[i].id === id) return BADGES[i]; return { name: id, d: '' }; }
  function badgeToast(ids) { if (settings.calm) return; ids = [].concat(ids).filter(shelfBadge); if (!ids.length) return; toast(ids.length === 1 ? 'New badge: ' + badgeName(ids[0]).name : ids.length === 2 ? '2 new badges: ' + ids.map(function (id) { return badgeName(id).name; }).join(' and ') : ids.length + ' new badges. See them in Menu \u203A Badges.'); }   // badges earned outside a map (sharing, leaderboard, name)
  var popQ = [], popBusy = false;
  function afterPops(cb) { var t = 0; (function wait() { if (popBusy && t < 8) { t++; setTimeout(wait, 200); } else cb(); })(); }
  function clearPops() { popQ.length = 0; var el = $('topop'); el.classList.remove('on'); if (el.hidePopover) try { el.hidePopover(); } catch (e) {} }
  function topPop(title, text, icon) {
    if (settings.calm) return;                       // calm mode: no pop-ups
    popQ.push([title, text || '', icon || '\u2605']);
    if (!popBusy) nextPop();
  }
  function nextPop() {
    var it = popQ.shift(), el = $('topop');
    if (!it) { popBusy = false; return; }
    popBusy = true;
    liveHost(el);
    $('topopTitle').textContent = it[0]; $('topopText').textContent = it[1]; $('topopIc').textContent = it[2];
    if (el.showPopover) { try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch (e) {} }
    void el.offsetWidth; el.classList.add('on'); chime(true); buzz(20);
    setTimeout(function () { el.classList.remove('on'); setTimeout(function () { if (el.hidePopover) try { el.hidePopover(); } catch (e) {} nextPop(); }, 350); }, settings.calm ? 2200 : 3000);
  }
  function awardDay() {
    if (practice || day.reward) return;
    day.done = true;
    var b = bestPour(), rk = R.rank(b.c, P.par);
    save();
    var st = lifeStats(), bonusDay = store.get('bonusDay', ''), bonus = diff === 'w' || bonusDay === key || st.streak < 2 ? 0 : Math.min(st.streak, 7);   // the streak bonus starts on day two
    if (bonus) store.set('bonusDay', key);              // the streak bonus is paid once a day, not once per level
    var base = RANK_PTS[rk] * DIFF[diff].mult;
    if (day.hints) base = Math.ceil(base / 2);           // hints halve the rank drops, never the streak bonus
    var goalDrops = day.bonusDone ? 3 * DIFF[diff].mult : 0;
    if (goalDrops) store.set('bonusN', store.get('bonusN', 0) + 1);
    var drops = base + bonus + goalDrops;
    var xp0 = store.get('xp', 0), xp1 = xp0 + drops;
    store.set('xp', xp1);
    if (diff !== 'w') earnShield();
    var nb = checkBadges({ done: true });
    day.reward = { drops: drops, bonus: bonus, goal: goalDrops, hints: day.hints || 0, xp0: xp0, xp1: xp1, badges: (day.newBadges || []).concat(nb), seen: false };
    save();
  }
  function unlocksBetween(l0, l1) {
    var out = [];
    STONES.concat(WATERS).forEach(function (u) { if (u.lv !== undefined && u.lv > l0 && u.lv <= l1) out.push(u.name); });
    return out;
  }
  function trailReward(k) {
    var out = null;
    ORDER.forEach(function (d) {
      var st = store.get(dk(k, d), null), r = st && st.reward; if (!r) return;
      if (!out) out = { drops: 0, bonus: 0, goal: 0, hints: 0, xp0: r.xp0, xp1: r.xp1, badges: [], seen: true };
      out.drops += r.drops; out.bonus += r.bonus; out.hints += r.hints; out.xp0 = Math.min(out.xp0, r.xp0); out.xp1 = Math.max(out.xp1, r.xp1);
      out.badges = out.badges.concat(r.badges || []); if (!r.seen) out.seen = false;
    });
    return out;
  }
  function markRewardsSeen(k) { ORDER.forEach(function (d) { var st = store.get(dk(k, d), null); if (st && st.reward && !st.reward.seen) { st.reward.seen = true; store.set(dk(k, d), st); } }); if (day.reward) day.reward.seen = true; }
  function showReward() {
    var el = $('doneReward'), rw = trailReward(key);
    if (!rw) { el.innerHTML = ''; $('doneBadges').hidden = true; return; }
    var a = levelOf(rw.xp0), z = rankNow(), first = !rw.seen;   // the bar shows your drops now, the same numbers as the Collection
    var up = z.lv > a.lv, un = unlocksBetween(a.lv, z.lv);
    var shown = [], from = {}, hintedToday = false;   // Build 137: only badges that are new (earned since the results last showed; on a second look, this map's own), never a no-hint badge from a map that used one
    ORDER.forEach(function (d) {
      var st = d === diff ? day : store.get(dk(key, d), null), r = st && st.reward; if (!r) return;
      if (r.hints) hintedToday = true;
      if (first ? r.seen : d !== diff) return;
      (r.badges || []).forEach(function (id) { if (shelfBadge(id) && !(r.hints && noHelpBadge(id)) && shown.indexOf(id) < 0) { shown.push(id); from[id] = d; } });
    });
    var chipName = function (id) { var n = badgeName(id).name; return hintedToday && noHelpBadge(id) ? n + ' (' + DIFF[from[id]].name + ')' : n; };   // a day with a hint on one map says which map earned the no-hint badge
    var nbLabel = first ? (shown.length === 1 ? 'New badge:' : 'New badges:') : (shown.length === 1 ? 'Badge earned:' : 'Badges earned:');
    var badgesHtml = shown.length > 2 ? '<button type="button" class="bchip more bsum" id="doneMoreBadges" aria-label="See your ' + shown.length + ' new badges">\u2605 ' + shown.length + (first ? ' new badges' : ' badges') + ' \u00B7 see them</button>' : (shown.length ? '<span class="nblbl">' + nbLabel + '</span>' : '') + shown.slice(0, 2).map(function (id) { var bd = badgeName(id); return '<button type="button" class="bchip" data-bdef="' + esc(bd.d) + '" aria-expanded="false" title="' + esc(bd.d) + '">\u2605 ' + esc(chipName(id)) + '</button>'; }).join('') +   // tap a badge to read what it means (no hover on a phone)
      '';   // Build 135: three or more arrive as one summary chip, not a row of them
    var nbEl = $('doneBadges');      // new badges are part of the win, so they show without opening anything
    nbEl.hidden = !badgesHtml;
    nbEl.innerHTML = badgesHtml ? '<div class="newbadges">' + badgesHtml + '</div><p class="bdef" id="doneBadgeDef" aria-live="polite"></p>' : '';
    var stk = lifeStats().streak;
    var newbie = Object.keys(playedDays()).length < 3;   // the first days keep this to drops and the streak
    el.innerHTML = '<div class="drops">+' + rw.drops + ' drops <small>' + (newbie ? '' : z.title) + (stk > 1 ? (newbie ? '' : ' \u00B7 ') + stk + '-day streak' : '') + '</small></div>' +
      '<div class="lvlbar" role="progressbar" aria-label="Drops towards your next rank" aria-valuemin="0" aria-valuemax="' + z.need + '" aria-valuenow="' + Math.min(z.into, z.need) + '"><i style="width:' + z.pct + '%"></i></div>' +   // one line: drops fill your level
      '<p class="lvlcap">' + z.cap + '</p>' +   // Build 136: the same words and numbers as the Collection
      (up && first ? '<p class="levelup">Rank up!' + (un.length ? ' New in your Collection: ' + un.join(', ') + '.' : '') + '</p>' : '');
    if (first) {
      markRewardsSeen(key);
      var ts = trailState(key);
      if (ts.state === 'cleared') confetti(ORDER.every(function (d) { return mapInfo(d).perfect; }));
      if (up) { setTimeout(function () { chime(true); buzz([30, 60, 30]); }, 500); }
    }
  }
  function confetti(gold) {
    if (settings.calm) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // canvas-confetti by Kiril Vatev (ISC, github.com/catdad/canvas-confetti): two bursts from the bottom corners
    if (!window.confetti && !confetti.loading) {
      confetti.loading = true; var sc = document.createElement('script'); sc.src = 'vendor/confetti.js';
      sc.onload = function () { confetti(gold); }; document.head.appendChild(sc); return;
    }
    if (window.confetti && window.confetti !== confetti) {
      var cols = gold ? ['#F5A623', '#FFC93C', '#2F80D1', '#FFF4E6'] : ['#2F80D1', '#5FB0F2', '#FFF4E6', '#F26B1D'];
      var r = $('board').getBoundingClientRect(), oy = Math.max(.1, Math.min(.9, (r.top + r.height * .45) / innerHeight));
      var opt = { particleCount: gold ? 70 : 45, spread: 100, startVelocity: 32, ticks: 160, gravity: .9, decay: .92, scalar: .9, shapes: ['circle', 'square'], colors: cols, disableForReducedMotion: true, zIndex: 3000 };
      window.confetti(Object.assign({ angle: 90, origin: { x: .5, y: oy } }, opt));   // one soft burst from the middle of the board
      return;
    }
    var box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 28; i++) {
      var d = document.createElement('i');
      d.style.left = (Math.random() * 100) + '%';
      d.style.animationDelay = (Math.random() * 0.6) + 's';
      d.style.background = i % 3 === 0 && gold ? '#F5A623' : i % 2 ? 'var(--water)' : 'var(--water-deep)';
      box.appendChild(d);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 2600);
  }
  function mixHex(a, b, k) {
    var p = function (h, i) { return parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16); };
    return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  /* The stone and water in use, everywhere they show: the board, the river, the tray, replays and the share picture */
  var SKIN = { w: '#2F80D1', wd: '#1B5E9E', bank: '#0B3A70', st: '#8E8178', edge: '#4A3A33' };
  function stoneSvg(x) {
    var c = x.c, l = x.l || mixHex(c, '#FFFFFF', .38), k = x.k || mixHex(c, '#000000', .32), e = x.e || mixHex(c, '#000000', .55);
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><defs><radialGradient id='g' cx='.38' cy='.32' r='.75'><stop offset='0' stop-color='" + l + "'/><stop offset='.55' stop-color='" + c + "'/><stop offset='1' stop-color='" + k + "'/></radialGradient></defs>" +
      "<ellipse cx='52' cy='82' rx='36' ry='9' fill='#2A160E' fill-opacity='.32'/><path d='M20 34C27 17 55 11 73 20C89 28 93 50 85 64C77 79 53 86 34 80C15 74 11 51 20 34Z' fill='url(#g)' stroke='" + e + "' stroke-width='4' stroke-linejoin='round'/>" +
      "<ellipse cx='39' cy='33' rx='13' ry='6.5' transform='rotate(-18 39 33)' fill='#fff' fill-opacity='.38'/><circle cx='63' cy='58' r='2.2' fill='" + e + "' fill-opacity='.35'/><circle cx='54' cy='66' r='1.5' fill='" + e + "' fill-opacity='.3'/></svg>";
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }
  function applyCosmetics() {
    var st = store.get('stoneSkin', 'pebble'), wt = store.get('waterSkin', 'blue'), root = document.documentElement.style;
    var sx = STONES.filter(function (x) { return x.id === st; })[0] || STONES[0], wx = WATERS.filter(function (x) { return x.id === wt; })[0] || WATERS[0];
    SKIN.st = sx.c; SKIN.edge = sx.e || mixHex(sx.c, '#000000', .55);
    root.setProperty('--stone', sx.c); root.setProperty('--stone-img', stoneSvg(sx));
    SKIN.w = wx.c; SKIN.wd = wx.d; SKIN.bank = wx.bank || mixHex(wx.d, '#000000', .38);
    root.setProperty('--water', wx.c); root.setProperty('--water-deep', wx.d); root.setProperty('--water-bank', SKIN.bank);
    root.setProperty('--water-sheen', wx.sheen || mixHex(wx.c, '#FFFFFF', .78)); root.setProperty('--water-hi', wx.hi || mixHex(wx.c, '#FFFFFF', .85)); root.setProperty('--water-mid', wx.mid || mixHex(wx.c, '#FFFFFF', .4));
  }
  function unlocked(u) {
    if (u.badge) { var hv = store.get('badges', {}); return !!(hv[u.badge] || (u.old && hv[u.old])); }   // the unlock names a badge you can see on the shelves; the older hidden badge still counts
    return levelOf(store.get('xp', 0)).lv >= u.lv;
  }
  function levelBox() {
    var L = rankNow();
    return '<div class="lvlrow"><b>' + L.title + '</b></div>' +
      '<div class="lvlbar" role="progressbar" aria-label="Drops towards your next rank" aria-valuemin="0" aria-valuemax="' + L.need + '" aria-valuenow="' + Math.min(L.into, L.need) + '"><i style="width:' + L.pct + '%"></i></div>' +
      '<p class="lvlcap">' + L.cap + '</p>' +
      '<p class="small">Earn drops by finishing maps. More fires out, harder levels and streaks earn more. Drops raise your rank.</p>';
  }
  var LOCK_SVG = '<svg class="ilock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 11V8.5a4.5 4.5 0 0 1 9 0V11"/><rect x="5" y="11" width="14" height="10" rx="2.5"/></svg>';   // the same lock as the Play sheet's locked levels
  function openCollection() {
    $('colLevel').innerHTML = levelBox();
    var dna = store.get('dna', {});
    $('colDna').innerHTML = Object.keys(R.DNA).map(function (k) {
      return '<div class="dnacell' + (dna[k] ? '' : ' locked') + '">' + emblem(k) + (dna[k] ? '' : LOCK_SVG) + '<span>' + R.DNA[k].name + (dna[k] ? '' : '<span class="sr">, locked</span>') + '</span></div>';
    }).join('');
    var skin = function (list, cur, kind) {
      return list.map(function (u) {
        var ok = unlocked(u), on = u.id === cur;
        return '<button class="skin' + (on ? ' on' : '') + '" data-skin="' + kind + ':' + u.id + '"' + (ok ? '' : ' disabled') + ' aria-pressed="' + on + '">' +
          '<i style="background:' + u.c + '"></i>' + (ok ? '' : LOCK_SVG) + '<span>' + u.name + (ok ? '' : '<span class="sr">, locked</span>') + '</span><small>' + (ok ? (on ? 'In use' : tapWord() + ' to use') : u.badge ? badgeName(u.badge).name + ' badge' + (badgeName(u.badge).d ? ': ' + badgeName(u.badge).d.replace(/ \u00b7 .*$/, '').replace(/ \(.*\)$/, '').replace(/^./, function (c) { return c.toLowerCase(); }) : '') : 'Reach Rank ' + (u.lv + 1)) + '</small></button>';
      }).join('');
    };
    $('colStones').innerHTML = skin(STONES, store.get('stoneSkin', 'pebble'), 'stone');
    $('colWater').innerHTML = skin(WATERS, store.get('waterSkin', 'blue'), 'water');
    if (!$('dlgCollection').open) pushDlg('dlgCollection');
  }

  /* ---------- Music: a recorded loop (sounds/music.m4a), off by default ----------
     Loaded only once Music is turned on, played with Web Audio as a seamless loop (an audio tag leaves a gap),
     lowered a little while an effect plays, stopped when the page is hidden. musicTimer is 1 while it should play. */
  var musicTimer = 0, musicSrc = null, musicGain = null, MUSIC_VOL = 0.5;
  function musicBus() { var X = audioCtx(); if (!musicGain || musicGain.context !== X) { musicGain = X.createGain(); musicGain.gain.value = MUSIC_VOL; musicGain.connect(X.destination); } return musicGain; }
  function duckMusic(len) {
    if (!musicSrc || !musicGain) return;
    try { var X = musicGain.context, t = X.currentTime, g = musicGain.gain; g.cancelScheduledValues(t); g.setTargetAtTime(MUSIC_VOL * 0.6, t, 0.03); g.setTargetAtTime(MUSIC_VOL, t + Math.min(2, len || 0.4), 0.25); } catch (e) {}
  }
  function musicEnds(b) {   // where the sound really starts and ends: AAC adds a few ms of silence at both ends
    var ch = b.getChannelData(0), n = ch.length, lim = Math.min(n >> 2, Math.round(b.sampleRate * 0.12)), a = 0, z = n - 1;
    while (a < lim && Math.abs(ch[a]) < 1e-4) a++;
    while (z > n - 1 - lim && Math.abs(ch[z]) < 1e-4) z--;
    return [a / b.sampleRate, (z + 1) / b.sampleRate];
  }
  function startMusic() {
    stopMusic(); musicTimer = 1;
    audioMode(); wakeCtx();
    loadSample('music', function (b) {
      if (!musicTimer || musicSrc || !settings.music || document.hidden) return;
      try { var X = audioCtx(), src = X.createBufferSource(), bus = musicBus(), t = X.currentTime;
        src.buffer = b; src.loop = true; src.connect(bus);
        var ends = musicEnds(b); src.loopStart = ends[0]; src.loopEnd = ends[1];   // the file's encoder silence at either end is skipped, so the loop has no gap
        bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(0.0001, t); bus.gain.exponentialRampToValueAtTime(MUSIC_VOL, t + 1.2);   // fade in, never a jump
        src.start(t); musicSrc = src;
      } catch (e) {}
    });
  }
  function stopMusic() { musicTimer = 0; var src = musicSrc; musicSrc = null; if (src) try { var t = src.context.currentTime; musicGain.gain.cancelScheduledValues(t); musicGain.gain.setTargetAtTime(0.0001, t, 0.08); src.stop(t + 0.4); } catch (e) { try { src.stop(); } catch (e2) {} } }

  /* ---------- Guided intro: learn by doing on a tiny map ---------- */
  var LEARN = { w: 4, h: [7, 3, 1, 1, 5, 7, 9, 2, 3, 3, 2, 2], spring: 0, flowers: [3, 10] };
  var LEARN_SPLIT = { w: 3, h: [9, 6, 9, 4, 5, 4, 3, 9, 2], spring: 1, flowers: [6, 8] };   // the middle 5 has two equal 4s beside it
  var learn = null;
  /* Intro: Welcome -> (Show me: 4 picture cards) or (Try it: tiny guided map) or Skip -> pick level. */
  var CARDS = [
    { t: 'Help Drip put out the fires', say: 'Tap Pour and water rolls downhill from Drip. Here it reaches 1 of 2 fires.', stones: [], river: true, arrows: false, count: true },
    { t: 'Arrows show the way', say: 'Arrows show where water rolls next: always to the lowest square next to it.', stones: [], river: false, arrows: true },
    { t: 'A stone turns the water', say: 'Water can\u2019t pass a stone, so it finds another way. Both fires out!', stones: [1], river: true, arrows: false, count: true },
    { t: 'Equal squares split the water', say: 'When the two lowest squares next to it are the same height, the water goes both ways.', stones: [], river: true, arrows: true, count: true, map: { w: 3, h: [9, 6, 9, 4, 5, 4, 3, 9, 2], rows: 3, spring: 1, flowers: [6, 8] } },
    { t: 'Put out every fire', say: 'Place stones, tap Pour, put out every fire. Three new maps every day.', stones: [1], river: true, arrows: false, big: true },
    { t: 'Rocks and holes', say: 'On harder levels, rocks block the water and holes swallow it.', stones: [], river: true, arrows: false, feat: { rock: [1], sink: [10] } }
  ];
  /* Little maps drawn like the app icon (cream ring, tiles, a blue river from Drip's pool to a gold spark).
     They build in when shown: tiles pop in one by one, then the river draws itself. */
  var TILE_C = ['#F3D7A6', '#9CC95A', '#7DB247', '#5E9A3A'];
  function iconMap(n, route, opt) {
    opt = opt || {};
    var pad = 9, gap = n > 4 ? 2.2 : 3, sz = (100 - pad * 2 - gap * (n - 1)) / n, o = '', k = 0, seed = n * 7 + 3;
    var at = function (r, c) { return [pad + c * (sz + gap) + sz / 2, pad + r * (sz + gap) + sz / 2]; };
    o += '<rect class="im-ring" x="1.5" y="1.5" width="97" height="97" rx="22"/><rect class="im-frame" x="5" y="5" width="90" height="90" rx="18"/>';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      seed = (seed * 9301 + 49297) % 233280; var t = (r + c) % 2 ? 0 : 1 + (seed % 3), x = pad + c * (sz + gap), y = pad + r * (sz + gap);
      o += '<g class="im-t" style="--d:' + (k++ * (opt.fast ? 18 : 28)) + 'ms;transform-origin:' + (x + sz / 2).toFixed(1) + 'px ' + (y + sz / 2).toFixed(1) + 'px"><rect x="' + x.toFixed(1) + '" y="' + (y + 1.6).toFixed(1) + '" width="' + sz.toFixed(1) + '" height="' + sz.toFixed(1) + '" rx="' + (sz / 5).toFixed(1) + '" fill="rgba(40,20,10,.28)"/><rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + sz.toFixed(1) + '" height="' + sz.toFixed(1) + '" rx="' + (sz / 5).toFixed(1) + '" fill="' + TILE_C[t] + '"/>' +
        (t && sz > 14 && (r * 3 + c) % 4 === 1 ? '<path d="M' + (x + sz * .38).toFixed(1) + ' ' + (y + sz * .7).toFixed(1) + 'l1.5 -4M' + (x + sz * .5).toFixed(1) + ' ' + (y + sz * .7).toFixed(1) + 'v-5M' + (x + sz * .62).toFixed(1) + ' ' + (y + sz * .7).toFixed(1) + 'l-1.5 -4" stroke="rgba(30,70,25,.55)" stroke-width="1.6" stroke-linecap="round" fill="none"/>' : '') + '</g>';
    }
    (opt.rock || []).forEach(function (q) { var p = at(q[0], q[1]); o += '<g class="im-f" style="--d:' + (k * 28 + 60) + 'ms"><ellipse cx="' + p[0] + '" cy="' + (p[1] + 3) + '" rx="' + sz * .34 + '" ry="' + sz * .1 + '" fill="rgba(40,20,10,.3)"/><path d="M' + (p[0] - sz * .3) + ' ' + (p[1] + 2) + 'c0-' + sz * .3 + ' ' + sz * .18 + '-' + sz * .36 + ' ' + sz * .32 + '-' + sz * .34 + 'c' + sz * .18 + ' 0 ' + sz * .28 + ' ' + sz * .14 + ' ' + sz * .28 + ' ' + sz * .34 + 'z" fill="#9A8E84" stroke="#4A3A33" stroke-width="1.6"/></g>'; });
    (opt.hole || []).forEach(function (q) { var p = at(q[0], q[1]); o += '<g class="im-f" style="--d:' + (k * 28 + 90) + 'ms"><ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="' + sz * .3 + '" ry="' + sz * .26 + '" fill="#14100E" stroke="#4A3A33" stroke-width="1.4"/><ellipse cx="' + p[0] + '" cy="' + (p[1] + sz * .08) + '" rx="' + sz * .18 + '" ry="' + sz * .1 + '" fill="#000"/></g>'; });
    var pts = route.map(function (q) { return at(q[0], q[1]); }), d = 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L');
    var w = opt.thick || (n > 4 ? 6.5 : n > 3 ? 8 : 10), rd = 'style="--d:' + (k * (opt.fast ? 18 : 28) + 120) + 'ms"';
    o += '<g class="im-river" ' + rd + '><path d="' + d + '" pathLength="1" stroke="#1B4E7E" stroke-width="' + (w + 3.4) + '"/><path d="' + d + '" pathLength="1" stroke="#3C9BEA" stroke-width="' + w + '"/><path class="im-hi" d="' + d + '" pathLength="1" stroke="rgba(255,255,255,.75)" stroke-width="' + (w * .22).toFixed(2) + '"/></g>';
    var s0 = pts[0], e = pts[pts.length - 1];
    o += '<g class="im-pool" ' + rd + ' style="transform-origin:' + s0[0] + 'px ' + s0[1] + 'px"><circle cx="' + s0[0] + '" cy="' + s0[1] + '" r="' + (w * .95) + '" fill="#3C9BEA" stroke="#FFF4E6" stroke-width="2.6"/><circle cx="' + s0[0] + '" cy="' + s0[1] + '" r="' + (w * .95 + 1.3) + '" fill="none" stroke="#1B4E7E" stroke-width="1.4"/></g>';
    o += '<path class="im-spark" style="--d:' + (k * (opt.fast ? 18 : 28) + 560) + 'ms;transform-origin:' + e[0] + 'px ' + e[1] + 'px" d="M' + e[0] + ' ' + (e[1] - 7) + 'q1.4 5.6 7 7q-5.6 1.4-7 7q-1.4-5.6-7-7q5.6-1.4 7-7z" fill="#F5B53A" stroke="#8A4A0A" stroke-width="1.3" stroke-linejoin="round"/>';
    return '<svg class="imap' + (opt.cls ? ' ' + opt.cls : '') + '" viewBox="0 0 100 100" aria-hidden="true">' + o + '</svg>';
  }
  function learnEndArt() {
    $('leBadge').innerHTML = '<i class="le-halo"></i><i class="le-halo"></i>' + iconMap(3, [[1, 0], [2, 1], [0, 2]], { thick: 12, cls: 'im-check', fast: true });   // the tick is a river: down into the dip, then up to the spark
    var lv = [[3, [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]], {}], [4, [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2], [3, 2], [3, 3]], { rock: [[2, 1]] }], [5, [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2], [2, 3], [3, 3], [4, 3], [4, 4]], { rock: [[1, 3]], hole: [[3, 1]] }]];
    var line = { b: '5\u00D75 \u00B7 2 stones \u00B7 arrows after your first pour', i: '7\u00D77 \u00B7 2 stones \u00B7 rocks', p: '8\u00D78 \u00B7 3 stones \u00B7 rocks and <b>holes</b>' };   // Build 135: arrows come after the first pour, so the card says so
    document.querySelectorAll('#learnEnd .le-trail li').forEach(function (li, i) {
      var d = ORDER[i]; if (!d) return;
      li.innerHTML = '<span class="le-grid le-pl lv-' + d + '" aria-hidden="true" style="--row:' + i + '">' + lvPlant(d) + '</span><span class="le-txt"><b>' + DIFF[d].name + '</b><span>' + line[d] + ' \u00B7 ' + triesFor(d, todayKey()) + ' tries</span></span>';
    });
    void lv;
  }
  var cardN = 0;
  var LEARN_TITLES = { learnWelcome: 'Welcome to Runnel', learnCards: 'How it works', learnTry: 'Quick tutorial', learnEnd: 'You\u2019re ready' };
  function learnPanel(id) {
    ['learnWelcome', 'learnCards', 'learnTry', 'learnEnd'].forEach(function (p) { $(p).hidden = p !== id; });
    var d = $('dlgLearn'), t = $('learnTitle'), inner = id !== 'learnWelcome';
    var tt = id === 'learnWelcome' && learnHow ? 'How to play' : LEARN_TITLES[id];   // opened from "How does this work?" (or once you play): named after what you asked for
    if (t.textContent !== tt) { t.textContent = tt; t.classList.remove('lsin'); void t.offsetWidth; t.classList.add('lsin'); }   // the title says where you are
    var fromSheet = !!d.dataset.back, gb = d.querySelector('.sback.abs');
    $('learnBackBtn').hidden = !(inner || fromSheet); d.classList.toggle('hasback', inner || fromSheet);
    if (gb) gb.hidden = true;   // one Back, always in the header row next to the title
    $('lwSkip').hidden = !!store.get('learned', 0) || !!store.get('seenHelp', false);   // already playing today's maps: the X is the way back, no second exit
    if (id === 'learnEnd') {
      var back = !!store.get('learned', 0);
      $('learnBack').hidden = !back;
      document.querySelector('#learnEnd [data-learn="b"]').hidden = back;   // one way out, not two that look alike
      $('learnEndLead').textContent = back ? 'All set! Head back to your map.' : 'That\u2019s all there is to it.';
      document.querySelectorAll('#learnEnd [data-learn]').forEach(function (b, k) { b.className = 'cta' + (back || k ? ' alt' : ''); });
      learnEndArt();
    }
    if (id !== 'learnCards') clearInterval(miniTimer);
  }
  var miniTimer = 0;
  /* Draws a tiny map; with animate, the stone drops in first, then the water rolls square by square, then it loops. */
  function miniBoard(el, stones, river, arrows, animate, opt) {
    clearInterval(miniTimer);
    opt = opt || {};
    var M = opt.map || { w: LEARN.w, h: LEARN.h, rows: 3, spring: 0, flowers: LEARN.flowers };
    var list = [], hts = Int8Array.from(M.h);
    if (opt.feat) hts.feat = opt.feat;
    var score = opt.score || null; if (score) { score.textContent = ''; score.classList.remove('on'); }
    el.innerHTML = ''; el.style.gridTemplateColumns = 'repeat(' + M.w + ', minmax(0, 1fr))';   // Build 146: squares never grow with their contents, so the tutorial board can shrink on short screens
    el.classList.remove('arrowsin'); void el.offsetWidth; if (arrows) el.classList.add('arrowsin');
    M.h.forEach(function (v, i) { var c = makeCell(v, i, M.w, hts.feat, opt.feat ? { spring: M.spring, flowers: [] } : M); c.tabIndex = -1; el.appendChild(c); list.push(c); });
    var r = river ? R.simulate(hts, M.w, M.rows, M.spring, stones) : null;
    if (r) r.pour = M.spring;
    var dirs = arrows ? R.flowDirs(hts, M.w, M.rows, stones) : null;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || !r || reduce) { paint(list, M.w, r, stones, null, false, dirs); return r; }
    var k = -2, n = 0, shown = new Uint8Array(M.h.length);
    var fogAll = function () { if (opt.fog) list.forEach(function (c, i) { c.classList.toggle('fog', i !== 0 && i !== 3); }); };
    var clearAround = function (x) {
      if (!opt.fog) return;
      [x, x - 1, x + 1, x - M.w, x + M.w].forEach(function (q) {
        if (q < 0 || q >= M.h.length || (Math.abs(q % M.w - x % M.w) > 1)) return;
        if (list[q].classList.contains('fog')) { list[q].classList.remove('fog'); list[q].style.setProperty('--fd', '0ms'); list[q].classList.add('unfog'); }
      });
    };
    paint(list, M.w, r, [], shown, false, dirs); fogAll();
    miniTimer = setInterval(function () {
      if (!document.body.contains(el)) { clearInterval(miniTimer); return; }
      k++;
      if (k === -1) { paint(list, M.w, r, stones, shown, false, dirs); stones.forEach(function (x) { list[x].classList.add('settle'); }); return; }
      if (k >= 0 && k < r.steps.length) {
        r.steps[k].forEach(function (x) {
          shown[x] = 1; list[x].classList.add('pop'); n++; clearAround(x);
        });
        paint(list, M.w, r, stones, shown, false, dirs);
        if (score && k === r.steps.length - 1) { var fw = R.wateredCount(r, M.flowers); score.textContent = fw + ' of ' + M.flowers.length + ' fires' + (fw === M.flowers.length ? '!' : ''); score.classList.add('on'); }
        return;
      }
      if (k > r.steps.length + 4) {
        k = -2; n = 0; shown = new Uint8Array(M.h.length);
        list.forEach(function (c) { c.classList.remove('pop', 'settle', 'unfog'); var q = c.querySelector('.kc'); while (q) { q.remove(); q = c.querySelector('.kc'); } });
        fogAll();
        if (score) { score.textContent = ''; score.classList.remove('on'); }
        paint(list, M.w, r, [], shown, false, dirs);
      }
    }, 420);
    return r;
  }
  function showCard() {
    var c = CARDS[cardN], r = miniBoard($('cardBoard'), c.stones, c.river, c.arrows, true, { count: c.count, map: c.map, feat: c.feat, fog: c.fog, score: c.count ? $('cardScore') : null });
    var cb = $('learnCards'); cb.classList.remove('cardin'); void cb.offsetWidth; cb.classList.add('cardin');
    $('cardTitle').textContent = (cardN + 1) + '. ' + c.t;
    $('cardScore').hidden = !c.count;
    $('cardSay').textContent = tapWords(c.say);
    Array.prototype.forEach.call($('cardDots').children, function (d, k) { d.className = k === cardN ? 'on' : ''; });
    $('cardBack').disabled = cardN === 0;
    $('cardNext').textContent = cardN === CARDS.length - 1 ? 'Got it!' : 'Next';
  }
  var learnHow = false;
  function openLearn(how) {
    learnHow = how === true || !!store.get('learned', 0) || !!store.get('seenHelp', false);
    $('welcomeLead').textContent = 'Meet Drip, a little water drop. Place stones so the water rolls downhill to every fire. Three new maps every day.';
    miniBoard($('welcomeBoard'), [1], true, false, true);
    learnPanel('learnWelcome');
    pushDlg('dlgLearn');
    learnPanel('learnWelcome');   // again once the sheet knows where it was opened from, so its Back sits in the header
  }
  /* The guided intro: pour, place a stone, pour again, then one more tiny map that shows water splitting.
     target: the square to tap (the spring means Pour), -1 = a message with a Next/Continue button. */
  var LEARN_STEPS = [
    { map: LEARN, act: 'pour', dot: 0, what: 'Meet Drip, the water drop. The water starts here and always rolls to the lowest square next to it.', act2: 'Tap Pour to let it roll.' },
    { map: LEARN, act: 'stone', target: 1, dot: 1, what: 'The water ran right, away from the fire at the bottom.', act2: 'Tap the glowing square to drop your stone there.' },
    { map: LEARN, act: 'pour', dot: 2, what: 'Your stone blocks that way, so the water has to turn.', act2: 'Tap Pour again.' },
    { map: LEARN, act: 'next', dot: 2, what: 'Both fires are out! That’s the whole idea.', act2: 'Tap Next for one last trick.' },
    { map: LEARN_SPLIT, act: 'pour', mark: 4, dot: 3, what: 'See the square with two arrows? The two lowest squares next to it are the same height, so the water splits.', act2: 'Tap Pour and watch it split.' },
    { map: LEARN_SPLIT, act: 'next', dot: 3, last: true, what: 'One pour, two fires! When the two lowest squares are the same height, the water goes both ways.', act2: 'Tap Continue to finish the tutorial.' }
  ];
  function learnMap(M) {
    var el = $('learnBoard'), list = [];
    el.innerHTML = ''; el.style.gridTemplateColumns = 'repeat(' + M.w + ', 1fr)';
    var lw = 'calc(min(100%, var(--ltmax, 100%)) * ' + (M.w / LEARN.w).toFixed(4) + ')'; el.style.setProperty('width', lw, 'important'); el.style.setProperty('max-width', lw, 'important');   // Build 146: on short screens CSS caps the board (--ltmax), so the words under it stay clear of Pour el.style.marginLeft = el.style.marginRight = 'auto';   // squares stay the same size, so the sheet never changes height between the two maps
    M.h.forEach(function (v, i) { var c = makeCell(v, i, M.w, null, M); el.appendChild(c); list.push(c); });
    learn.map = M; learn.list = list; learn.hts = Int8Array.from(M.h); learn.stones = [];
    el.classList.remove('lt-in'); void el.offsetWidth; el.classList.add('lt-in');
  }
  function startTry() {
    learnPanel('learnTry');
    learn = { step: 0, busy: false };
    learnMap(LEARN);
    $('learnEnd').hidden = true;
    learnShow();
  }
  /* What to do next is always on screen: what just happened, then the one thing to tap (it changes with a soft fade). */
  function learnSayIt(what, act, warn) {
    var w = $('learnWhat'), d = $('learnDo');
    if (w.textContent !== what) { w.textContent = what; w.classList.remove('lsin'); void w.offsetWidth; w.classList.add('lsin'); }
    act = tapWords(act || '');   // "Click" with a mouse, everywhere in the line
    d.textContent = act; d.classList.toggle('warn', !!warn); d.classList.remove('lsin'); void d.offsetWidth; d.classList.add('lsin');
  }
  function learnShow(river, shown, what) {
    var st = LEARN_STEPS[learn.step], M = learn.map, rows = M.h.length / M.w, dirs = R.flowDirs(learn.hts, M.w, rows, learn.stones);
    paint(learn.list, M.w, river || null, learn.stones, shown || null, false, river ? null : dirs);
    var lr = {};
    learn.list.forEach(function (c, i) {
      var tgt = st.act === 'stone' && i === st.target && !learn.busy;
      if (tgt) lr[i] = 'hint'; else if (i === st.mark && !river) lr[i] = 'mark';
      c.classList.toggle('glow', tgt);
      var lb = (c.getAttribute('aria-label') || '').replace(/ \((tap|click) here\)$/, '');
      c.setAttribute('aria-label', lb + (tgt ? ' (' + tapWord().toLowerCase() + ' here)' : ''));
      c.classList.toggle('lmark', i === st.mark && !river);
      var g = c.querySelector('.lt-ghost'); if (tgt && !g) { g = document.createElement('i'); g.className = 'lt-ghost'; c.appendChild(g); } else if (!tgt && g) g.remove();   // where the stone goes, shown faintly
    });
    ringsOn(learn.list, M.w, lr);   // the same orange ring as the game's hint
    ltTray(st.act === 'stone' && !learn.busy);
    if (st.act !== 'stone' || learn.busy) $('learnStone').classList.remove('armed');
    Array.prototype.forEach.call($('learnDots').children, function (d, k) { d.className = k < st.dot ? 'done' : k === st.dot ? 'on' : ''; });
    learnSayIt(what || st.what, learn.busy ? 'Watch the water…' : st.act2);
    var b = $('learnPour');
    b.textContent = st.act === 'next' ? (st.last ? 'Continue' : 'Next') : 'Pour';
    b.disabled = learn.busy || st.act === 'stone';
    b.classList.toggle('ready', !b.disabled);
  }
  function ltTray(on) { $('learnTray').classList.toggle('on', on); $('learnTry').classList.toggle('trayon', on); }   // the stone tray and Pour share one slot: the class says which one shows
  function learnNudge(el) { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }
  function learnTap(i) {
    if (!learn || learn.busy) return;
    var st = LEARN_STEPS[learn.step];
    if (st.act === 'pour') { learnSayIt(st.what, 'Tap the Pour button below.', true); learnNudge($('learnPour')); return; }   // the board never pours by itself
    if (st.act !== 'stone') { learnNudge($('learnPour')); return; }
    if (i !== st.target) { learnNudge(learn.list[i]); learnSayIt(st.what, 'Not that one: tap the glowing square.', true); return; }
    learnDropStone(i);
  }
  function learnDropStone(i) {   // the stone flies from the tray onto the square
    var from = $('learnStone'), to = learn.list[i], done = function () { learn.busy = false; learn.stones = [i]; learn.step++; buzz(12); thock(); learnShow(); to.classList.add('settle'); setTimeout(function () { to.classList.remove('settle'); }, 420); };
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !from.animate) { done(); return; }
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), fly = document.createElement('i');
    var K = zk(); fly.className = 'lt-fly'; fly.style.cssText = 'left:0;top:0;width:' + a.width / K + 'px;height:' + a.height / K + 'px';
    document.getElementById('dlgLearn').appendChild(fly);
    var o = ltOrigin(fly); fly.style.left = (a.left - o.x) / K + 'px'; fly.style.top = (a.top - o.y) / K + 'px';
    var dx = (b.left + b.width / 2 - (a.left + a.width / 2)) / K, dy = (b.top + b.height / 2 - (a.top + a.height / 2)) / K, sc = Math.min(b.width, b.height) * .62 / a.width;
    learn.busy = true; ltTray(false);
    var an = fly.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: 'translate(' + dx * .5 + 'px,' + (dy * .5 - 40) + 'px) scale(' + (1 + sc) / 2 * 1.15 + ')', offset: .55 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ')' }], { duration: 520, easing: 'cubic-bezier(.45, 0, .3, 1)' });
    an.onfinish = function () { fly.remove(); done(); };
  }
  /* The tutorial's stone works exactly like the game's: drag it onto the glowing square, or tap it and then tap the square. */
  var ltDrag = null;
  /* The sheet is a transformed box, so 'position: fixed' inside it is measured from the sheet, not the screen.
     Find where (0,0) of a fixed child really lands, so a stone drawn under the finger stays under the finger. */
  function ltOrigin(el) { var t = el.style.transform; el.style.transform = 'none'; var r = el.getBoundingClientRect(), cs = getComputedStyle(el); el.style.transform = t; return { x: r.left - (parseFloat(cs.left) || 0) * zk(), y: r.top - (parseFloat(cs.top) || 0) * zk() }; }
  function ltCellAt(x, y) { var el = document.elementFromPoint(x, y), c = el && el.closest && el.closest('#learnBoard .cell'); return c ? +c.dataset.i : -1; }
  function ltPlace(i) { learn.busy = false; learn.stones = [i]; learn.step++; buzz(12); thock(); $('learnStone').classList.remove('armed'); learnShow(); var to = learn.list[i]; to.classList.add('settle'); setTimeout(function () { to.classList.remove('settle'); }, 420); }
  $('learnStone').addEventListener('pointerdown', function (e) {
    var st = learn && LEARN_STEPS[learn.step];
    if (!st || learn.busy || st.act !== 'stone') return;
    ltDrag = { x: e.clientX, y: e.clientY, moved: false, ghost: null, over: -1, id: e.pointerId };
    try { this.setPointerCapture(e.pointerId); } catch (er) {}
  });
  $('learnStone').addEventListener('pointermove', function (e) {
    if (!ltDrag) return;
    if (!ltDrag.moved && Math.abs(e.clientX - ltDrag.x) + Math.abs(e.clientY - ltDrag.y) < 8) return;
    if (!ltDrag.moved) {
      ltDrag.moved = true; this.classList.remove('armed');
      var cw = learn.list[0] ? learn.list[0].offsetWidth : 40; ltDrag.gs = Math.round(Math.max(36, Math.min(72, cw * 1.12)));   // same size as the stone in your hand in the game
      ltDrag.ghost = document.createElement('div'); ltDrag.ghost.className = 'ghoststone lt-drag';
      ltDrag.ghost.style.width = ltDrag.ghost.style.height = ltDrag.gs + 'px';
      $('dlgLearn').appendChild(ltDrag.ghost); this.classList.add('dragging');
      ltDrag.o = ltOrigin(ltDrag.ghost);
    }
    var K = zk();
    ltDrag.ghost.style.transform = 'translate(' + ((e.clientX - ltDrag.o.x) / K - ltDrag.gs / 2) + 'px,' + ((e.clientY - ltDrag.o.y) / K - ltDrag.gs / 2 - 8) + 'px)';
    var i = ltCellAt(e.clientX, e.clientY);
    if (i !== ltDrag.over) { if (ltDrag.over >= 0 && learn.list[ltDrag.over]) learn.list[ltDrag.over].classList.remove('drop'); ltDrag.over = i; if (i >= 0) learn.list[i].classList.add('drop'); }
    e.preventDefault();
  });
  function ltEnd(commit) {
    if (!ltDrag) return;
    var d = ltDrag, st = learn && LEARN_STEPS[learn.step]; ltDrag = null;
    $('learnStone').classList.remove('dragging');
    if (d.ghost) d.ghost.remove();
    if (d.over >= 0 && learn && learn.list[d.over]) learn.list[d.over].classList.remove('drop');
    if (!learn || !st || st.act !== 'stone') return;
    if (!d.moved) {   // a tap picks the stone up, like in the game
      var on = !$('learnStone').classList.contains('armed');
      $('learnStone').classList.toggle('armed', on);
      learnSayIt(st.what, on ? 'Now tap the glowing square.' : st.act2);
      return;
    }
    if (!commit || d.over < 0) { learnSayIt(st.what, 'Drop it on the glowing square.', true); return; }
    if (d.over !== st.target) { learnNudge(learn.list[d.over]); learnSayIt(st.what, 'Not that one: drop it on the glowing square.', true); return; }
    ltPlace(d.over);
  }
  $('learnStone').addEventListener('pointerup', function () { ltEnd(true); });
  $('learnStone').addEventListener('pointercancel', function () { ltEnd(false); });
  function learnPourNow() {
    var st = LEARN_STEPS[learn.step], M = learn.map, rows = M.h.length / M.w;
    var r = R.simulate(learn.hts, M.w, rows, M.spring, learn.stones); r.pour = M.spring;
    var shown = new Uint8Array(M.h.length), k = 0;
    learn.busy = true; learnShow(r, shown);
    flowSound(r.steps.length, 260, 0.26);   // the first square lights after one interval
    var timer = setInterval(function () {
      r.steps[k++].forEach(function (x) { shown[x] = 1; });
      paint(learn.list, M.w, r, learn.stones, shown, false, null);
      if (k >= r.steps.length) {
        clearInterval(timer); learn.busy = false;
        learn.step++;
        var fw = R.wateredCount(r, M.flowers), nx = LEARN_STEPS[learn.step];
        learnShow(r, shown, fw < M.flowers.length ? fw + ' of ' + M.flowers.length + ' fires out. ' + nx.what : nx.what);
        if (fw === M.flowers.length) chime(true);
      }
    }, 260);
  }
  $('learnBoard').addEventListener('click', function (e) { var c = e.target.closest('.cell'); if (c) learnTap(+c.dataset.i); });
  $('learnPour').addEventListener('click', function () {
    if (!learn || learn.busy) return;
    var st = LEARN_STEPS[learn.step];
    if (st.act === 'pour') { learnPourNow(); return; }
    if (st.act === 'next' && !st.last) {     // Next: on to the splitting map
      uiSound('step'); learn.step++;
      if (LEARN_STEPS[learn.step].map !== learn.map) learnMap(LEARN_STEPS[learn.step].map);
      learnShow(); return;
    }
    if (st.last) { learn = null; learnPanel('learnEnd'); }
  });
  $('learnBackBtn').addEventListener('click', function () {   // Back inside the intro: a step back in the tutorial, else the welcome page
    if (!$('learnWelcome').hidden) { sheetBack($('dlgLearn')); return; }   // on the welcome page: back to the sheet it was opened from
    if (learn && !learn.busy && learn.step > 0 && !$('learnTry').hidden) {
      var st = learn.step - 1; while (st > 0 && LEARN_STEPS[st].act === 'next') st--;   // land on a step you can do again
      if (LEARN_STEPS[st].map !== learn.map || st < learn.step) { learn.step = st; learnMap(LEARN_STEPS[st].map); if (st >= 2 && LEARN_STEPS[st].map === LEARN) learn.stones = [LEARN_STEPS[1].target]; learnShow(); return; }
    }
    if (learn && learn.busy) return;
    learn = null; learnPanel('learnWelcome'); miniBoard($('welcomeBoard'), [1], true, false, true);
  });
  $('lwTry').addEventListener('click', startTry);
  $('cardTry').addEventListener('click', startTry);
  function learnExit() { if (store.get('learned', 0)) closeDlg($('dlgLearn')); else document.querySelector('#learnEnd [data-learn="b"]').click(); }   // a returning player goes back to the map they were on
  $('lwSkip').addEventListener('click', learnExit);
  $('learnBack').addEventListener('click', function () { closeDlg($('dlgLearn')); });
  $('lwTry').addEventListener('click', function () { store.set('seenHelp', true); });
  $('dlgLearn').addEventListener('close', function () { store.set('seenHelp', true); clearInterval(miniTimer); if (Object.keys(store.get('hist', {})).length || store.get('hist:b', null) || store.get('hist:p', null)) store.set('learned', 1); });
  $('cardBack').addEventListener('click', function () { if (cardN) { cardN--; showCard(); } });
  $('cardNext').addEventListener('click', function () { if (cardN < CARDS.length - 1) { cardN++; showCard(); } else learnExit(); });

  /* ---------- wiring ---------- */
  $('board').addEventListener('click', function (e) {
    if (suppressClick) return;
    var c = e.target.closest('.cell');
    if (c) onCell(+c.dataset.i);
  });
  $('tray').addEventListener('click', function (e) {
    if (e.target.closest('#stUndo')) { undoStones(); return; }
    if (suppressClick || !e.target.closest('.tstone') || !canEdit()) return;
    armed = !armed; clearSel(); render();
  });
  $('helpLearn').addEventListener('click', function () { openLearn(); });

  /* The first hint of the day asks first: it halves that map's drops. Past days score nothing, so they don't ask. */
  function askHint() {
    if (!practice && !day.hints && store.get('hintAsked', '') !== diff + key) { openDlg('dlgHint'); return; }   // asked once on each level (Beginner, Intermediate, Pro and the weekly map), not once a day
    useHint();
  }
  $('chipHint').addEventListener('click', askHint);
  $('hintYes').addEventListener('click', function () { store.set('hintAsked', diff + key); closeDlg($('dlgHint')); useHint(); });
  $('chips').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'chipPerfect') { flipAnswer(); return; }
    if (b.id === 'chipResult') { openDone(); return; }
    if (b.id === 'chipRushSkip') { if (rush && !rush.busy && !anim && Date.now() - (rush.skipAt || 0) > 450) { rush.skipAt = Date.now(); rush.endAt -= 5000; rush.combo = 0; rush.last = 'You skipped the last map (\u22125s).'; timeFloat('\u22125s', 'loss'); rushTick(); if (rush && rush.left > 0) rushMap(); render(); } return; }
    if (b.id === 'chipNewPractice') { modeFx = 1; loadPractice(undefined, true); return; }
    if (b.id === 'chipNewBig') { modeFx = 1; loadPractice(7); return; }
    if (b.id === 'chipDaily') { modeFx = -1; goToday(); return; }
    if (b.id === 'chipPast') { openPast('Past days'); return; }
    if (b.id === 'chipRush') { askRush(); return; }
    replay(+b.dataset.pour);
  });
  document.querySelectorAll('[data-set]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.getAttribute('aria-disabled') === 'true') { if (b.dataset.set === 'nums') toast('Height numbers stay on while High contrast is on.'); return; }
      if (b.dataset.set === 'theme') { setTheme(b.dataset.val, b); return; }
      if (b.dataset.val) { setSetting(b.dataset.set, b.dataset.val); return; }
      setSetting(b.dataset.set, !settings[b.dataset.set]);
      if (b.dataset.set === 'sound' && settings.sound) { drip(1, 4); setTimeout(function () { drip(3, 4); }, 140); }
      if (b.dataset.set === 'haptics') buzz(20);
    });
  });
  $('atlasPrev').addEventListener('click', function () { openAtlas(-1); });
  $('atlasNext').addEventListener('click', function () { openAtlas(1); });
  $('atlasGrid').addEventListener('click', function (e) { var b = e.target.closest('[data-day]'); if (b) openDay(b.dataset.day, b.dataset.d); });
  $('pcShare').addEventListener('click', sharePostcard);
  $('pcSave').addEventListener('click', savePostcard);
  document.querySelectorAll('[data-pc]').forEach(function (b) {
    b.addEventListener('click', function () { postcardFull = b.dataset.pc === 'full'; openPostcard(); });
  });
  $('menuExport').addEventListener('click', doExport);
  /* Delete this player from the server (two taps, so a slip can't do it). Progress on this phone stays;
     the next score starts a fresh nickname. */
  $('menuForget').addEventListener('click', function () {
    var b = this;
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = tapWord() + ' to confirm'; clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('sure'); b.textContent = 'Delete'; }, 8000); return; }
    clearTimeout(b._t); b.classList.remove('sure'); b.textContent = 'Delete';
    var a = acct();
    if (!a || !a.uid || !a.token) { toast('Nothing of yours is on our server yet.'); return; }
    if (forgetting) return;
    b.disabled = true;
    forgetting = true; clearTimeout(retryFlush.t);   // no score or key swap goes out from now on, and a waiting resend is called off
    var waited = 0;
    (function go() {   // a score or key swap already on its way finishes first (each gives up within API_MS), so none lands after the delete
      if ((flushing || rotating) && waited < API_MS + 2000) { waited += 200; setTimeout(go, 200); return; }
      var a1 = acct() || a;   // the key may have just been swapped
      api('forget', { uid: a1.uid, token: a1.token }).then(function (j) {
        b.disabled = false;
        if (j && j.ok) {
          forgetting = false; clearTimeout(retryFlush.t);
          var td = todayKey(), keep = store.get('outbox', []).filter(function (x) { return x.diff === 'w' || x.date !== td; });   // only today's daily scores stay off the board: a waiting Weekly try or a late score from another day still goes, under the new nickname
          store.set('outbox', keep); store.set('hasRecords', false); store.set('offBoard', td); $('rowForget').hidden = true; newId();   // a late Intermediate or Pro score goes again from that day's first try
          toast('Deleted. Your scores count again from tomorrow.'); if (keep.length) flushScores(); return;
        }
        forgetting = false; flushScores();
        toast(serverSays(j, j && j.status === 401 ? 'Your leaderboard name moved to another device. Delete it from that device.' : 'Couldn\u2019t delete right now. Try again in a minute.'));
      }, function () { b.disabled = false; forgetting = false; flushScores(); toast('Couldn\u2019t reach our server. Try again when you\u2019re online.'); });
    })();
  });
  /* The Delete row shows only for players who have something on our server (a score or a chosen name). */
  function showForget() {
    var row = $('rowForget'), a = acct(); if (!row) return;
    row.hidden = !store.get('hasRecords', false);
    if (!a || !a.uid || !a.token) { row.hidden = true; store.set('hasRecords', false); return; }
    api('check', { uid: a.uid, token: a.token }).then(function (j) {
      var has = !!(j && j.ok && j.records); store.set('hasRecords', has); row.hidden = !has;
    }, function () {});
  }
  $('menuRestore').addEventListener('click', doRestorePrompt);
  $('ioGo').addEventListener('click', ioGo);
  window.addEventListener('online', renderFoot);
  window.addEventListener('offline', renderFoot);
  $('btnHelp').addEventListener('click', function () { if (store.get('seenHelp', false)) openHelp(); else openLearn(); });
  $('btnMenu').addEventListener('click', openMenu);
  QUEUE_IDS.forEach(function (id) { $(id).addEventListener('click', function () { queue.done(id); }); });   // the button's own click ran (the browser's or ours): the queued tap is spent
  [['menuStats', 'stats'], ['menuSettings', 'settings']].forEach(function (m) {
    $(m[0]).addEventListener('click', function () { menuFrom = m[0]; menuPanel(m[1]); });
  });
  $('menuBack').addEventListener('click', function () { menuPanel('home'); });
  document.querySelectorAll('.srow .srow-t').forEach(function (t) {
    var sw = t.parentNode.querySelector('.switch');
    if (sw) t.addEventListener('click', function () { sw.click(); });
  });
  $('dlgMenu').addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('dlgMenu').dataset.panel !== 'home') { e.preventDefault(); e.stopPropagation(); menuPanel('home'); } });
  $('dlgMenu').addEventListener('cancel', function (e) { if ($('dlgMenu').dataset.panel !== 'home') { e.preventDefault(); menuPanel('home'); } });
  $('menuHelp').addEventListener('click', function () { if (store.get('seenHelp', false)) openHelp(); else openLearn(); });
  $('btnShare').addEventListener('click', function () { if (Date.now() - (window.__doneAt || 0) > 600) share(); });   // ignore a tap that only opened the results                 // one tap, like Wordle
  $('btnPicture').addEventListener('click', openPostcard);
  $('daysGrid').addEventListener('click', statTap); $('statsGrid').addEventListener('click', statTap);
  $('calGrid').addEventListener('click', dayTip($('calGrid'), $('calTip')));
  $('shText').addEventListener('click', share);
  $('shLink').addEventListener('click', function () { shareText(inviteText(), 'Invite a friend'); });
  $('menuShareGame').addEventListener('click', function () { shareText(inviteText(), 'Invite a friend'); });
  document.querySelectorAll('[data-fmt]').forEach(function (b) {
    b.addEventListener('click', function () { postcardFmt = b.dataset.fmt; openPostcard(); });
  });
  $('rushAgain').addEventListener('click', startRush);
  $('rushBack').addEventListener('click', function () { rushFrom = null; closeDlg($('dlgRush')); });   // "Back to today's maps" means today's maps, wherever the run started
  $('rushShare').addEventListener('click', function () {
    var sc = Number(store.get('rushLast', 0)) || Number($('rushScore').textContent) || 0, cb = $('rushCombo').textContent;
    shareText('Runnel Rush \u26A1 ' + sc.toLocaleString('en-US') + ' points\n\n\u23F1\uFE0F ' + $('rushMaps').textContent + ($('rushMaps').textContent === '1' ? ' map' : ' maps') + ' in one Rush' + (+$('rushPerf').textContent ? '\n\uD83D\uDCA7 ' + $('rushPerf').textContent + ' with every fire out' : '') + (+cb > 1 ? '\n\uD83D\uDD25 best combo \u00D7' + cb : '') + '\n\nBeat that? ' + SHARE_LINK, 'Share your Rush');
  });
  $('sdAll').addEventListener('click', function () { openBoard(diff, diff === 'w' ? 'week' : 0); });
  $('menuBoard').addEventListener('click', function () { openBoard('t'); });   // opens on the day total, like the results card
  $('doneLb').addEventListener('click', function () { openBoard('t'); });
  $('doneBadges').addEventListener('click', function (e) {
    var bc = e.target.closest('.bchip[data-bdef]');
    if (bc) { var on = bc.getAttribute('aria-expanded') !== 'true', out = $('doneBadgeDef');
      $('doneBadges').querySelectorAll('.bchip[data-bdef]').forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
      if (on) bc.setAttribute('aria-expanded', 'true');
      if (out) out.textContent = on ? bc.textContent.replace(/^\u2605\s*/, '') + ': ' + bc.dataset.bdef : '';
      buzz(8); return; }
    if (e.target.closest('#doneMoreBadges')) { var dn = $('dlgDone'); dn.classList.add('swap'); closeDlg(dn); openBadges('done'); } });
  document.querySelectorAll('[data-bd]').forEach(function (b) { b.addEventListener('click', function () { boardDiff = b.dataset.bd; if (boardDay === 'week') boardDay = 0; loadBoard(); }); });
  document.querySelectorAll('[data-bday]').forEach(function (b) { b.addEventListener('click', function () { boardDay = b.dataset.bday === 'all' || b.dataset.bday === 'week' ? b.dataset.bday : +b.dataset.bday; loadBoard(); }); });
  /* Reminders were removed (the game is browser-first now). A phone that had one turned on drops its push address once. */
  if (store.get('remind', null)) {
    try { localStorage.removeItem('runnel:v1:remind'); } catch (e) {}
    if ('serviceWorker' in navigator && 'PushManager' in window) navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) return; api('push', { sub: sub.toJSON(), off: true }).catch(function () {}); return sub.unsubscribe();
    }).catch(function () {});
  }
  function openProfile() { var a = acct(); $('nameInput').value = (a && a.name) || ''; $('nameErr').textContent = ''; pickAv = myAv(); renderAvPick(); $('pidText').textContent = myNum() ? '#' + myNum() : 'After your first score'; $('pidText').classList.toggle('none', !myNum()); $('pidCopy').hidden = !myNum(); pfPreview(); pushDlg('dlgName'); avGo(Math.floor(Math.max(0, pickAv) / AV_PER), true); }
  $('menuProfile').addEventListener('click', openProfile);
  function pfPreview() { var a = acct(); $('pfAv').src = avSrc(pickAv >= 0 ? pickAv : myAv()); $('pfName').textContent = $('nameInput').value.trim() || myAlias(); $('pfPid').textContent = myNum() ? 'Player #' + myNum() : ''; }
  $('nameInput').addEventListener('input', function () { pfPreview(); });
  /* About: socials (filled in once the accounts exist) and the small print */
  var SOCIAL = { instagram: '', youtube: '', tiktok: '', x: '' };   // e.g. instagram: 'https://instagram.com/playrunnel'
  var MAIL = { support: '', business: '' };   // e.g. support: 'runnel.support@gmail.com' (help, bugs, copyright), business: 'runnel.biz@gmail.com' (sponsorships)
  var DOCS = {
    docTerms: [
      ['Free to play', 'Runnel is free: no ads, no purchases, no sign-up. If that ever changes, these terms and our privacy notes change first.'],
      ['Play fair', 'No bots, scripts, changed copies of the game or bug tricks to move scores. Our server replays every score on the real map, and we can remove scores or slow down players who break this.'],
      ['Your name', 'You start with a random nickname. If you pick your own, keep it kind and not your full real name: no contact details, school, address, other people\u2019s names, hate, ads or pretending to be someone. We can change or remove any name.'],
      ['Young players', 'Runnel is for all ages. Your name and picture show on the public leaderboard, so if you\u2019re under 13, keep the random nickname. A parent or guardian can remove it any time with \u2018Delete my leaderboard data\u2019 in Settings.'],
      ['Our game', 'Share your scores, screenshots and links as much as you like. The maps, art and code are Spry\u2019s (apart from the free pieces in Credits), so please don\u2019t copy, sell or reuse them.'],
      ['Other apps', 'Email, social and share buttons open other services, which have their own terms and privacy rules.'],
      ['No promises', 'We work hard to keep Runnel running, but it can go down, have bugs or lose progress, and we can\u2019t promise it won\u2019t. Nothing here takes away rights the law gives you.'],
      ['Changes', 'If these terms change, the date below changes too. Playing after that means you accept them.']
    ],
    docPrivacy: [
      ['What we keep', 'A random player ID, a player number, your name and picture if you pick them, and for each daily and Weekly map your score, stones, tries and when you played. That\u2019s what the leaderboards need.'],
      ['What others see', 'On leaderboards: your name or nickname, picture, player number, score and tries. Players who have finished a map, and everyone after two days (the Weekly map: once its week is over), can also see where you put your stones.'],
      ['Player number', 'It stays the same so players can be told apart, until you delete your data. It can\u2019t be used to sign in as you.'],
      ['What we never collect', 'We never ask for your email, phone number, password, location or contacts. No ads, analytics or tracking scripts: the game only talks to its own server. If you email us, we get your address and what you write.'],
      ['On this device', 'Your progress, settings, unsent scores and a secret key are saved in this browser. The key goes with your scores to prove they\u2019re yours, and our server keeps only a scrambled copy of it. Clearing site data removes what\u2019s on this device, not your leaderboard data.'],
      ['Spam protection', 'To stop spam we count requests by a scrambled form of your connection address, and by player ID for scores and name changes. Each count lasts 10 minutes to a day and is then removed.'],
      ['Where it lives', 'Cloudflare runs our server and database, so it handles your requests and keeps short technical logs for a few days to keep the game working and safe. We never sell your data or give it to anyone else to use.'],
      ['How long', 'Scores stay for past leaderboards until you delete them. Backup copies at Cloudflare expire within 30 days.'],
      ['Your choices', 'Change your name and picture any time in your profile. \u2018Delete my leaderboard data\u2019 in Settings (it shows once you have scores on the board) removes your name, picture and scores from our server and every leaderboard. Your progress on this device stays until you clear site data.']
    ],
    docCredits: [
      ['Profile pictures', 'Open Peeps by Pablo Stanley (CC0), made with DiceBear (MIT).'],
      ['Sounds', 'ZzFX by Frank Force (MIT).'],
      ['Confetti', 'canvas-confetti by Kiril Vatev (ISC).'],
      ['iPhone haptics', 'Technique from ios-haptics by Tijn (MIT).'],
      ['Icons', 'Lucide (ISC) and Simple Icons brand marks (CC0).'],
      ['Font', 'Fredoka (SIL Open Font License).']
    ]
  };
  function openAbout() {
    var CRI = ['<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 7M18 20a6 6 0 0 0-2.5-4.9"/>', '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>', '<path d="M4 20 9 7l8 8zM14 4l1 2M19 6l-2 1M20 11h-2M11 3v2"/>', '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M3 8v8M21 8v8M11 18h2"/>', '<rect x="3" y="3" width="8" height="8" rx="2"/><circle cx="17" cy="7" r="4"/><path d="M3 21l4-7 4 7zM14 14h7v7h-7z"/>', '<path d="M5 20 11 4h2l6 16M8 14h8"/>'];
    Object.keys(DOCS).forEach(function (id) { var el = $(id); if (el && !el.childNodes.length) el.innerHTML = DOCS[id].map(function (r, n) { return id === 'docCredits' ? '<p class="cred"><i class="cr-ic"><svg viewBox="0 0 24 24" aria-hidden="true">' + CRI[n % CRI.length] + '</svg></i><span><b>' + r[0] + '</b>' + r[1] + '</span></p>' : '<p><b>' + r[0] + '</b>' + r[1] + '</p>'; }).join('') + (id !== 'docCredits' ? '<p class="doc-date">Updated 29 December 2026</p>' : ''); });
    $('abVer').textContent = 'Version ' + BUILD + ' · Made by Spry';
    document.querySelectorAll('#abSocial [data-soc]').forEach(function (a) {
      var v = SOCIAL[a.dataset.soc]; a.classList.toggle('soon', !v);
      a.href = v ? (a.dataset.soc === 'email' ? 'mailto:' + v : v) : '#'; if (v && a.dataset.soc !== 'email') { a.target = '_blank'; a.rel = 'noopener'; }
      a.hidden = !v;   // Build 135: a link with no address yet is left out, not shown as a dead "#"
    });
    var anySoc = Object.keys(SOCIAL).some(function (k) { return SOCIAL[k]; }), anyMail = Object.keys(MAIL).some(function (k) { return MAIL[k]; });
    $('abSocial').hidden = !anySoc; var sl = $('abSocial').previousElementSibling; if (sl && sl.classList.contains('fieldlbl')) sl.hidden = !anySoc;
    document.querySelectorAll('#abPick [data-mail]').forEach(function (a) { a.hidden = !MAIL[a.dataset.mail]; });
    $('abContact').hidden = !anyMail; var cl = $('abContact').previousElementSibling; if (cl && cl.classList.contains('fieldlbl')) cl.hidden = !anyMail;
    if (!anyMail) $('abPick').hidden = true;
    pushDlg('dlgAbout');
  }
  $('btnAbout').addEventListener('click', openAbout);
  $('menuAbout').addEventListener('click', openAbout);
  $('abContact').addEventListener('click', function () { var pk = $('abPick'); pk.hidden = !pk.hidden; this.classList.toggle('open', !pk.hidden); });
  $('abPick').addEventListener('click', function (e) {
    var a = e.target.closest('[data-mail]'); if (!a) return; e.preventDefault();
    var to = MAIL[a.dataset.mail];
    if (!to) { a.classList.remove('nudge'); void a.offsetWidth; a.classList.add('nudge'); toast('Coming soon. We’re setting this inbox up.'); return; }
    var su = a.dataset.mail === 'business' ? 'Runnel: business / sponsorship' : 'Runnel: support';
    window.open('https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(to) + '&su=' + encodeURIComponent(su), '_blank', 'noopener');   // opens Gmail (the app on phones) with our address filled in
  });
  $('abSocial').addEventListener('click', function (e) { var a = e.target.closest('[data-soc]'); if (a && a.classList.contains('soon')) { e.preventDefault(); a.classList.remove('nudge'); void a.offsetWidth; a.classList.add('nudge'); toast('Coming soon. We’re setting this up.'); } });
  /* Folding sections in a sheet open and close with a soft height change, so the sheet grows and shrinks smoothly
     instead of jumping (in About, opening one folds the others). */
  function fold(d, open) {
    var want = d._want !== undefined ? d._want : d.open;
    if (want === open) return;
    var reduce = !d.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (d._fa) { d._fa.cancel(); d._fa = null; }
    if (reduce) { d.open = open; delete d._want; return; }
    var from = d.offsetHeight;
    d.open = false; var shut = d.offsetHeight; d.open = true; var full = d.offsetHeight;
    d._want = open;
    var a = d._fa = d.animate([{ height: from + 'px' }, { height: (open ? full : shut) + 'px' }], { duration: 340, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    a.onfinish = function () { d._fa = null; delete d._want; if (!open) d.open = false; };
    a.oncancel = function () { delete d._want; };
    if (!open) { var s = d.querySelector('summary'), box = d.closest('.dlg-body') || d.closest('dialog');
      if (s && box && s.getBoundingClientRect().top < box.getBoundingClientRect().top) s.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }
  document.addEventListener('click', function (e) {
    var s = e.target.closest('dialog details > summary'); if (!s) return;
    var d = s.parentNode; e.preventDefault();
    var open = !(d._want !== undefined ? d._want : d.open);
    if (open && d.closest('#dlgAbout')) document.querySelectorAll('#dlgAbout details').forEach(function (o) { if (o !== d) fold(o, false); });
    fold(d, open);
  });
  $('pidCopy').addEventListener('click', function () { var t = $('pidText').textContent; try { navigator.clipboard.writeText(t).then(function () { toast('Player number copied.'); }, function () {}); } catch (e) {} });
  $('avPick').addEventListener('scroll', function () { var b = this; cancelAnimationFrame(b._sr); b._sr = requestAnimationFrame(function () { avMark(Math.round(b.scrollLeft / Math.max(1, b.clientWidth))); }); }, { passive: true });
  $('avDots').addEventListener('click', function (e) { var d = e.target.closest('[data-avpg]'); if (d) avGo(+d.dataset.avpg); });
  $('avPick').addEventListener('click', function (e) { var b = e.target.closest('[data-av]'); if (!b) return; pickAv = +b.dataset.av; this.querySelectorAll('[data-av]').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); pfPreview(); var pa = $('pfAv'); pa.classList.remove('pop'); void pa.offsetWidth; pa.classList.add('pop'); buzz(8); });
  $('nameDice').addEventListener('click', function () { var i = $('nameInput'); i.value = randomNick(); $('nameErr').textContent = ''; this.classList.remove('roll'); void this.offsetWidth; this.classList.add('roll'); i.classList.remove('flash'); void i.offsetWidth; i.classList.add('flash'); pfPreview(); buzz(10); });
  $('nameSave').addEventListener('click', function () { var v = $('nameInput').value.trim(); if (v.length < 3) { $('nameErr').textContent = 'Use at least 3 characters, or ' + tapWord().toLowerCase() + ' the dice for a nickname.'; return; } saveName(v); });
  $('nameAnon').addEventListener('click', function () { saveName(''); });
  $('howLink').addEventListener('click', function () { openLearn(true); });
  $('greetClose').addEventListener('click', function () { $('greet').hidden = true; });
  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; $('menuInstall').hidden = false; if (TAP !== 'Tap') { var mt = $('menuInstall').querySelector('.mrow-t'); if (mt && mt.firstChild) mt.firstChild.textContent = 'Install the app'; } });
  window.addEventListener('appinstalled', function () { store.set('installAsk', { n: 9, at: todayKey() }); $('installCard').hidden = true; $('menuInstall').hidden = true; });
  function askInstall() {
    if (!installEvt) return;
    installEvt.prompt(); installEvt.userChoice.then(function (c) {
      if (c && c.outcome === 'accepted') { toast(TAP === 'Tap' ? 'Runnel is on your home screen.' : 'Runnel is installed on this computer.'); store.set('installAsk', { n: 9, at: todayKey() }); }
      installEvt = null; $('menuInstall').hidden = true; $('installCard').hidden = true;
    }, function () {});
  }
  $('menuInstall').addEventListener('click', askInstall);
  /* With reminders gone, the home screen icon is what brings players back. The results card asks once a player has
     come back on 3 different days, never inside the app itself, and at most twice (5+ days apart). */
  function renderInstall() {
    var card = $('installCard'), ask = store.get('installAsk', { n: 0, at: '' }), standalone = false;
    try { standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) {}
    var iosSafari = IOS && !standalone, can = !!installEvt || iosSafari;
    var due = ask.n === 0 || (ask.n === 1 && ask.at && dayStep(ask.at, 5) <= todayKey());
    card.hidden = standalone || !can || !due || lifeStats().total < 3;
    if (card.hidden) return;
    var ib = card.querySelector('.ic-t b'); if (ib) ib.textContent = 'Keep Runnel one ' + tapWord().toLowerCase() + ' away';
    $('installHow').textContent = installEvt ? 'It opens like an app and works offline.' : 'In Safari, tap Share, then \u201CAdd to Home Screen\u201D.';
    $('installGo').hidden = !installEvt; $('installGo').textContent = TAP === 'Tap' ? 'Add' : 'Install';
  }
  $('installGo').addEventListener('click', askInstall);
  $('installNo').addEventListener('click', function () {
    var ask = store.get('installAsk', { n: 0, at: '' }); store.set('installAsk', { n: (ask.n || 0) + 1, at: todayKey() });
    $('installCard').hidden = true;
  });
  $('pourGo').addEventListener('click', function () { if (anim || isDone() || (rush && rush.busy)) return; pour(P.spring !== undefined ? P.spring : P.pour); });
  $('pourCancel').addEventListener('click', function () { clearSel(); if (!view && day.pours.length) { var b = bestPour(); if (sameStones(day.stones, b.s)) view = runPour(b.p, b.s); } render(); });
  // Tapping outside the map cancels a chosen square or a held stone.
  document.addEventListener('click', function (e) {
    if ((sel < 0 && !armed) || !document.body.contains(e.target) || e.target.closest('#board, #tray, #trayBox, #pourDock, dialog, .chip, header, .status, #bonusLine, #howLink')) return;
    clearSel(); armed = false; render();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && (sel >= 0 || armed) && !document.querySelector('dialog[open]')) { clearSel(); armed = false; render(); }
  });
  // Press and hold a square to read it.
  var holdTimer = 0;
  $('board').addEventListener('pointerdown', function (e) {
    var c = e.target.closest('.cell'); if (!c) return;
    var i = +c.dataset.i;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(function () {
      if (drag && drag.moved) return;
      var d = R.flowDirs(P.heights, W, W, day.stones)[i], where = [];
      if (d & 1) where.push('up'); if (d & 2) where.push('down'); if (d & 4) where.push('left'); if (d & 8) where.push('right');
      toast('Height ' + P.heights[i] + (day.stones.indexOf(i) >= 0 ? ' \u00B7 stone' : d === 16 ? ' \u00B7 water stops here' : ' \u00B7 water goes ' + where.join(' and ')));
      suppressClick = true; setTimeout(function () { suppressClick = false; }, 400);
    }, 550);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { $('board').addEventListener(ev, function () { clearTimeout(holdTimer); }); });
  $('vsClose').addEventListener('click', function () { store.set('vsHide:' + diff + key, true); renderVs(); });
  if (window.matchMedia) try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) {}
  $('btnPerfect').addEventListener('click', function () { closeDlg($('dlgDone')); flipAnswer(true); });
  function pickMark(b) {   // the ring moves to what you tapped straight away, so two rings never show while the sheet slides away
    document.querySelectorAll('#dlgDiff .diffopt').forEach(function (x) { var me = x === b; x.classList.toggle('current', me); x.classList.remove('on'); if (x.hasAttribute('aria-pressed')) x.setAttribute('aria-pressed', String(me)); });
  }
  document.querySelectorAll('[data-diff]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.disabled) return;
      if (b.classList.contains('locked') || b.getAttribute('aria-disabled') === 'true') {   // say what opens it, instead of doing nothing
        var li = ORDER.indexOf(b.dataset.diff), pv = li > 0 ? ORDER[li - 1] : null;
        if (pv) { toast('Finish ' + DIFF[pv].name + ' first to open ' + DIFF[b.dataset.diff].name + '.'); bump(b); buzz(15); }
        return;
      }
      if (rush) { guardRush(function () { setDiff(b.dataset.diff, true); }); return; } pickMark(b); closeDlg($('dlgDiff')); setDiff(b.dataset.diff, true); });
  });
  document.querySelectorAll('[data-mode]').forEach(function (b) {   // Rush and Practice live only here, next to today's levels
    b.addEventListener('click', function () {
      pickMark(b);
      if (b.dataset.mode === 'rush') { askRush(); return; }   // Rush and Past days open a sheet of their own over Play, with a Back to it
      if (b.dataset.mode === 'past') { openPast(); return; }
      if (rush) { guardRush(function () { modeFx = 1; if (b.dataset.mode === 'weekly') loadWeekly(); else loadPractice(); }); return; }
      closeDlg($('dlgDiff'));
      if (b.dataset.mode === 'weekly') { if (!(diff === 'w' && !practice)) { modeFx = 1; loadWeekly(); } }
      else if (!(practice && !practice.rush && !practice.past)) { modeFx = 1; loadPractice(); }
    });
  });
  $('pastList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pk]'); if (!b) return;
    if (rush) { guardRush(function () { modeFx = 1; loadPast(b.dataset.pk, b.dataset.pd); }); return; }
    closeDlg($('dlgPast')); modeFx = 1; loadPast(b.dataset.pk, b.dataset.pd);
  });
  function openPicker() {   // the level button, the menu's "More ways to play" and the results all open this one picker
    var k = todayKey();
    ORDER.forEach(function (d) {
      var m = mapInfo(d, k), op = document.querySelector('.diffopt[data-diff="' + d + '"]'), open = mapOpen(d, k);
      op.disabled = false; op.setAttribute('aria-disabled', String(!open)); op.classList.toggle('locked', !open); op.classList.toggle('current', !practice && d === diff);   // Build 136: a locked level still answers a tap, with what opens it
      var proNote = d === 'p' && key && key < R.PRO_FROM ? ' \u00B7 ' + proSoon() : '';
      $('tstat-' + d).textContent = (!open ? 'Locked: finish ' + DIFF[ORDER[ORDER.indexOf(d) - 1]].name + ' first' :
        m.perfect ? 'Cleared in ' + m.tries + (m.tries === 1 ? ' try' : ' tries') : m.closed ? 'Out of tries: ' + m.best + ' of ' + m.par + ' fires' :
        m.tries ? 'In progress: ' + (triesFor(d, k) - m.tries) + ' of ' + triesFor(d, k) + ' tries left' : blurb(d)) + (open && !m.tries ? '' : proNote);   // the Pro date shows on every Pro row until then
      var bdg = op.querySelector('.lvbadge');   // Build 139: a cleared level gets the green-check badge on its icon, as in Results, the greeting and Past days
      if (m.perfect && !bdg) op.insertAdjacentHTML('afterbegin', '<em class="lvbadge won" aria-hidden="true"></em>');
      else if (!m.perfect && bdg) bdg.remove();
    });
    var rb = store.get('rushBest', 0);
    setTimeout(function () { document.querySelectorAll('#dlgDiff .diffopt').forEach(function (x) { x.setAttribute('aria-pressed', String(x.classList.contains('current'))); }); }, 0);
    $('tstat-rush').textContent = '90 seconds, one pour per map' + (rb ? ' \u00B7 best ' + rb : '');
    document.querySelectorAll('[data-mode]').forEach(function (b) { var m = b.dataset.mode; b.classList.toggle('current', m === 'weekly' ? !practice && diff === 'w' : m === 'past' ? !!(practice && practice.past) : !!practice && !practice.past && (m === 'rush') === !!practice.rush); });
    var wk = mapInfo('w', weekNow()), wop = document.querySelector('#dlgDiff .diffopt[data-mode="weekly"]'), wbg = wop && wop.querySelector('.lvbadge');
    if (wop && wk.perfect && !wbg) wop.insertAdjacentHTML('afterbegin', '<em class="lvbadge won" aria-hidden="true"></em>');   // Build 140: a cleared Weekly map gets the same green check as the levels
    else if (wbg && !wk.perfect) wbg.remove();
    $('tstat-weekly').textContent = wk.perfect ? 'Cleared this week in ' + wk.tries + (wk.tries === 1 ? ' try' : ' tries') + ' \u00B7 a new map on Monday' : wk.closed ? 'Out of tries this week \u00B7 a new map on Monday' : wk.tries ? (3 - wk.tries) + ' of 3 tries left \u00B7 until Sunday ' + weekEnds(weekNow()) : 'One map all week, 3 tries \u00B7 until Sunday ' + weekEnds(weekNow());
    pushDlg('dlgDiff');
  }
  $('btnDiff').addEventListener('click', openPicker);
  $('menuModes').addEventListener('click', openPicker);
  $('doneModes').addEventListener('click', openPicker);
  $('nextBox').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'nextMap') moveOn();
    if (b.id === 'nextPractice') { modeFx = 1; loadPractice(undefined, true); }
    if (b.id === 'nextPast') openPast('More past days');
    if (b.id === 'pastToday') { modeFx = 1; goToday(); }
    if (b.id === 'nextPastLvl' && practice && practice.past) { var nl = ORDER[ORDER.indexOf(practice.pd) + 1]; if (nl) { modeFx = 1; loadPast(practice.past, nl); } }
    if (b.id === 'chipResult') openDone();
    if (b.id === 'weeklyBoard') openBoard('w', 'week');
    if (b.id === 'nextShare') share();
    if (b.id === 'nextAnswer') { flipAnswer(); }
  });
  document.querySelectorAll('[data-learn]').forEach(function (b) {
    b.addEventListener('click', function () { store.set('learned', 1); closeDlg($('dlgLearn')); setDiff(b.dataset.learn, true); });
  });
  $('menuCollection').addEventListener('click', function () { openCollection(); });
  (function () {   // every sheet that can be opened from another one gets the same Back button
    var tpl = document.querySelector('.sback');
    document.querySelectorAll('dialog').forEach(function (d) {
      if (d.id === 'dlgMenu' || d.id === 'dlgDone' || d.querySelector('.sback')) return;
      var b = tpl.cloneNode(true); b.hidden = true; b.classList.add('abs'); d.insertBefore(b, d.firstChild);
    });
  })();
  document.querySelectorAll('.sback').forEach(function (b) { b.addEventListener('click', function () { sheetBack(b.closest('dialog')); }); });
  $('menuBadges').addEventListener('click', openBadges);
  $('badgeShelves').addEventListener('click', function (e) { var m = e.target.closest('.medal'); if (m) badgeDetail(m.dataset.badge); });
  document.querySelectorAll('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () { closeDlg(b.closest('dialog')); });
  });
  /* Swipe a sheet down to close it (from its top, or anywhere once its content is scrolled to the top) */
  document.querySelectorAll('dialog').forEach(function (d) {
    var y0 = null, dy = 0, t0 = 0;
    d.addEventListener('touchstart', function (e) {
      if (window.innerWidth > 600 || e.touches.length !== 1) return;
      var body = d.querySelector('.dlg-body'), onHead = !!e.target.closest('.dlg-head');
      if (!onHead && body && body.scrollTop > 0) return;
      if (e.target.closest('input, textarea, .avpick, .board, .mini, .replay, .tstone, .lt-tray')) return;   // a finger on a stone drags the stone, never the sheet
      y0 = e.touches[0].clientY; dy = 0; t0 = Date.now();
    }, { passive: true });
    d.addEventListener('touchmove', function (e) {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0) { if (d.classList.contains('dragging')) { d.style.transform = ''; } return; }
      var body = d.querySelector('.dlg-body'); if (body && body.scrollTop > 0) { y0 = null; return; }
      d.classList.add('dragging'); d.style.transform = 'translateY(' + (dy < 0 ? 0 : dy) + 'px)';
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    d.addEventListener('touchcancel', function () { if (y0 === null) return; y0 = null; if (d.classList.contains('dragging')) { d.classList.remove('dragging'); d.classList.add('snapback'); d.style.transform = ''; setTimeout(function () { d.classList.remove('snapback'); }, 420); } });
    d.addEventListener('touchend', function () {
      if (y0 === null) return; y0 = null;
      if (!d.classList.contains('dragging')) return;
      d.classList.remove('dragging');
      var fast = dy > 40 && Date.now() - t0 < 250;
      if (dy > 110 || fast) closeDlg(d, Math.max(0, dy));
      else { d.classList.add('snapback'); d.style.transform = ''; setTimeout(function () { d.classList.remove('snapback'); }, 420); }
    });
  });
  document.querySelectorAll('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) closeDlg(d); });
    d.addEventListener('cancel', function (e) { if (e.defaultPrevented) return; e.preventDefault(); if (d.dataset.back) sheetBack(d); else closeDlg(d); });   // Esc does what the sheet's Back does
  });
  var refreshSplash = function () {};   // set once the start screen exists
  /* Mid-map, watching the water or reading results: a new day (or week) waits until they finish. Daily and Weekly share it. */
  function newDayBusy() { return !!(anim || Date.now() < celebrateUntil || (day.stones.length && !isDone() && !splashOn) || document.querySelector('#dlgDone[open]')); }
  function checkNewDay() {
    if (!day || !key) return;   // still starting up
    if (Date.now() - (checkNewDay.going || 0) < 20000) return;   // already moving to the new maps (coming back fires both visibilitychange and focus)
    var weekly = diff === 'w';
    // A daily map left open past midnight, or a Weekly map left open past Sunday (that week's board has closed)
    if (practice || devOffset || (weekly ? weekNow() === key : todayKey() === key)) return;
    if (newDayBusy()) {   // let them finish first
      if (!checkNewDay.told) { checkNewDay.told = true; toast(weekly ? 'A new Weekly map is ready. It opens when you finish this map.' : 'New maps are ready. They open when you finish this map.'); }
      clearTimeout(checkNewDay.t); checkNewDay.t = setTimeout(checkNewDay, 20000); return;
    }
    checkNewDay.told = false; clearTimeout(checkNewDay.t);
    clearPops();
    ['dlgDone', 'dlgMenu'].forEach(function (id) { closeDlg($(id)); });
    checkNewDay.going = Date.now();
    var over = function () { checkNewDay.going = 0; };
    if (weekly) { loadWeekly(over); toast('A new week, so here\u2019s the new Weekly map.'); return; }
    var ask = ++mapAsk;   // a Weekly or Practice map opened while today's maps load wins
    ensureMaps(todayKey(), function () { over(); if (ask !== mapAsk) return; loadDaily(); if (splashOn) refreshSplash(); });   // a start screen left open overnight shows the new day
    toast('It\u2019s a new day, so here are today\u2019s maps.');
  }
  var midnightTimer = 0;
  function armMidnight() {
    clearTimeout(midnightTimer);
    var ms = R.nextLocalMidnight() - Date.now() + 1500;
    midnightTimer = setTimeout(function () { checkNewDay(); armMidnight(); }, Math.min(ms, 36e5));
  }
  // Leaving the app (other tab, home screen, lock screen) silences everything at once; coming back restores music if it was on.
  function hushAudio() { stopMusic(); if (actx && actx.state === 'running') try { actx.suspend(); } catch (e) {} }
  function wakeAudio() { if (actx && actx.state !== 'running' && actx.state !== 'closed') try { actx.resume(); } catch (e) {} if (settings.music && !musicTimer) startMusic(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) hushAudio(); else { wakeAudio(); checkNewDay(); armMidnight(); } });
  window.addEventListener('pagehide', hushAudio);
  window.addEventListener('blur', function () { if (document.hidden) hushAudio(); });
  document.addEventListener('freeze', hushAudio);
  window.addEventListener('focus', checkNewDay);
  armMidnight();

  /* Arrow keys move between squares (one tab stop for the whole map). */
  $('board').addEventListener('keydown', function (e) {
    var c = e.target.closest('.cell');
    if (!c) return;
    var i = +c.dataset.i, r = i / W | 0, col = i % W, j = i;
    if (e.key === 'ArrowUp' && r > 0) j = i - W;
    else if (e.key === 'ArrowDown' && r < W - 1) j = i + W;
    else if (e.key === 'ArrowLeft' && col > 0) j = i - 1;
    else if (e.key === 'ArrowRight' && col < W - 1) j = i + 1;
    else return;
    e.preventDefault();
    c.tabIndex = -1; cells[j].tabIndex = 0; cells[j].focus();
  });

  /* Professional dialogs: a fixed header (title + close) with the content scrolling underneath. */
  document.querySelectorAll('dialog').forEach(function (d) {
    var close = d.querySelector(':scope > .close'), title = d.querySelector(':scope > h2'), back = d.querySelector(':scope > .lback') || d.querySelector(':scope > .mback');
    var head = document.createElement('div'), body = document.createElement('div');
    head.className = 'dlg-head'; body.className = 'dlg-body';
    if (back) head.appendChild(back);
    if (title) { title.id = title.id || d.id + 'Title'; d.setAttribute('aria-labelledby', title.id); head.appendChild(title); }
    if (close) head.appendChild(close);
    while (d.firstChild) body.appendChild(d.firstChild);
    d.appendChild(head); d.appendChild(body);
  });
  document.addEventListener('pointerdown', function () { if (actx && actx.state === 'suspended') try { actx.resume(); } catch (e) {} });
  $('dlgCollection').addEventListener('click', function (e) {
    var b = e.target.closest('[data-skin]'); if (!b || b.disabled) return;
    var parts = b.dataset.skin.split(':');
    store.set(parts[0] === 'stone' ? 'stoneSkin' : 'waterSkin', parts[1]);
    applyCosmetics(); thock(); buzz(10); openCollection(); render();
  });
  applyCosmetics();
  applyTheme();
  var cameFromFriend = false; readChallenge = function () { return false; };
  if (cameFromFriend) settings.nums = numsPref();
  applySettings();
  $('devBar').addEventListener('click', function (e) {
    var b = e.target.closest('[data-dev]');
    if (b) devAction(b.dataset.dev);
  });
  window.addEventListener('hashchange', unlockDev);
  function startApp() {
  loadDaily();
  setTimeout(flushScores, 1500);
  renderDev();
  /* Start screen for returning players: today at a glance and one big button */
  function showSplash() {
    var k = todayKey(), ts = trailState(k), L = lifeStats(), d = new Date(), hr = d.getHours();
    var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    $('spDate').textContent = '#' + R.puzzleNumber(k) + ' \u00B7 ' + days[new Date(Date.parse(k + 'T12:00:00')).getDay()];   // the puzzle's own day
    var yest = dayStep(k, -1), streak = L.streak;
    $('spHello').textContent = (hr < 5 ? 'Up late?' : hr < 12 ? 'Good morning!' : hr < 18 ? 'Good afternoon!' : 'Good evening!') +
      (L.total && !L.set[k] && !L.set[yest] && !(L.used && L.used[yest]) ? ' Welcome back!' : '');   // the streak line lives under the levels, once
    $('spTrail').innerHTML = ORDER.map(function (dd) {
      var m = mapInfo(dd, k), c = m.perfect ? 'perf' : m.won && m.closed ? 'won' : m.closed ? 'lost' : !mapOpen(dd, k) ? 'lock' : 'open';
      return '<span class="' + c + ' lv-' + dd + '"><i><u class="lvic" aria-hidden="true"></u>' + (m.perfect ? '<em>' + ICO.star + '</em>' : m.won && m.closed ? '<em>' + ICO.ok + '</em>' : m.closed ? '<em>' + ICO.no + '</em>' : !mapOpen(dd, k) ? '<em>' + ICO.lock + '</em>' : '') + '</i>' + DIFF[dd].name + '</span>';   // each level keeps its own mark (sprout, sapling, pine); how it went sits in a small badge
    }).join('');
    var cur = mapInfo(ts.at, k), left = triesFor(ts.at, k) - cur.tries;
    if (ts.state === 'playing') {
      $('spStatus').textContent = cur.tries ? DIFF[ts.at].name + ': ' + left + (left === 1 ? ' try' : ' tries') + ' left.' : ts.at === 'b' ? 'Three levels today: Beginner, Intermediate, then Pro.' : DIFF[ts.at].name + ' is next.';
      $('spPlay').textContent = cur.tries ? 'Continue ' + DIFF[ts.at].name : ts.at !== 'b' ? 'Play ' + DIFF[ts.at].name : 'Play';
    } else {
      $('spStatus').textContent = (ts.state === 'cleared' ? 'You cleared today\u2019s maps!' : 'Today\u2019s maps are done.') + ' New ones come at midnight.';
      $('spPlay').textContent = 'See today\u2019s results';
    }
    var rb = store.get('rushBest', 0);   // a finished day still has something to play
    $('spRush').hidden = ts.state === 'playing';
    $('spRush').textContent = rb ? 'Play Rush \u00B7 beat ' + rb : 'Try Rush: 90 seconds';
    // keep-the-streak line, like the apps people come back to
    var Ls = lifeStats(), yk = dayStep(k, -1), playedToday = !!Ls.set[k];
    var run = playedToday ? Ls.streak : (Ls.set[yk] || Ls.used[yk] ? Ls.streak : 0);   // Build 146: a day a shield saved keeps the streak line too
    if (run >= 1) $('spStatus').textContent += playedToday ? (run === 1 ? ' Day 1 of your streak.' : ' ' + run + ' days in a row.') : ' Play today to make it ' + (run + 1) + ' days in a row.';
    splashOn = true; pauseMapClock(); $('splash').hidden = false; document.body.classList.add('splashing');
    var mn = document.querySelector('main.app'); if (mn) mn.inert = true;      // keyboard focus stays on the start screen
    setTimeout(function () { if (usingKeys) try { $('spPlay').focus({ preventScroll: true }); } catch (e) {} }, 50);   // a focus ring only for keyboard players
  }
  refreshSplash = showSplash;
  usingKeys = false;   // (declared at the top) focus only moves for keyboard players, so touch never shows a stray focus box
  document.addEventListener('keydown', function (e) { if (e.key === 'Tab' || e.key.indexOf('Arrow') === 0) usingKeys = true; }, true);
  document.addEventListener('pointerdown', function () { usingKeys = false; }, true);
  function hideSplash(then) {
    var sp = $('splash'); sp.classList.add('out'); document.body.classList.remove('splashing'); cascade(); arrive();   // the squares arrive while the start screen fades, once
    var mn = document.querySelector('main.app'); if (mn) mn.inert = false;
    setTimeout(function () { sp.hidden = true; sp.classList.remove('out'); splashOn = false; startMapClock(); if (then) then(); if (!document.querySelector('dialog[open]') && usingKeys) { var f = document.querySelector('#board .cell[tabindex="0"]') || $('pourGo'); try { f.focus({ preventScroll: true }); } catch (e) {} } }, 340);   // keyboard and screen reader users land on the map
  }
  /* The game rises in under the fading start screen: header, board, then the controls */
  function arrive() {
    if (settings.calm || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var a = document.querySelector('main.app'); if (!a) return;
    a.classList.remove('arrive'); void a.offsetWidth; a.classList.add('arrive');
    setTimeout(function () { a.classList.remove('arrive'); }, 1100);
  }
  /* The map's squares arrive in a quick wave */
  function cascade() {
    if (settings.calm || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    cells.forEach(function (c, i) { c.style.setProperty('--cd', ((i % W) + (i / W | 0)) * 28 + 'ms'); c.classList.remove('cascade'); void c.offsetWidth; c.classList.add('cascade'); });
    setTimeout(function () { cells.forEach(function (c) { c.classList.remove('cascade'); }); }, 900);
  }
  $('spPlay').addEventListener('click', function () {
    buzz(15);
    hideSplash(function () { if (trailState(todayKey()).state !== 'playing') openDone(); });
  });
  $('spHow').addEventListener('click', function () { hideSplash(function () { openHelp(); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && splashOn && !$('splash').classList.contains('out') && !document.querySelector('dialog[open]')) { e.preventDefault(); hideSplash(); } });   // Esc steps past the start screen to the board
  $('spRush').addEventListener('click', function () { hideSplash(askRush); });
  (function greet() {
    var today = todayKey();
    if (practice || store.get('greetDay', '') === today) return;
    if (store.get('seenHelp', false)) { store.set('greetDay', today); return; }   // the start screen greets returning players
    var L = lifeStats(), msg = '';
    if (!L.last || L.set[today]) {
      if (L.set[today] && L.streak >= 2 && [3, 7, 14, 30, 50, 100].indexOf(L.streak) >= 0) msg = L.streak + ' days in a row! You\u2019re on a roll.';
    } else {
      var gap = Math.round((Date.parse(today) - Date.parse(L.last)) / 864e5), hr = new Date().getHours();
      var hello = hr < 12 ? 'Good morning!' : hr < 18 ? 'Good afternoon!' : 'Good evening!';
      if (gap === 1) msg = hello + ' Today\u2019s maps are ready. Play to make it ' + (L.streak + 1) + ' days in a row.';
      else if (gap === 2) msg = 'We missed you yesterday! New maps are waiting, and your streak starts again today.';
      else if (gap <= 7) msg = 'Welcome back! It\u2019s been ' + gap + ' days. Today\u2019s maps are ready for you.';
      else msg = 'Long time no see! There are new maps every day. Here are today\u2019s.';
    }
    if (!msg) return;
    store.set('greetDay', today);
    $('greetText').textContent = msg; $('greet').hidden = false;
    setTimeout(function () { $('greet').hidden = true; }, 12000);
  })();
  if (navigator.serviceWorker) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController) toast('Runnel updated. Reopen it to see what\u2019s new.');
      hadController = true;
    });
  }
  unlockDev(); helpIcon();
  if (cameFromFriend && store.get('seenHelp', false)) toast('A friend challenged you. Beat their score!');
  if (!store.get('seenHelp', false)) (function wait() { if ($('boot')) setTimeout(wait, 120); else setTimeout(openLearn, 120); })();   // the welcome waits until the launch screen has played and gone   // marked as seen once the player plays or skips it, not just when it appears
  else if (!cameFromFriend) showSplash();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  }
  /* Saved maps pile up (three a day, plus the weekly one). Once at start: drop the ones older than 60 days that were never
     played (a played day keeps its map, so the River Atlas never has to build one on the spot), and take out the answer that
     builds before 123 saved with each map (answerOf works it out when needed). */
  (function tidySavedMaps() {
    try {
      var cut = dayStep(todayKey(), -60), keys = Object.keys(localStorage);
      keys.forEach(function (lk) { try {   // one damaged entry never stops the rest
        var m = /^runnel:v1:pz:(?:v\d:)?([bipw]?)(\d{4}-\d\d-\d\d)$/.exec(lk); if (!m) return;
        var played = (m[1] ? [m[1]] : ['b', 'i', 'p']).some(function (d) { return localStorage.getItem('runnel:v1:' + dk(m[2], d)) !== null; });
        if (m[2] < cut && !played) { localStorage.removeItem(lk); return; }
        var v = localStorage.getItem(lk);
        if (v && v.indexOf('"stones"') >= 0) { var o = JSON.parse(v); if (o && typeof o === 'object') { delete o.stones; localStorage.setItem(lk, JSON.stringify(o)); } }
      } catch (e) {} });
    } catch (e) {}
  })();
  $('boardLoading') && ($('boardLoading').hidden = false);
  ensureMaps(todayKey(), function () { if ($('boardLoading')) $('boardLoading').hidden = true; startApp(); });
})();

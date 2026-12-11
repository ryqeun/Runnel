(function () {
  'use strict';
  var R = window.Runnel;
  var $ = function (id) { return document.getElementById(id); };
  var SHARE_URL = 'runnel.pages.dev';
  var DAILY_POURS = 3, STEP_MS = 90;

  /* ---------- storage (this device only; failures are harmless) ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('runnel:v1:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('runnel:v1:' + k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- state ---------- */
  var key, P, W, day, mode, view = null, anim = null, perfect = false, cells = [];
  var practice = null;          // { n: practice number, size: 5 or 7 } while practising
  var sel = -1, preview = null; // two-tap pour: selected square and its preview river
  var relaxed = store.get('relaxed', true);

  /* Tester tools. Only the SHA-256 of the private code is in this public file. Unlocking just
     shows the panel; everything it changes lives on the tester's own device. */
  var DEV_HASH = '8561be1c83988e3c75b656698e9f608ac3a3d19d3c956fe562f00ce97b26a30b';
  var dev = store.get('dev', false), devOffset = 0;
  function todayKey() { return R.dateKeyUTC(new Date(Date.now() + devOffset * 864e5)); }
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
      try { localStorage.removeItem('runnel:v1:day:' + key); } catch (e) {}
      var hist = store.get('hist', {}); delete hist[key]; store.set('hist', hist);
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

  function maxPours() { return practice ? Infinity : DAILY_POURS; }
  function isDone() { return day.pours.length >= maxPours(); }
  function bestPour() {
    var b = null;
    day.pours.forEach(function (x) { if (!b || x.c > b.c) b = x; });
    return b;
  }
  function sameStones(a, b) { return a.length === b.length && a.every(function (x) { return b.indexOf(x) >= 0; }); }
  function runPour(p, s) {
    var r = R.simulate(P.heights, W, W, p, s);
    r.pour = p; r.stones = s.slice();
    return r;
  }
  function clearSel() { sel = -1; preview = null; }
  /* Practice: the whole river. Relaxed daily play: only the first few squares, so a preview
     guides beginners without letting anyone test every pour for free. Classic: none. */
  var PEEK_SQUARES = 4;
  function makePreview(i) {
    if (!practice && !relaxed) return null;
    var r = runPour(i, day.stones);
    if (practice) return r;
    var peek = new Uint8Array(W * W), n = 0;
    for (var k = 0; k < r.steps.length && n < PEEK_SQUARES; k++) {
      r.steps[k].forEach(function (x) { if (n < PEEK_SQUARES) { peek[x] = 1; n++; } });
    }
    r.peek = peek;
    return r;
  }

  function loadDaily() {
    practice = null;
    key = todayKey();
    P = R.makePuzzle(key);
    W = P.w;
    day = store.get('day:' + key, { pours: [], stones: [] });
    startBoard();
    if (isDone()) setTimeout(openDone, 300);
  }
  function loadPractice() {
    var n = store.get('practiceN', 0) + 1;
    store.set('practiceN', n);
    var size = n <= 2 ? 5 : 7;            // the first two practice maps are small and gentle
    practice = { n: n, size: size };
    P = R.makePractice(n, size);
    W = P.w;
    day = { pours: [], stones: [] };
    startBoard();
    toast(size === 5 ? 'Practice map: small and gentle. Nothing is scored.' : 'Practice map: full size. Nothing is scored.');
  }
  function startBoard() {
    stopAnim();
    mode = day.pours.length || day.stones.length === 2 ? 'pour' : 'stone';
    view = null; perfect = false; clearSel();
    if (day.pours.length) {
      var b = bestPour();
      if (isDone() || sameStones(day.stones, b.s)) view = runPour(b.p, b.s);
    }
    buildBoard();
    render();
  }

  function save() {
    if (practice) return;
    store.set('day:' + key, day);
    if (day.pours.length) {
      var hist = store.get('hist', {});
      hist[key] = { b: bestPour().c, p: P.par, r: !!day.relaxed };
      store.set('hist', hist);
    }
  }

  /* ---------- board ---------- */
  function makeCell(h, i, w) {
    var b = document.createElement('button');
    b.className = 'cell' + (h <= 3 ? ' darkh' : '');
    b.style.setProperty('--c', 'var(--h' + h + ')');
    b.style.setProperty('--hv', h);
    b.dataset.i = i;
    b.innerHTML = '<span class="n">' + h + '</span><span class="b bu"></span><span class="b bd"></span><span class="b bl"></span><span class="b br"></span><span class="w"></span><span class="s"></span>';
    b.dataset.label = 'Row ' + ((i / w | 0) + 1) + ', column ' + (i % w + 1) + ', height ' + h;
    b.setAttribute('aria-label', b.dataset.label);
    return b;
  }
  function buildBoard() {
    var board = $('board');
    board.innerHTML = '';
    board.style.gridTemplateColumns = 'repeat(' + W + ', 1fr)';
    cells = [];
    for (var i = 0; i < W * W; i++) {
      var c = makeCell(P.heights[i], i, W);
      c.tabIndex = i === 0 ? 0 : -1;      // one tab stop; arrow keys move inside the map
      board.appendChild(c); cells.push(c);
    }
  }
  function paint(list, w, river, stones, shown, ghostStones) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i], wet = !!(river && river.wet[i] && (!shown || shown[i]));
      c.classList.toggle('wet', wet);
      c.classList.toggle('src', !!(river && wet && river.pour === i));
      c.classList.toggle('stone', stones.indexOf(i) >= 0);
      c.classList.toggle('ghost', !!ghostStones && stones.indexOf(i) >= 0);
      c.classList.toggle('sel', i === sel);
      var m = wet ? river.inc[i] : 0;
      c.classList.toggle('iu', !!(m & 1)); c.classList.toggle('id', !!(m & 2));
      c.classList.toggle('il', !!(m & 4)); c.classList.toggle('ir', !!(m & 8));
      if (c.dataset.label) {
        var st = c.classList.contains('stone') ? ', stone' : '';
        var label = c.dataset.label + st + (wet ? ', water' : '') + (i === sel ? ', selected' : '');
        if (c.getAttribute('aria-label') !== label) c.setAttribute('aria-label', label);
      }
    }
  }

  function render() {
    $('num').textContent = (practice ? 'Practice' : '#' + P.number) + (dev ? ' \u00B7 test' : '');
    var best = day.pours.length ? bestPour().c : 0;
    $('par').innerHTML = day.pours.length ? 'Best <b>' + best + '</b>/' + P.par + ' &middot; ' + R.rank(best, P.par) : 'Perfect river: <b>' + P.par + '</b>';
    if (practice) $('poursBox').innerHTML = '<span class="small">Unlimited pours</span>';
    else {
      var dots = '';
      for (var k = 0; k < DAILY_POURS; k++) dots += '<i class="' + (k < day.pours.length ? 'used' : '') + '"></i>';
      $('poursBox').innerHTML = '<span class="dots" role="img" aria-label="' + (DAILY_POURS - day.pours.length) + ' pours left">' + dots + '</span>';
    }
    var sk = practice ? 0 : stats().streak, pill = $('streak');
    pill.hidden = !sk; pill.textContent = 'Streak ' + sk; pill.classList.toggle('hot', sk >= 3);
    renderFoot();
    $('modeStone').setAttribute('aria-pressed', mode === 'stone');
    $('modePour').setAttribute('aria-pressed', mode === 'pour');
    $('modePour').classList.toggle('nudge', mode === 'stone' && day.stones.length === 2 && !day.pours.length);
    $('stoneLbl').textContent = 'Stones ' + day.stones.length + '/2';

    var board = $('board');
    board.classList.toggle('perfect', perfect);
    board.classList.toggle('previewing', !!preview && !perfect);
    if (perfect) paint(cells, W, runPour(P.pour, P.stones), P.stones, null, true);
    else if (preview) paint(cells, W, preview, day.stones, preview.peek, false);
    else if (!anim) paint(cells, W, view, view ? view.stones : day.stones, null, false);

    var chips = '', b = bestPour();
    var shownPours = practice ? day.pours.slice(-4) : day.pours, offset = day.pours.length - shownPours.length;
    shownPours.forEach(function (x, n) {
      chips += '<button class="chip' + (x === b ? ' best' : '') + '" data-pour="' + (n + offset) + '">Pour ' + (n + offset + 1) + ' &middot; ' + x.c + '</button>';
    });
    if (isDone() || (practice && day.pours.length)) chips += '<button class="chip ghostbtn" id="chipPerfect" aria-pressed="' + perfect + '">Perfect river</button>';
    if (isDone()) chips += '<button class="chip" id="chipResult">Result</button>';
    if (practice) chips += '<button class="chip" id="chipNewPractice">New practice map</button><button class="chip" id="chipDaily">Back to today\'s map</button>';
    $('chips').innerHTML = chips;
    hint();
  }

  function hint(msg) {
    var t = msg;
    if (!t) {
      if (perfect) t = 'The perfect river: ' + P.par + ' squares. Gold rings mark its stones.';
      else if (isDone()) t = 'Done for today. A new map arrives at midnight UTC.';
      else if (preview && preview.peek) t = 'The water will start this way. Tap the square again to pour, or try another.';
      else if (preview) t = 'This river would be ' + preview.count + ' squares. Tap it again to pour, or try another square.';
      else if (sel >= 0) t = 'Tap the same square again to pour.';
      else if (mode === 'stone') t = day.stones.length < 2 ? 'Tap squares to place stones (optional). Tap a stone to pick it up.' : 'Stones are set. Now tap Pour.';
      else t = 'Tap a square to pour. High squares (light colours) usually make longer rivers.';
    }
    $('hint').textContent = t;
  }

  /* Friendly, spoiler-free coaching after each pour. */
  function tipFor(r) {
    if (r.count >= P.par) return 'Perfect river!';
    var plain = R.simulate(P.heights, W, W, r.pour, []);
    var same = plain.count === r.count && plain.wet.every(function (v, k) { return v === r.wet[k]; });
    if (r.stones.length && same) return 'Tip: your stones weren’t in the water’s way. Put one on a square the river crosses.';
    if (r.stones.length && plain.count === r.count) return 'Tip: your stones moved the river but didn’t make it longer. Try blocking a different turn.';
    if (!r.stones.length) return 'Tip: try a stone on the river’s path. It bends the water somewhere new.';
    if (P.heights[r.pour] <= 5) return 'Tip: start higher. Water only runs downhill, so light, sandy squares give it room.';
    var next = R.nextRank(r.count, P.par);
    if (next && next.cells <= 3) return 'So close! ' + next.cells + ' more for ' + next.name + '. Try moving one stone by a square.';
    return 'Tip: watch where the river stops, then block the turn just before it.';
  }

  /* ---------- animation ---------- */
  function animate(river, done) {
    stopAnim();
    var shown = new Uint8Array(W * W), step = 0;
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    anim = { done: done, timer: 0, river: river };
    var count = 0, hintEl = $('hint');
    cells.forEach(function (c) { c.classList.remove('end'); });
    function tick() {
      if (step >= river.steps.length) { finishAnim(); return; }
      var cur = river.steps[step++];
      cur.forEach(function (i) { shown[i] = 1; cells[i].classList.add('pop'); count++; });
      paint(cells, W, river, river.stones, shown, false);
      hintEl.classList.add('count'); hintEl.textContent = count + (count === 1 ? ' square' : ' squares');
      if (!reduce) { buzz(4); drip(step, river.steps.length); }
      anim.timer = setTimeout(tick, reduce ? 0 : STEP_MS);
    }
    tick();
  }
  function stopAnim() { if (anim) { clearTimeout(anim.timer); anim = null; } cells.forEach(function (c) { c.classList.remove('pop'); }); }
  function finishAnim() {
    if (!anim) return;
    var cb = anim.done, river = anim.river;
    stopAnim(); $('hint').classList.remove('count'); render();
    var last = river.steps[river.steps.length - 1] || [];
    last.forEach(function (i) { cells[i].classList.add('end'); });
    if (cb && river.count >= P.par && !practice) {
      var b = $('board'); b.classList.remove('celebrate'); void b.offsetWidth; b.classList.add('celebrate');
      chime();
    }
    if (cb) cb();
  }

  /* ---------- input ---------- */
  function onCell(i) {
    if (anim) { finishAnim(); return; }
    if (perfect) { perfect = false; render(); return; }
    if (isDone()) { toast('Come back tomorrow, or play practice maps from the menu.'); return; }
    if (mode === 'stone') {
      var at = day.stones.indexOf(i);
      if (at >= 0) day.stones.splice(at, 1);
      else if (day.stones.length < 2) { day.stones.push(i); buzz(12); }
      else { toast('You have 2 stones. Tap one to pick it up first.'); return; }
      view = null; clearSel(); save(); render();
      return;
    }
    if (day.stones.indexOf(i) >= 0) { toast('That square has a stone. Pick another one.'); return; }
    if (sel === i) { pour(i); return; }
    sel = i;
    preview = makePreview(i);
    view = null; buzz(6); render();
  }
  function pour(i) {
    clearSel();
    var r = runPour(i, day.stones);
    var prevBest = day.pours.length ? bestPour().c : -1;
    if (relaxed && !practice) day.relaxed = true;
    day.pours.push({ p: i, s: day.stones.slice(), c: r.count });
    save();
    view = r;
    render();
    animate(r, function () {
      var newBest = prevBest >= 0 && r.count > prevBest;
      toast(r.count + ' squares · ' + R.rank(r.count, P.par) + (newBest ? ' · new best!' : ''));
      if (isDone()) setTimeout(openDone, 1000);
      else hint(tipFor(r));
    });
  }
  function replay(n) {
    var x = day.pours[n];
    perfect = false; clearSel();
    day.stones = x.s.slice();
    if (!isDone()) mode = 'pour';
    view = runPour(x.p, x.s);
    save(); render();
    animate(view);
  }
  function setMode(m) {
    if (anim) finishAnim();
    if (isDone()) { toast('Come back tomorrow, or play practice maps from the menu.'); return; }
    mode = m; perfect = false; clearSel();
    if (m === 'stone') view = null;
    render();
  }
  function setStyle(s) {
    relaxed = s === 'relaxed';
    store.set('relaxed', relaxed);
    document.querySelectorAll('[data-style]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.style === s); });
    if (sel >= 0) preview = makePreview(sel);
    render();
  }

  var settings = { sound: store.get('sound', false), haptics: store.get('haptics', true), nums: store.get('nums', true) };
  function buzz(ms) { if (settings.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }

  /* Soft water drips made in the browser (no sound files). Off by default. */
  var actx = null;
  function tone(freq, start, dur, vol) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + start;
      o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function drip(k, n) { if (settings.sound) tone(900 - 400 * (k / Math.max(n, 1)), 0, 0.12, 0.05); }
  function chime() { if (settings.sound) [660, 880, 1320].forEach(function (f, k) { tone(f, k * 0.11, 0.35, 0.06); }); buzz(30); }

  function applySettings() {
    document.body.classList.toggle('nums', settings.nums);
    $('btnNums').setAttribute('aria-pressed', settings.nums);
    document.querySelectorAll('[data-set]').forEach(function (b) {
      var on = !!settings[b.dataset.set];
      b.setAttribute('aria-pressed', on); b.textContent = on ? 'On' : 'Off';
    });
  }
  function setSetting(k, v) { settings[k] = v; store.set(k, v); applySettings(); }

  function stats() {
    var hist = store.get('hist', {}), keys = Object.keys(hist).sort();
    var out = { played: keys.length, perfectDays: 0, best: 0, bestRankIdx: R.RANKS.length - 1, streak: 0, maxStreak: 0 };
    keys.forEach(function (k) {
      var h = hist[k];
      if (h.b >= h.p) out.perfectDays++;
      if (h.b > out.best) out.best = h.b;
      var name = R.rank(h.b, h.p);
      for (var i = 0; i < R.RANKS.length; i++) if (R.RANKS[i].name === name && i < out.bestRankIdx) out.bestRankIdx = i;
    });
    var good = function (k) { return hist[k] && hist[k].b >= 0.65 * hist[k].p; };
    var dayKey = function (t) { return new Date(t).toISOString().slice(0, 10); };
    var t = Date.parse(todayKey());
    if (!hist[dayKey(t)]) t -= 864e5;
    while (good(dayKey(t))) { out.streak++; t -= 864e5; }
    var run = 0, prev = null;
    keys.forEach(function (k) {
      if (good(k)) { run = prev && Date.parse(k) - Date.parse(prev) === 864e5 ? run + 1 : 1; prev = k; }
      else { run = 0; prev = null; }
      if (run > out.maxStreak) out.maxStreak = run;
    });
    return out;
  }

  var footTimer = 0;
  function renderFoot() {
    clearInterval(footTimer);
    var f = $('foot');
    if (practice) { f.textContent = 'Practice map \u00B7 not scored'; return; }
    if (!isDone()) { f.textContent = 'A new map every day at midnight UTC'; return; }
    var tick = function () {
      var s = Math.max(0, (Date.parse(R.dateKeyUTC()) + 864e5 - Date.now()) / 1000 | 0);
      var pad = function (v) { return (v < 10 ? '0' : '') + v; };
      f.textContent = 'Next map in ' + pad(s / 3600 | 0) + ':' + pad(s % 3600 / 60 | 0) + ':' + pad(s % 60);
    };
    tick(); footTimer = setInterval(tick, 1000);
  }

  /* Drag a stone to move it (tap still works). */
  var drag = null, suppressClick = false;
  function cellAt(x, y) {
    var el = document.elementFromPoint(x, y);
    var c = el && el.closest && el.closest('#board .cell');
    return c ? +c.dataset.i : -1;
  }
  $('board').addEventListener('pointerdown', function (e) {
    var i = cellAt(e.clientX, e.clientY);
    if (i < 0 || anim || perfect || isDone() || day.stones.indexOf(i) < 0) return;
    drag = { from: i, over: i, x: e.clientX, y: e.clientY, moved: false };
  });
  $('board').addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 10) return;
    if (!drag.moved) { drag.moved = true; cells[drag.from].classList.add('lifted'); try { $('board').setPointerCapture(e.pointerId); } catch (x) {} }
    var i = cellAt(e.clientX, e.clientY);
    if (i !== drag.over) {
      if (drag.over >= 0) cells[drag.over].classList.remove('drop');
      drag.over = i;
      if (i >= 0 && day.stones.indexOf(i) < 0) cells[i].classList.add('drop');
    }
  });
  function endDrag(commit) {
    if (!drag) return;
    var d = drag; drag = null;
    cells[d.from].classList.remove('lifted');
    if (d.over >= 0) cells[d.over].classList.remove('drop');
    if (!d.moved) return;
    suppressClick = true; setTimeout(function () { suppressClick = false; }, 50);
    if (commit && d.over >= 0 && day.stones.indexOf(d.over) < 0) {
      day.stones[day.stones.indexOf(d.from)] = d.over;
      mode = 'stone'; view = null; clearSel(); buzz(12); save(); render();
    }
  }
  $('board').addEventListener('pointerup', function () { endDrag(true); });
  $('board').addEventListener('pointercancel', function () { endDrag(false); });

  function openYesterday() {
    var yk = new Date(Date.parse(todayKey()) - 864e5).toISOString().slice(0, 10);
    if (R.puzzleNumber(yk) < 1) { toast('Runnel started today. Yesterday\u2019s river appears tomorrow.'); return; }
    var Y = R.makePuzzle(yk), mine = store.get('hist', {})[yk];
    $('ydayInfo').textContent = '#' + Y.number + ' \u00B7 longest river ' + Y.par + ' squares' + (mine ? ' \u00B7 your best ' + mine.b + ' (' + R.rank(mine.b, mine.p) + ')' : '');
    var el = $('ydayBoard'), list = [];
    el.innerHTML = ''; el.style.gridTemplateColumns = 'repeat(' + Y.w + ', 1fr)';
    el.classList.add('perfect');
    Array.prototype.forEach.call(Y.heights, function (v, i) { var c = makeCell(v, i, Y.w); c.tabIndex = -1; el.appendChild(c); list.push(c); });
    var r = R.simulate(Y.heights, Y.w, Y.w, Y.pour, Y.stones); r.pour = Y.pour;
    paint(list, Y.w, r, Y.stones, null, true);
    closeDlg($('dlgMenu')); openDlg('dlgYday');
  }
  var toastTimer = 0;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }

  /* ---------- dialogs ---------- */
  function openDlg(id) { var d = $(id); if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } } }
  function closeDlg(d) { try { d.close(); } catch (e) { d.removeAttribute('open'); } }

  var cdTimer = 0;
  function openDone() {
    if (practice) return;
    var b = bestPour(), next = R.nextRank(b.c, P.par);
    $('doneRank').textContent = R.rank(b.c, P.par) + (b.c >= P.par ? ' — perfect!' : '');
    $('doneScore').innerHTML = b.c + ' <small>/ ' + P.par + ' squares</small>';
    $('donePours').textContent = 'Your pours: ' + day.pours.map(function (x) { return x.c; }).join(', ');
    $('doneNext').textContent = next ? next.cells + ' more square' + (next.cells > 1 ? 's' : '') + ' would have made ' + next.name + '.' : 'You found the longest river possible today.';
    var ri = R.RANKS.length - 1 - R.RANKS.map(function (x) { return x.name; }).indexOf(R.rank(b.c, P.par));
    Array.prototype.forEach.call($('doneMeter').children, function (m, k) {
      m.className = k <= ri ? (ri === 4 ? 'gold' : 'on') : '';
    });
    openDlg('dlgDone');
    clearInterval(cdTimer);
    var tick = function () {
      var s = Math.max(0, (Date.parse(R.dateKeyUTC()) + 864e5 - Date.now()) / 1000 | 0);
      var pad = function (v) { return (v < 10 ? '0' : '') + v; };
      $('countdown').textContent = 'Next map in ' + pad(s / 3600 | 0) + ':' + pad(s % 3600 / 60 | 0) + ':' + pad(s % 60);
      if (!$('dlgDone').open) clearInterval(cdTimer);
    };
    tick(); cdTimer = setInterval(tick, 1000);
  }

  function share() {
    var text = R.shareText(P.number, day.pours.map(function (x) { return x.c; }), P.par, SHARE_URL, !!day.relaxed);
    var copy = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('Copied. Paste it anywhere.'); }, function () { toast(text); });
      else toast(text);
    };
    if (navigator.share) navigator.share({ text: text }).catch(function (e) { if (!e || e.name !== 'AbortError') copy(); });
    else copy();
  }

  function openMenu() {
    var st = stats(), played = st.played, perfectDays = st.perfectDays, streak = st.streak,
      maxStreak = st.maxStreak, best = st.best, bestRankIdx = st.bestRankIdx;
    applySettings();
    var cell = function (v, l) { return '<div class="stat"><b>' + v + '</b><span>' + l + '</span></div>'; };
    $('statsGrid').innerHTML = cell(played, 'Maps played') + cell(perfectDays, 'Perfect days') +
      cell(streak, 'Day streak (Stream or better)') + cell(maxStreak, 'Longest streak') +
      cell(best, 'Longest river') + cell(played ? R.RANKS[bestRankIdx].name : '–', 'Best rank');
    openDlg('dlgMenu');
  }

  /* How-to: three tiny boards that run the real rules, replaying on a loop while open. */
  var DEMOS = [
    { w: 4, h: [7, 6, 5, 4, 8, 6, 9, 3, 9, 5, 4, 2], pour: 0, stones: [] },
    { w: 4, h: [7, 6, 5, 4, 8, 6, 9, 3, 9, 5, 4, 2], pour: 0, stones: [2] },
    { w: 3, h: [9, 6, 9, 4, 5, 4, 3, 9, 2], pour: 1, stones: [] }
  ];
  var demoTimer = 0;
  function openHelp() {
    openDlg('dlgHelp');
    var boards = DEMOS.map(function (d, n) {
      var el = $('demo' + (n + 1)), list = [];
      el.innerHTML = '';
      el.style.gridTemplateColumns = 'repeat(' + d.w + ', 1fr)';
      d.h.forEach(function (v, i) { var c = makeCell(v, i, d.w); c.tabIndex = -1; el.appendChild(c); list.push(c); });
      var r = R.simulate(Int8Array.from(d.h), d.w, d.h.length / d.w, d.pour, d.stones);
      r.pour = d.pour;
      return { d: d, list: list, r: r };
    });
    var s = 0, longest = Math.max.apply(null, boards.map(function (b) { return b.r.steps.length; }));
    clearInterval(demoTimer);
    demoTimer = setInterval(function () {
      if (!$('dlgHelp').open) { clearInterval(demoTimer); return; }
      boards.forEach(function (b) {
        var shown = new Uint8Array(b.d.h.length);
        for (var k = 0; k < Math.min(s, b.r.steps.length); k++) b.r.steps[k].forEach(function (i) { shown[i] = 1; });
        paint(b.list, b.d.w, b.r, b.d.stones, shown, false);
      });
      s = s >= longest + 4 ? 0 : s + 1;   // pause on the full river, then replay
    }, 300);
  }

  /* ---------- wiring ---------- */
  $('board').addEventListener('click', function (e) {
    if (suppressClick) return;
    var c = e.target.closest('.cell');
    if (c) onCell(+c.dataset.i);
  });
  $('modeStone').addEventListener('click', function () { setMode('stone'); });
  $('modePour').addEventListener('click', function () { setMode('pour'); });
  $('chips').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'chipPerfect') { stopAnim(); clearSel(); perfect = !perfect; render(); return; }
    if (b.id === 'chipResult') { openDone(); return; }
    if (b.id === 'chipNewPractice') { loadPractice(); return; }
    if (b.id === 'chipDaily') { loadDaily(); return; }
    replay(+b.dataset.pour);
  });
  $('btnNums').addEventListener('click', function () { setSetting('nums', !settings.nums); });
  document.querySelectorAll('[data-set]').forEach(function (b) {
    b.addEventListener('click', function () {
      setSetting(b.dataset.set, !settings[b.dataset.set]);
      if (b.dataset.set === 'sound' && settings.sound) tone(700, 0, 0.15, 0.06);
      if (b.dataset.set === 'haptics') buzz(20);
    });
  });
  $('menuYesterday').addEventListener('click', openYesterday);
  $('btnHelp').addEventListener('click', openHelp);
  $('btnMenu').addEventListener('click', openMenu);
  $('btnShare').addEventListener('click', share);
  $('btnPerfect').addEventListener('click', function () { closeDlg($('dlgDone')); stopAnim(); perfect = true; render(); });
  $('helpPractice').addEventListener('click', function () { closeDlg($('dlgHelp')); loadPractice(); });
  $('btnMorePractice').addEventListener('click', function () { closeDlg($('dlgDone')); loadPractice(); });
  $('menuPractice').addEventListener('click', function () { closeDlg($('dlgMenu')); loadPractice(); });
  document.querySelectorAll('[data-style]').forEach(function (b) {
    b.setAttribute('aria-pressed', (b.dataset.style === 'relaxed') === relaxed);
    b.addEventListener('click', function () { setStyle(b.dataset.style); });
  });
  document.querySelectorAll('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () { closeDlg(b.closest('dialog')); });
  });
  document.querySelectorAll('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) closeDlg(d); });
  });
  function checkNewDay() {
    if (!practice && !devOffset && R.dateKeyUTC() !== key) {
      ['dlgDone', 'dlgMenu'].forEach(function (id) { closeDlg($(id)); });
      loadDaily();
      toast('A new map is here.');
    }
  }
  var midnightTimer = 0;
  function armMidnight() {
    clearTimeout(midnightTimer);
    var ms = Date.parse(R.dateKeyUTC()) + 864e5 - Date.now() + 1500;
    midnightTimer = setTimeout(function () { checkNewDay(); armMidnight(); }, Math.min(ms, 36e5));
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { checkNewDay(); armMidnight(); } });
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

  // Heights are shown by default: the clearest way to read the map, and colour-blind friendly.
  applySettings();
  $('devBar').addEventListener('click', function (e) {
    var b = e.target.closest('[data-dev]');
    if (b) devAction(b.dataset.dev);
  });
  window.addEventListener('hashchange', unlockDev);
  loadDaily();
  renderDev();
  unlockDev();
  if (!store.get('seenHelp', false)) { openHelp(); if ($('dlgHelp').open) store.set('seenHelp', true); }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();

/* Runnel boot: picks light or dark before the first paint, so the loading screen and the phone's top bar match the game from the first frame */
(function () {
  try {
    var t = 'auto';
    try { t = JSON.parse(localStorage.getItem('runnel:v1:theme')) || 'auto'; } catch (e) {}
    var dark = t === 'dark' || (t !== 'light' && !!window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var seen = false; try { seen = !!sessionStorage.getItem('runnel:booted'); sessionStorage.setItem('runnel:booted', '1'); } catch (e) {}
    if (!seen) document.documentElement.classList.add('firstrun');   // every time the game is opened (not on a reload) the launch screen plays in full
    if (!localStorage.getItem('runnel:v1:seenHelp')) document.documentElement.classList.add('veryfirst');
    var c = dark ? '#1A0307' : '#FFF4E6', ms = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < ms.length; i++) { ms[i].removeAttribute('media'); ms[i].setAttribute('content', c); }
  } catch (e) {}
})();
/* Wide but tall screens (a phone in "desktop site" mode, a tablet held upright): the game is laid out for a phone,
   so it is scaled up to fill the screen instead of sitting small at the top with a big empty gap below.
   RUNNEL_K is how many screen pixels one page pixel takes, so dragged stones and pop-ups land under the finger. */
(function () {
  var html = document.documentElement;
  function probe() {
    if (!document.body) return 1;
    var d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:100px;height:1px;visibility:hidden;pointer-events:none';
    document.body.appendChild(d); var k = d.getBoundingClientRect().width / 100; d.remove();
    return k > 0.2 && k < 8 ? k : 1;
  }
  function fit() {
    try {
      var W = window.innerWidth, H = window.innerHeight, z = 1;
      if (W >= 600 && H > W * 1.12) z = Math.max(1, Math.min(W / 500, H / 960));
      if (z > 1.04) { html.style.zoom = z.toFixed(3); html.classList.add('uiz'); } else { html.style.zoom = ''; html.classList.remove('uiz'); }
      var k = probe(); window.RUNNEL_K = k;
      html.style.setProperty('--vh100', (H / k).toFixed(1) + 'px');
    } catch (e) { window.RUNNEL_K = 1; }
  }
  fit();
  document.addEventListener('DOMContentLoaded', fit);
  window.addEventListener('resize', fit);
})();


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
    var c = dark ? '#2E1A15' : '#FFF4E6', ms = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < ms.length; i++) { ms[i].removeAttribute('media'); ms[i].setAttribute('content', c); }
  } catch (e) {}
})();

/* Runnel boot: picks light or dark before the first paint, so the loading screen and the phone's top bar match the game from the first frame */
(function () {
  try {
    var t = 'auto';
    try { t = JSON.parse(localStorage.getItem('runnel:v1:theme')) || 'auto'; } catch (e) {}
    var dark = t === 'dark' || (t !== 'light' && !!window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    if (!localStorage.getItem('runnel:v1:seenHelp')) document.documentElement.classList.add('firstrun');   // the very first visit gets the whole launch animation
    var c = dark ? '#1E0F0C' : '#FFF4E6', ms = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < ms.length; i++) { ms[i].removeAttribute('media'); ms[i].setAttribute('content', c); }
  } catch (e) {}
})();

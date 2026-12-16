// Builds maps off the main thread, so the game never freezes while a map is made:
// daily maps (only when the ready-made map file can't be downloaded) and the next Practice or Rush map.
importScripts('core.js');
onmessage = function (e) {
  var d = e.data;
  if (d.t === 'pr') { var P = Runnel.makePractice(d.seed, d.size, d.tier); postMessage({ t: 'pr', id: d.id, P: P, feat: P.heights.feat || null }); return; }   // rocks and holes ride separately: copying drops extra properties on arrays
  var m = Runnel.packMap(d.d === 'w' ? Runnel.makeWeekly(d.k) : Runnel.makeDaily(d.k, d.d));
  postMessage({ k: d.k, d: d.d, m: m });
};

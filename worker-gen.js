// Builds a daily map off the main thread (only used when the ready-made map file can't be downloaded).
importScripts('core.js');
onmessage = function (e) {
  var m = Runnel.packMap(Runnel.makeDaily(e.data.k, e.data.d));
  postMessage({ k: e.data.k, d: e.data.d, m: m });
};

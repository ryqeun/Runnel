/* Chrome's (V8's) Array.prototype.sort, step for step: TimSort with binary insertion and galloping.
   The map maker sorts with a random tie-breaker, so how many random numbers a sort uses depends on the sort itself.
   Every map was built in V8 (Node), so the maker uses this copy in every browser and Firefox and Safari make the same maps. */
function v8sort(a, cmp) {
  var n = a.length; if (n < 2) return a;
  var runs = [], minGallop = 7;
  function c(x, y) { return cmp(x, y); }
  function minRun(m) { var r = 0; while (m >= 64) { r |= m & 1; m >>= 1; } return m + r; }
  function countRun(lo, hi) {
    var low = lo + 1; if (low === hi) return 1;
    var len = 2, prev = a[low], desc = c(a[low], a[low - 1]) < 0;
    for (var i = low + 1; i < hi; i++) { var cur = a[i], o = c(cur, prev); if (desc ? o >= 0 : o < 0) break; prev = cur; len++; }
    if (desc) { var l = lo, h = lo + len - 1; while (l < h) { var t = a[l]; a[l++] = a[h]; a[h--] = t; } }
    return len;
  }
  function binIns(low, st, high) {
    for (var s = low === st ? st + 1 : st; s < high; s++) {
      var l = low, r = s, piv = a[s];
      while (l < r) { var m = l + ((r - l) >> 1); if (c(piv, a[m]) < 0) r = m; else l = m + 1; }
      for (var p = s; p > l; p--) a[p] = a[p - 1];
      a[l] = piv;
    }
  }
  function gallopLeft(arr, key, base, len, hint) {
    var last = 0, ofs = 1, max, t;
    if (c(arr[base + hint], key) < 0) {
      max = len - hint;
      while (ofs < max) { if (c(arr[base + hint + ofs], key) >= 0) break; last = ofs; ofs = (ofs << 1) + 1; }
      if (ofs > max) ofs = max; last += hint; ofs += hint;
    } else {
      max = hint + 1;
      while (ofs < max) { if (c(arr[base + hint - ofs], key) < 0) break; last = ofs; ofs = (ofs << 1) + 1; }
      if (ofs > max) ofs = max; t = last; last = hint - ofs; ofs = hint - t;
    }
    last++;
    while (last < ofs) { var m = last + ((ofs - last) >> 1); if (c(arr[base + m], key) < 0) last = m + 1; else ofs = m; }
    return ofs;
  }
  function gallopRight(arr, key, base, len, hint) {
    var last = 0, ofs = 1, max, t;
    if (c(key, arr[base + hint]) < 0) {
      max = hint + 1;
      while (ofs < max) { if (c(key, arr[base + hint - ofs]) >= 0) break; last = ofs; ofs = (ofs << 1) + 1; }
      if (ofs > max) ofs = max; t = last; last = hint - ofs; ofs = hint - t;
    } else {
      max = len - hint;
      while (ofs < max) { if (c(key, arr[base + hint + ofs]) < 0) break; last = ofs; ofs = (ofs << 1) + 1; }
      if (ofs > max) ofs = max; last += hint; ofs += hint;
    }
    last++;
    while (last < ofs) { var m = last + ((ofs - last) >> 1); if (c(key, arr[base + m]) < 0) ofs = m; else last = m + 1; }
    return ofs;
  }
  function mergeLow(bA, lA, bB, lB) {
    var tmp = a.slice(bA, bA + lA), d = bA, ct = 0, cb = bB, k, mg, wa, wb, first;
    a[d++] = a[cb++];
    if (--lB === 0) return succ();
    if (lA === 1) return copyB();
    mg = minGallop;
    for (;;) {
      wa = 0; wb = 0;
      for (;;) {
        if (c(a[cb], tmp[ct]) < 0) { a[d++] = a[cb++]; wb++; lB--; wa = 0; if (lB === 0) return succ(); if (wb >= mg) break; }
        else { a[d++] = tmp[ct++]; wa++; lA--; wb = 0; if (lA === 1) return copyB(); if (wa >= mg) break; }
      }
      mg++; first = true;
      while (wa >= 7 || wb >= 7 || first) {
        first = false; mg = Math.max(1, mg - 1); minGallop = mg;
        wa = gallopRight(tmp, a[cb], ct, lA, 0);
        if (wa > 0) { for (k = 0; k < wa; k++) a[d + k] = tmp[ct + k]; d += wa; ct += wa; lA -= wa; if (lA === 1) return copyB(); if (lA === 0) return succ(); }
        a[d++] = a[cb++]; if (--lB === 0) return succ();
        wb = gallopLeft(a, tmp[ct], cb, lB, 0);
        if (wb > 0) { for (k = 0; k < wb; k++) a[d + k] = a[cb + k]; d += wb; cb += wb; lB -= wb; if (lB === 0) return succ(); }
        a[d++] = tmp[ct++]; if (--lA === 1) return copyB();
      }
      mg++; minGallop = mg;
    }
    function succ() { for (var q = 0; q < lA; q++) a[d + q] = tmp[ct + q]; }
    function copyB() { for (var q = 0; q < lB; q++) a[d + q] = a[cb + q]; a[d + lB] = tmp[ct]; }
  }
  function mergeHigh(bA, lA, bB, lB) {
    var tmp = a.slice(bB, bB + lB), d = bB + lB - 1, ct = lB - 1, ca = bA + lA - 1, k, mg, wa, wb, first;
    a[d--] = a[ca--];
    if (--lA === 0) return succ();
    if (lB === 1) return copyA();
    mg = minGallop;
    for (;;) {
      wa = 0; wb = 0;
      for (;;) {
        if (c(tmp[ct], a[ca]) < 0) { a[d--] = a[ca--]; wa++; lA--; wb = 0; if (lA === 0) return succ(); if (wa >= mg) break; }
        else { a[d--] = tmp[ct--]; wb++; lB--; wa = 0; if (lB === 1) return copyA(); if (wb >= mg) break; }
      }
      mg++; first = true;
      while (wa >= 7 || wb >= 7 || first) {
        first = false; mg = Math.max(1, mg - 1); minGallop = mg;
        k = gallopRight(a, tmp[ct], bA, lA, lA - 1); wa = lA - k;
        if (wa > 0) { d -= wa; ca -= wa; for (var q = wa; q >= 1; q--) a[d + q] = a[ca + q]; lA -= wa; if (lA === 0) return succ(); }
        a[d--] = tmp[ct--]; if (--lB === 1) return copyA();
        k = gallopLeft(tmp, a[ca], 0, lB, lB - 1); wb = lB - k;
        if (wb > 0) { d -= wb; ct -= wb; for (q = wb; q >= 1; q--) a[d + q] = tmp[ct + q]; lB -= wb; if (lB === 1) return copyA(); if (lB === 0) return succ(); }
        a[d--] = a[ca--]; if (--lA === 0) return succ();
      }
      mg++; minGallop = mg;
    }
    function succ() { for (var q = 0; q < lB; q++) a[d - (lB - 1) + q] = tmp[q]; }
    function copyA() { d -= lA; ca -= lA; for (var q = lA; q >= 1; q--) a[d + q] = a[ca + q]; a[d] = tmp[ct]; }
  }
  function mergeAt(i) {
    var bA = runs[i][0], lA = runs[i][1], bB = runs[i + 1][0], lB = runs[i + 1][1];
    runs[i] = [bA, lA + lB]; runs.splice(i + 1, 1);
    var k = gallopRight(a, a[bB], bA, lA, 0); bA += k; lA -= k; if (lA === 0) return;
    lB = gallopLeft(a, a[bA + lA - 1], bB, lB, lB - 1); if (lB === 0) return;
    if (lA <= lB) mergeLow(bA, lA, bB, lB); else mergeHigh(bA, lA, bB, lB);
  }
  function L(i) { return runs[i][1]; }
  function ok(m) { return m < 2 || L(m - 2) > L(m - 1) + L(m); }
  var low = 0, rem = n, mr = minRun(n);
  while (rem) {
    var cur = countRun(low, low + rem);
    if (cur < mr) { var f = Math.min(mr, rem); binIns(low, low + cur, low + f); cur = f; }
    runs.push([low, cur]);
    while (runs.length > 1) {
      var m = runs.length - 2;
      if (!ok(m + 1) || !ok(m)) { if (L(m - 1) < L(m + 1)) m--; mergeAt(m); }
      else if (L(m) <= L(m + 1)) mergeAt(m); else break;
    }
    low += cur; rem -= cur;
  }
  while (runs.length > 1) { var j = runs.length - 2; if (j > 0 && L(j - 1) < L(j + 1)) j--; mergeAt(j); }
  return a;
}
if (typeof module !== 'undefined') module.exports = v8sort;

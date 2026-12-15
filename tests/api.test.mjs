// Run: node tests/api.test.mjs  (uses Node's built-in SQLite as a stand-in for Cloudflare D1)
import assert from 'node:assert';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { onRequest } from '../functions/api/[[path]].js';
const R = createRequire(import.meta.url)('../core.js');

const sql = new DatabaseSync(':memory:');
const DB = {
  prepare(q) {
    let args = [];
    const st = {
      bind(...a) { args = a; return st; },
      async first() { await new Promise(r => setImmediate(r)); return sql.prepare(q).get(...args) || null; },   // yield like a real database, so requests sent at once interleave
      async all() { return { results: sql.prepare(q).all(...args) }; },
      async run() { sql.prepare(q).run(...args); return { success: true }; }
    };
    return st;
  }
};
const ASSETS = { async fetch(u) {
  const f = new URL(u).pathname.replace(/^\//, '');
  return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 });
} };
const env = { DB, ASSETS };
const call = async (method, path, body) => {
  const res = await onRequest({ env, request: new Request('https://runnel.pages.dev' + path, { method, body: body ? JSON.stringify(body) : undefined }) });
  return [res.status, await res.json()];
};

let pass = 0; const t = async (n, f) => { await f(); pass++; console.log('ok', n); };
const today = new Date().toISOString().slice(0, 10);
const P = R.makeDaily(today, 'b'), PI = R.makeDaily(today, 'i');

let a, b;
await t('anonymous score is verified by replay and creates an account', async () => {
  const [s, r] = await call('POST', '/api/score', { diff: 'b', date: today, pour: P.pour, stones: P.stones });
  assert.strictEqual(s, 200); assert.strictEqual(r.count, P.par); assert.ok(r.uid && r.token);
  a = r;
});
await t('a claimed score cannot be faked: the server recomputes it', async () => {
  const [s, r] = await call('POST', '/api/score', { diff: 'b', date: today, pour: P.pour, stones: [], count: 999 });
  assert.strictEqual(s, 200); assert.ok(r.count <= P.par);
  b = r;
});
await t('bad input is rejected', async () => {
  assert.strictEqual((await call('POST', '/api/score', { diff: 'x', date: today, pour: 0, stones: [] }))[0], 400);
  assert.strictEqual((await call('POST', '/api/score', { diff: 'b', date: '2020-01-01', pour: 0, stones: [] }))[0], 400);
  // Map 1 allows 1 stone, never on Drip's square, never off the map
  assert.strictEqual((await call('POST', '/api/score', { diff: 'b', date: today, stones: [3, 4] }))[0], 400);
  assert.strictEqual((await call('POST', '/api/score', { diff: 'b', date: today, stones: [P.spring] }))[0], 400);
  assert.strictEqual((await call('POST', '/api/score', { diff: 'b', date: today, stones: [99] }))[0], 400);
  const rock = PI.heights.feat.rock[0];
  assert.strictEqual((await call('POST', '/api/score', { diff: 'i', date: today, stones: [rock] }))[0], 400);
});
await t('names: choose, reject bad or taken, stay anonymous', async () => {
  let [s, r] = await call('POST', '/api/name', { uid: a.uid, token: a.token, name: 'River Fox' });
  assert.strictEqual(s, 200); assert.strictEqual(r.name, 'River Fox');
  [s] = await call('POST', '/api/name', { uid: b.uid, token: b.token, name: 'river fox' }); assert.strictEqual(s, 400);
  [s] = await call('POST', '/api/name', { uid: b.uid, token: b.token, name: 'x' }); assert.strictEqual(s, 400);
  [s] = await call('POST', '/api/name', { uid: b.uid, token: 'wrong', name: 'Other Name' }); assert.strictEqual(s, 401); // a wrong key is refused, never a silent new player
  [s] = await call('POST', '/api/score', { uid: b.uid, token: 'wrong', diff: 'b', date: today, stones: [] }); assert.strictEqual(s, 401);
  [s, r] = await call('POST', '/api/name', { uid: b.uid, token: b.token, name: '' }); assert.strictEqual(s, 200); assert.strictEqual(r.name, null);
});
await t('board: best first, names or anonymous, your rank, only better scores replace', async () => {
  await call('POST', '/api/score', { uid: b.uid, token: b.token, diff: 'b', date: today, pour: 0, stones: [] });
  const [s, r] = await call('GET', `/api/board?diff=b&date=${today}&uid=${a.uid}`);
  assert.strictEqual(s, 200); assert.strictEqual(r.total, 2);
  assert.strictEqual(r.top[0].name, 'River Fox'); assert.strictEqual(r.top[0].count, P.par); assert.ok(r.top[0].me);
  assert.strictEqual(r.top[1].name, null);
  assert.strictEqual(r.top[0].alias, null); assert.match(r.top[1].alias, /^[A-Z][a-z]+ [A-Z][a-z]+$/); // unnamed players get a stand-in name
  assert.deepStrictEqual(r.me, { rank: 1, count: P.par, tries: 1, below: 1 });
  const [, other] = await call('GET', `/api/board?diff=p&date=${today}`); assert.strictEqual(other.total, 0); // each level has its own board
});
await t('board: same flowers in the same tries share a rank', async () => {
  const [, c] = await call('POST', '/api/score', { diff: 'b', date: today, pour: P.pour, stones: P.stones });
  const [, r] = await call('GET', `/api/board?diff=b&date=${today}&uid=${c.uid}`);
  assert.strictEqual(r.top[0].rank, 1); assert.strictEqual(r.top[1].rank, 1); assert.strictEqual(r.top[2].rank, 3);
  assert.deepStrictEqual(r.me, { rank: 1, count: P.par, tries: 1, below: 1 });
});
await t('board: the daily trail adds up every map', async () => {
  const [, a] = await call('POST', '/api/score', { diff: 'b', date: today, pour: P.pour, stones: P.stones });
  const [s2] = await call('POST', '/api/score', { uid: a.uid, token: a.token, diff: 'i', date: today, pour: PI.pour, stones: PI.stones });
  assert.strictEqual(s2, 200);
  const [, r] = await call('GET', `/api/board?diff=t&date=${today}&uid=${a.uid}`);
  assert.ok(r.ok); assert.strictEqual(r.top[0].count, P.par + PI.par); assert.strictEqual(r.top[0].maps, 2);
  assert.strictEqual(r.me.rank, 1); assert.strictEqual(r.me.count, P.par + PI.par);
});
await t('trail rules: Map 2 opens once Map 1 is finished (won or out of tries), and each map has limited tries', async () => {
  // a new player can't start on Map 2
  assert.strictEqual((await call('POST', '/api/score', { diff: 'i', date: today, pour: PI.pour, stones: PI.stones }))[0], 409);
  // losing Map 1 doesn't unlock Map 2
  const low = R.makeDaily(today, 'b'); let worst = 0, wc = 99;
  for (let q = 0; q < 25; q++) { const c = R.simulate(low.heights, 5, 5, q, []).count; if (c < wc) { wc = c; worst = q; } }
  const [, l] = await call('POST', '/api/score', { diff: 'b', date: today, pour: worst, stones: [] });
  assert.strictEqual((await call('POST', '/api/score', { uid: l.uid, token: l.token, diff: 'i', date: today, pour: PI.pour, stones: PI.stones }))[0], 409);
  // 4 tries on Map 1: the 5th is refused
  for (let k = 0; k < 3; k++) assert.strictEqual((await call('POST', '/api/score', { uid: l.uid, token: l.token, diff: 'b', date: today, pour: worst, stones: [] }))[0], 200);
  assert.strictEqual((await call('POST', '/api/score', { uid: l.uid, token: l.token, diff: 'b', date: today, pour: P.pour, stones: P.stones }))[0], 409);
  // a resent try (same try number) is answered but never counted twice
  const [, rs] = await call('POST', '/api/score', { uid: l.uid, token: l.token, diff: 'b', date: today, pour: worst, stones: [], t: 4 });
  assert.ok(rs.repeat);
  const [, bb] = await call('GET', `/api/board?diff=b&date=${today}&uid=${l.uid}`);
  assert.strictEqual(bb.me.tries, 4);
  // out of tries on Map 1 still opens Map 2 (the loss stays a loss), but Pro waits for Map 2
  assert.strictEqual((await call('POST', '/api/score', { uid: l.uid, token: l.token, diff: 'p', date: today, stones: [] }))[0], 409);
  assert.strictEqual((await call('POST', '/api/score', { uid: l.uid, token: l.token, diff: 'i', date: today, stones: PI.stones }))[0], 200);
});
await t('board: other players\u2019 answers stay hidden until you finish the map', async () => {
  const [, anon] = await call('GET', `/api/board?diff=b&date=${today}`);
  assert.ok(anon.top.length && anon.top.every(x => x.stones === null && x.pour === null));
  const [, done] = await call('GET', `/api/board?diff=b&date=${today}&uid=${a.uid}`);   // a cleared Map 1
  assert.ok(done.top.some(x => !x.me && Array.isArray(x.stones)), 'another player\u2019s answer shows once you finish');
});
await t('score: two copies of one try sent at once use one try', async () => {
  const [, f] = await call('POST', '/api/score', { diff: 'b', date: today, stones: [], t: 1 });
  const send = () => call('POST', '/api/score', { uid: f.uid, token: f.token, diff: 'b', date: today, stones: P.stones, t: 2 });
  const [x, y] = await Promise.all([send(), send()]);
  assert.strictEqual(x[0], 200); assert.strictEqual(y[0], 200);
  const [, bb] = await call('GET', `/api/board?diff=b&date=${today}&uid=${f.uid}`);
  assert.strictEqual(bb.me.tries, 2);
});
await t('board: fewer tries ranks higher', async () => {
  const [, slow] = await call('POST', '/api/score', { diff: 'b', date: today, stones: [] });
  await call('POST', '/api/score', { uid: slow.uid, token: slow.token, diff: 'b', date: today, stones: P.stones });
  await call('POST', '/api/name', { uid: slow.uid, token: slow.token, name: 'Slow Snail' });
  const [, r] = await call('GET', `/api/board?diff=b&date=${today}`);
  const i = r.top.findIndex(x => x.name === 'Slow Snail'), fox = r.top.findIndex(x => x.name === 'River Fox');
  assert.ok(r.top[i].count === P.par && r.top[i].tries === 2 && fox < i && r.top[i].rank > r.top[fox].rank);
});
await t('board: your rank uses fewest tries too, and bad JSON is a 400', async () => {
  const [, quick] = await call('POST', '/api/score', { diff: 'b', date: today, stones: P.stones });
  const [, r] = await call('GET', `/api/board?diff=b&date=${today}&uid=${quick.uid}`);
  const listed = r.top.find(x => x.me);
  assert.ok(listed, 'the player shows in the top list');
  assert.strictEqual(r.me.rank, listed.rank);
  const res = await onRequest({ env: { DB, ASSETS }, request: new Request('http://x/api/score', { method: 'POST', body: '{oops' }) });
  assert.strictEqual(res.status, 400);
  assert.strictEqual((await res.json()).error, 'Bad JSON.');
});
await t('score: a counted try whose score was never saved is saved on resend, without another try', async () => {
  const [, g] = await call('POST', '/api/score', { diff: 'b', date: today, stones: [], t: 1 });
  sql.prepare('DELETE FROM gscores WHERE date = ? AND diff = ? AND uid = ?').run(today, 'b', g.uid);   // as if the score write failed
  const [s, r] = await call('POST', '/api/score', { uid: g.uid, token: g.token, diff: 'b', date: today, stones: [], t: 1 });
  assert.strictEqual(s, 200); assert.ok(!r.repeat);
  const [, bb] = await call('GET', `/api/board?diff=b&date=${today}&uid=${g.uid}`);
  assert.strictEqual(bb.me.tries, 1); assert.ok(bb.me.count >= 0);
});
await t('a phone that makes its own id never becomes two players, even if its first score is resent', async () => {
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
  const me = { uid: hex(8), token: hex(16) };
  const send = () => call('POST', '/api/score', { ...me, diff: 'b', date: today, stones: P.stones, t: 1 });
  const [x, y] = await Promise.all([send(), send()]);
  assert.strictEqual(x[0], 200); assert.strictEqual(y[0], 200);
  assert.ok(!x[1].token && !y[1].token, 'the server never needs to send the key back');
  assert.strictEqual(sql.prepare('SELECT COUNT(*) AS n FROM players WHERE uid = ?').get(me.uid).n, 1);
  const [, bb] = await call('GET', `/api/board?diff=b&date=${today}&uid=${me.uid}`);
  assert.strictEqual(bb.me.tries, 1);
  // its first request may be a name, resent too
  const you = { uid: hex(8), token: hex(16) };
  const [n1] = await call('POST', '/api/name', { ...you, name: 'Twice Sent' });
  const [n2, r2] = await call('POST', '/api/name', { ...you, name: 'Twice Sent' });
  assert.strictEqual(n1, 200); assert.strictEqual(n2, 200); assert.strictEqual(r2.name, 'Twice Sent');
});
await t('spam limits: one connection can\u2019t make endless players', async () => {
  const from = ip => ({ method: 'POST', headers: { 'cf-connecting-ip': ip }, body: JSON.stringify({ diff: 'b', date: today, stones: [] }) });
  let last;
  for (let q = 0; q < 101; q++) last = await onRequest({ env, request: new Request('https://x/api/score', from('203.0.113.9')) });
  assert.strictEqual(last.status, 429);
  const other = await onRequest({ env, request: new Request('https://x/api/score', from('198.51.100.4')) });
  assert.strictEqual(other.status, 200, 'another connection is not affected');
  const rows = sql.prepare("SELECT k FROM hits").all();
  assert.ok(rows.every(r => !r.k.includes('203.0.113.9')), 'addresses are stored scrambled');
});
console.log(pass, 'api tests passed');

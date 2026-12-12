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
      async first() { return sql.prepare(q).get(...args) || null; },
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
const P = R.makeDaily(today, 'i');

let a, b;
await t('anonymous score is verified by replay and creates an account', async () => {
  const [s, r] = await call('POST', '/api/score', { diff: 'i', date: today, pour: P.pour, stones: P.stones });
  assert.strictEqual(s, 200); assert.strictEqual(r.count, P.par); assert.ok(r.uid && r.token);
  a = r;
});
await t('a claimed score cannot be faked: the server recomputes it', async () => {
  const [s, r] = await call('POST', '/api/score', { diff: 'i', date: today, pour: P.pour, stones: [], count: 999 });
  assert.strictEqual(s, 200); assert.ok(r.count <= P.par);
  b = r;
});
await t('bad input is rejected', async () => {
  assert.strictEqual((await call('POST', '/api/score', { diff: 'x', date: today, pour: 0, stones: [] }))[0], 400);
  assert.strictEqual((await call('POST', '/api/score', { diff: 'i', date: '2020-01-01', pour: 0, stones: [] }))[0], 400);
  assert.strictEqual((await call('POST', '/api/score', { diff: 'i', date: today, pour: 999, stones: [] }))[0], 400);
  assert.strictEqual((await call('POST', '/api/score', { diff: 'i', date: today, pour: 1, stones: [1] }))[0], 400);
  const rock = P.heights.feat.rock[0];
  assert.strictEqual((await call('POST', '/api/score', { diff: 'i', date: today, pour: rock, stones: [] }))[0], 400);
});
await t('names: choose, reject bad or taken, stay anonymous', async () => {
  let [s, r] = await call('POST', '/api/name', { uid: a.uid, token: a.token, name: 'River Fox' });
  assert.strictEqual(s, 200); assert.strictEqual(r.name, 'River Fox');
  [s] = await call('POST', '/api/name', { uid: b.uid, token: b.token, name: 'river fox' }); assert.strictEqual(s, 400);
  [s] = await call('POST', '/api/name', { uid: b.uid, token: b.token, name: 'x' }); assert.strictEqual(s, 400);
  [s] = await call('POST', '/api/name', { uid: b.uid, token: 'wrong', name: 'Other Name' }); assert.strictEqual(s, 200); // wrong key = new player
  [s, r] = await call('POST', '/api/name', { uid: b.uid, token: b.token, name: '' }); assert.strictEqual(s, 200); assert.strictEqual(r.name, null);
});
await t('board: best first, names or anonymous, your rank, only better scores replace', async () => {
  await call('POST', '/api/score', { uid: b.uid, token: b.token, diff: 'i', date: today, pour: 0, stones: [] });
  const [s, r] = await call('GET', `/api/board?diff=i&date=${today}&uid=${a.uid}`);
  assert.strictEqual(s, 200); assert.strictEqual(r.total, 2);
  assert.strictEqual(r.top[0].name, 'River Fox'); assert.strictEqual(r.top[0].count, P.par); assert.ok(r.top[0].me);
  assert.strictEqual(r.top[1].name, null);
  assert.deepStrictEqual(r.me, { rank: 1, count: P.par, below: 1 });
  const [, other] = await call('GET', `/api/board?diff=p&date=${today}`); assert.strictEqual(other.total, 0); // each level has its own board
});
await t('board: equal rivers share a rank', async () => {
  const [, c] = await call('POST', '/api/score', { diff: 'i', date: today, pour: P.pour, stones: P.stones });
  const [, r] = await call('GET', `/api/board?diff=i&date=${today}&uid=${c.uid}`);
  assert.strictEqual(r.top[0].rank, 1); assert.strictEqual(r.top[1].rank, 1); assert.strictEqual(r.top[2].rank, 3);
  assert.deepStrictEqual(r.me, { rank: 1, count: P.par, below: 1 });
});
await t('board: the daily trail adds up every map', async () => {
  const Pb = R.makeDaily(today, 'b');
  const [, a] = await call('POST', '/api/score', { diff: 'b', date: today, pour: Pb.pour, stones: Pb.stones });
  await call('POST', '/api/score', { uid: a.uid, token: a.token, diff: 'i', date: today, pour: P.pour, stones: P.stones });
  const [, r] = await call('GET', `/api/board?diff=t&date=${today}&uid=${a.uid}`);
  assert.ok(r.ok); assert.strictEqual(r.top[0].count, Pb.par + P.par); assert.strictEqual(r.top[0].maps, 2);
  assert.strictEqual(r.me.rank, 1); assert.strictEqual(r.me.count, Pb.par + P.par);
});
console.log(pass, 'api tests passed');

// Run: node tests/api.test.mjs  (uses Node's built-in SQLite as a stand-in for Cloudflare D1)
import assert from 'node:assert';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { onRequest, migrateNames, sendReminders } from '../functions/api/[[path]].js';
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
  const res = await onRequest({ env, request: new Request('https://runnel.pages.dev' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }) });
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
  // Beginner allows 2 stones, never on Drip's square, never off the map
  assert.strictEqual((await call('POST', '/api/score', { diff: 'b', date: today, stones: [3, 4, 5] }))[0], 400);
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
  assert.strictEqual(r.top[0].alias, null); assert.match(r.top[1].alias, /^[A-Z][a-z]+ [A-Z][a-z]+$/); assert.ok(r.top[1].pid >= 10); // unnamed players get a unique two-word nickname and a player number from 10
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
  const [, fresh] = await call('GET', `/api/board?diff=b&date=${today}&uid=${a.uid}`);   // finished, but a brand-new account
  assert.ok(fresh.top.every(x => x.me || x.stones === null), 'a throwaway account can\u2019t burn tries to peek');
  for (const d of ['2026-01-01', '2026-01-02', '2026-01-03']) sql.prepare('INSERT INTO gscores (date, diff, uid, count, pour, stones, ts) VALUES (?, ?, ?, 1, 0, ?, 0)').run(d, 'b', a.uid, '[]');
  const [, done] = await call('GET', `/api/board?diff=b&date=${today}&uid=${a.uid}`);   // finished, and has played on 3 earlier days
  assert.ok(done.top.some(x => !x.me && Array.isArray(x.stones)), 'another player\u2019s answer shows once a real player finishes');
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
  const res = await onRequest({ env: { DB, ASSETS }, request: new Request('http://x/api/score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' }) });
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
  const from = ip => ({ method: 'POST', headers: { 'cf-connecting-ip': ip, 'content-type': 'application/json' }, body: JSON.stringify({ diff: 'b', date: today, stones: [] }) });
  let last;
  for (let q = 0; q < 101; q++) last = await onRequest({ env, request: new Request('https://x/api/score', from('203.0.113.9')) });
  assert.strictEqual(last.status, 429);
  const other = await onRequest({ env, request: new Request('https://x/api/score', from('198.51.100.4')) });
  assert.strictEqual(other.status, 200, 'another connection is not affected');
  const rows = sql.prepare("SELECT k FROM hits").all();
  assert.ok(rows.every(r => !r.k.includes('203.0.113.9')), 'addresses are stored scrambled');
});
await t('lookalike names count as taken, and nobody can pass as the game', async () => {
  const mk = async () => (await call('POST', '/api/score', { diff: 'b', date: today, stones: [] }))[1];
  const x = await mk(), y = await mk();
  let [s] = await call('POST', '/api/name', { uid: x.uid, token: x.token, name: 'Paul Otter' }); assert.strictEqual(s, 200);
  for (const look of ['Pau1 Otter', 'PauI Otter', 'Paul_0tter', 'paul.otter', 'Pa ul Otter'])
    assert.strictEqual((await call('POST', '/api/name', { uid: y.uid, token: y.token, name: look }))[0], 400, look);
  for (const fake of ['RunneI', 'Runne1 Team', 'Adm1n', 'SPRY', 'Spry 0fficial', 'r u n n e l'])
    assert.strictEqual((await call('POST', '/api/name', { uid: y.uid, token: y.token, name: fake }))[0], 400, fake);
  for (const odd of ['A'.repeat(52), 'Ɍiver', 'Pаul', 'x<img>', 'a​b', ''.padEnd(3, '　')])
    assert.strictEqual((await call('POST', '/api/name', { uid: y.uid, token: y.token, name: odd }))[0], 400, odd);
  [s] = await call('POST', '/api/name', { uid: x.uid, token: x.token, name: 'Paul Otter' }); assert.strictEqual(s, 200, 'keeping your own name is fine');
  // names saved before this change (stored plainly) move to the new form once; a clash keeps the newer one as it was
  sql.prepare("UPDATE players SET name = 'Mira Swan', name_lc = 'mira swan', created = 1 WHERE uid = ?").run(x.uid);
  sql.prepare("UPDATE players SET name = 'Mira_Swan', name_lc = 'mira_swan', created = 2 WHERE uid = ?").run(y.uid);
  sql.prepare("DELETE FROM meta").run();
  await migrateNames(DB);
  assert.strictEqual(sql.prepare('SELECT name_lc FROM players WHERE uid = ?').get(x.uid).name_lc, 'mlraswan');
  assert.strictEqual(sql.prepare('SELECT name_lc FROM players WHERE uid = ?').get(y.uid).name_lc, 'mira_swan');
  const z = await mk();
  assert.strictEqual((await call('POST', '/api/name', { uid: z.uid, token: z.token, name: 'Mira-Swan' }))[0], 400);
  assert.strictEqual((await call('POST', '/api/name', { uid: z.uid, token: z.token, name: 'mira_swan' }))[0], 400);
});
await t('a wrong key of the right length is refused', async () => {
  const [, x] = await call('POST', '/api/score', { diff: 'b', date: today, stones: [] });
  const wrong = x.token.slice(0, -1) + (x.token.endsWith('0') ? '1' : '0');
  assert.strictEqual((await call('POST', '/api/name', { uid: x.uid, token: wrong, name: 'Key Thief' }))[0], 401);
});
await t('spam limits: once over, a flood adds no database writes', async () => {
  const from = ip => ({ method: 'POST', headers: { 'cf-connecting-ip': ip, 'content-type': 'application/json' }, body: JSON.stringify({ diff: 'b', date: today, stones: [] }) });
  for (let q = 0; q < 102; q++) await onRequest({ env, request: new Request('https://x/api/score', from('192.0.2.77')) });
  const n = () => sql.prepare("SELECT SUM(n) AS n FROM hits WHERE k LIKE 'newAcct:%'").get().n;
  const before = n();
  for (let q = 0; q < 20; q++) assert.strictEqual((await onRequest({ env, request: new Request('https://x/api/score', from('192.0.2.77')) })).status, 429);
  assert.strictEqual(n(), before, 'counters stop growing once a connection is over its limit');
});
await t('Cloudflare’s own counter turns a flood away before the database', async () => {
  let calls = 0, reads = 0;
  const RL = { async limit({ key }) { calls++; return { success: calls <= 3 }; } };
  const spyDB = { prepare(q) { reads++; return DB.prepare(q); } };
  const get = () => onRequest({ env: { DB: spyDB, ASSETS, RL }, request: new Request(`https://x/api/board?diff=b&date=${today}`, { headers: { 'cf-connecting-ip': '192.0.2.8' } }) });
  for (let q = 0; q < 3; q++) assert.strictEqual((await get()).status, 200);
  const r0 = reads;
  const res = await get();
  assert.strictEqual(res.status, 429); assert.strictEqual(reads, r0, 'no database use for a turned-away request');
  assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');
  // if the counter itself fails, the game still works
  const broken = { async limit() { throw new Error('down'); } };
  assert.strictEqual((await onRequest({ env: { DB, ASSETS, RL: broken }, request: new Request(`https://x/api/board?diff=b&date=${today}`) })).status, 200);
});
await t('a move code works once, expires, and never carries the secret key', async () => {
  const uid = 'feedfacecafe0001', token = 'f'.repeat(32);
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: 'Mover' }))[0], 200);
  const [s1, tk] = await call('POST', '/api/transfer', { uid, token });
  assert.strictEqual(s1, 200); assert.match(tk.code, /^[0-9a-f]{24}$/); assert.ok(!JSON.stringify(tk).includes(token));
  assert.strictEqual((await call('POST', '/api/transfer', { uid, token: '0'.repeat(32) }))[0], 401);   // a wrong key can't make one
  const next = 'a'.repeat(32), [s2, cl] = await call('POST', '/api/claim', { code: tk.code, next });
  assert.strictEqual(s2, 200); assert.strictEqual(cl.uid, uid); assert.strictEqual(cl.name, 'Mover'); assert.ok(!cl.token);
  assert.strictEqual((await call('POST', '/api/claim', { code: tk.code, next }))[0], 200);           // the same phone retrying after a lost reply
  assert.strictEqual((await call('POST', '/api/claim', { code: tk.code, next: 'b'.repeat(32) }))[0], 410);   // anyone else: once only
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: 'Mover' }))[0], 401);       // the old phone's key stops working
  const [, t2] = await call('POST', '/api/transfer', { uid, token: next });
  sql.prepare('UPDATE transfers SET exp = 1').run();
  assert.strictEqual((await call('POST', '/api/claim', { code: t2.code, next: 'c'.repeat(32) }))[0], 410);   // expired
  assert.strictEqual((await call('POST', '/api/claim', { code: 'zz', next }))[0], 400);
});
await t('rotating a key retires every older copy of it', async () => {
  const uid = 'feedfacecafe0002', token = 'e'.repeat(32);
  await call('POST', '/api/name', { uid, token, name: 'Rotor' });
  const nx = 'd'.repeat(32), [s] = await call('POST', '/api/rotate', { uid, token, next: nx });
  assert.strictEqual(s, 200);
  assert.strictEqual((await call('POST', '/api/rotate', { uid, token, next: nx }))[0], 200);         // retry after a lost reply
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: 'Rotor' }))[0], 401);
  assert.strictEqual((await call('POST', '/api/name', { uid, token: nx, name: 'Rotor' }))[0], 200);
  assert.deepStrictEqual((await call('POST', '/api/rotate', { uid: 'feedfacecafe0003', token }))[1].fresh, true);   // unknown phone: nothing to rotate
});
await t('a phone can delete its player, and only its own', async () => {
  const uid = 'feedfacecafe0004', token = 'c'.repeat(32);
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: 'Leaver' }))[0], 200);
  await call('POST', '/api/transfer', { uid, token });
  assert.strictEqual((await call('POST', '/api/forget', { uid, token: '0'.repeat(32) }))[0], 401);   // a wrong key can't delete
  assert.ok(sql.prepare('SELECT 1 FROM players WHERE uid = ?').get(uid));
  const [s, r] = await call('POST', '/api/forget', { uid, token });
  assert.strictEqual(s, 200); assert.ok(r.gone);
  for (const tb of ['players', 'gscores', 'gtries', 'transfers']) assert.ok(!sql.prepare('SELECT 1 FROM ' + tb + ' WHERE uid = ?').get(uid), tb + ' is empty for that player');
  assert.strictEqual((await call('POST', '/api/name', { uid: 'feedfacecafe0005', token, name: 'Leaver' }))[0], 200);   // the name is free again
  assert.deepStrictEqual((await call('POST', '/api/forget', { uid: 'feedfacecafe0006', token }))[1].gone, true);   // unknown phone: nothing to delete
});
await t('only the game can post: no plain-text bodies, no other sites', async () => {
  const body = JSON.stringify({ diff: 'b', date: today, stones: [] });
  const plain = await onRequest({ env, request: new Request('https://runnel.pages.dev/api/score', { method: 'POST', body }) });
  assert.strictEqual(plain.status, 415);
  const cross = await onRequest({ env, request: new Request('https://runnel.pages.dev/api/score', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body }) });
  assert.strictEqual(cross.status, 403);
  const same = await onRequest({ env, request: new Request('https://runnel.pages.dev/api/score', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://runnel.pages.dev' }, body }) });
  assert.notStrictEqual(same.status, 403);
  const put = await onRequest({ env, request: new Request('https://runnel.pages.dev/api/score', { method: 'PUT' }) });
  assert.strictEqual(put.status, 405);
});

await t('weekly challenge: scored on the week map under its Monday, 3 tries, kept out of the daily total', async () => {
  const wk = R.weekKey(today), WP = R.unpackMap(JSON.parse(fs.readFileSync('maps/weekly.json', 'utf8'))[wk]);
  const [s0] = await call('POST', '/api/score', { diff: 'w', date: today === wk ? R.weekKey('2026-01-07') : today, stones: [], uid: a.uid, token: a.token });
  assert.strictEqual(s0, 400);   // only the week's Monday is a weekly date
  const [s1, r1] = await call('POST', '/api/score', { diff: 'w', date: wk, stones: WP.stones, uid: a.uid, token: a.token, t: 1 });
  assert.strictEqual(s1, 200); assert.strictEqual(r1.count, WP.par);
  const [, bw] = await call('GET', '/api/board?diff=w&date=' + wk + '&uid=' + a.uid);
  assert.ok(bw.top.some(x => x.me && x.count === WP.par));
  const [, bt] = await call('GET', '/api/board?diff=t&date=' + wk + '&uid=' + a.uid);
  assert.ok(!bt.top.some(x => x.me && x.count >= WP.par + (wk === today ? P.par : 0) + 1));   // the weekly fires don't add to a daily total
  for (let k = 2; k <= 3; k++) assert.strictEqual((await call('POST', '/api/score', { diff: 'w', date: wk, stones: [], uid: a.uid, token: a.token, t: k }))[0], 200);
  assert.strictEqual((await call('POST', '/api/score', { diff: 'w', date: wk, stones: [], uid: a.uid, token: a.token, t: 4 }))[0], 409);
});

await t('friends board: only the numbers asked for, plus you; unknown numbers are reported', async () => {
  const [, me] = await call('GET', '/api/board?diff=b&date=' + today + '&uid=' + a.uid);
  const [s, r] = await call('GET', '/api/friends?diff=b&date=' + today + '&nums=999999,' + (me.num + 1) + '&uid=' + a.uid);
  assert.strictEqual(s, 200); assert.ok(r.top.some(x => x.me)); assert.ok(r.missing.includes(999999));
  assert.ok(r.top.every(x => x.me || x.pid === me.num + 1));
  const [s2] = await call('GET', '/api/friends?diff=t&date=all&nums=1,2&uid=' + a.uid); assert.strictEqual(s2, 200);
  const [s3] = await call('GET', '/api/friends?diff=b&date=all&nums=1'); assert.strictEqual(s3, 400);
});

await t('reminders: only real push services, valid times; sent once a day at the chosen local time, skipped after playing', async () => {
  const [, k] = await call('GET', '/api/push/key'); assert.ok(/^[A-Za-z0-9_-]{80,}$/.test(k.key));
  const keys = { p256dh: 'B' + 'x'.repeat(86), auth: 'y'.repeat(22) };
  assert.strictEqual((await call('POST', '/api/push', { sub: { endpoint: 'https://evil.example/x', keys }, hh: 9, mm: 0, tz: 'Asia/Dhaka' }))[0], 400);   // never calls other addresses
  assert.strictEqual((await call('POST', '/api/push', { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys }, hh: 25, mm: 0, tz: 'Asia/Dhaka' }))[0], 400);
  assert.strictEqual((await call('POST', '/api/push', { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys }, hh: 9, mm: 7, tz: 'Asia/Dhaka' }))[0], 400);
  assert.strictEqual((await call('POST', '/api/push', { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys }, hh: 9, mm: 0, tz: 'Not/AZone' }))[0], 400);
  // due right now, in UTC: one phone that hasn't played, one linked to a player who played today
  const now = new Date(), hh = now.getUTCHours(), mm = Math.floor(now.getUTCMinutes() / 15) * 15;
  assert.strictEqual((await call('POST', '/api/push', { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/fresh', keys }, hh, mm, tz: 'UTC' }))[0], 200);
  assert.strictEqual((await call('POST', '/api/push', { sub: { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/played', keys }, hh, mm, tz: 'UTC', uid: a.uid, token: a.token }))[0], 200);
  const hits = [];
  const fake = async (u, o) => { hits.push([u, o]); return new Response('', { status: u.includes('fresh') ? 201 : 410 }); };
  const r1 = await sendReminders(env, fake);
  assert.strictEqual(r1.sent, today === new Date().toISOString().slice(0, 10) ? 1 : r1.sent);
  assert.ok(hits.every(([u]) => !u.includes('played')));   // played today: no nudge
  assert.ok(/^vapid t=[^.]+\.[^.]+\.[^,]+, k=/.test(hits[0][1].headers.Authorization));
  const again = await sendReminders(env, fake); assert.strictEqual(again.sent, 0);   // once a day
  assert.strictEqual((await call('POST', '/api/push', { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/fresh' }, off: true }))[0], 200);
});

console.log(pass, 'api tests passed');

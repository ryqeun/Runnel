// Run: node tests/api.test.mjs  (uses Node's built-in SQLite as a stand-in for Cloudflare D1)
import assert from 'node:assert';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { onRequest, migrateNames, backfillTotals, nameBlocked, NICK_A, NICK_B } from '../functions/api/[[path]].js';
const R = createRequire(import.meta.url)('../core.js');

const sql = new DatabaseSync(':memory:');
const seenQ = [];   // every query text, so a test can count database reads
const DB = {
  prepare(q) {
    seenQ.push(q);
    let args = [];
    const st = {
      bind(...a) { args = a; return st; },
      async first() { await new Promise(r => setImmediate(r)); return sql.prepare(q).get(...args) || null; },   // yield like a real database, so requests sent at once interleave
      async all() { return { results: sql.prepare(q).all(...args) }; },
      async run() { sql.prepare(q).run(...args); return { success: true }; },
      runNow() { return sql.prepare(q).all(...args); }   // in a batch: each statement's rows (RETURNING), as D1 answers
    };
    return st;
  },
  async batch(list) {   // like D1: every statement in one transaction, all or nothing
    await new Promise(r => setImmediate(r));
    sql.exec('BEGIN');
    let out;
    try { out = list.map(st => ({ success: true, results: st.runNow() })); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; }
    return out;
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
await t('the name filter: slurs, sexual words and hate names in any disguise, but not harmless words that contain them', async () => {
  const bad = ['Hitler', 'h1tl3r', 'H I T L E R', 'hiiitler', 'phuck you', 'Fuuuck', 'f.u.c.k', 'x_fuck_x', 'Fucker99', 'fvck', 'fcuk', 'phuk',
    'sh1t', 'SHlT', 'B1tch', 'Bltch', 'N1gg3r', 'Nlgger', 'n i g g a', 'Fag', 'f4gg0t', 'Rape', 'rapist', 'Nazi', 'n4zi', 'neo nazi', 'Heil Hitler',
    'Sieg Heil', 'Goebbels', 'kkk', 'K K K', '1488', '14 88', 'pussy', 'p0rn', 'dickhead', 'asshole', 'Big Ass', 'a55', 'assss', 'Cock', 'c0ck',
    'whore', 'Cunt', 'Scunt', 'motherfker', 'dick', 'tits', 'cum', 'sex', 'sexy girl', 'xxx', 'kys', 'Twat', 'wanker', 'paki', 'spic', 'coon',
    'chink', 'retard', 'k1k3', 'kunt', 'Kunt Face', 'chinky', 'Chinkies', 'nibba', 'n1bbas', 'fckyou', 'FCK YOU', 'whitepowr', 'White Powr', 'boobies',
    'biatch', 'B1atch', 'Biotch', 'big shi t', 'Fu Ck', 'Ph uck', 'Ho Locaust', 'Big A S S', 'xshitx', 'Bigshit',
    'Bytch', 'Fxck', 'Fuxk', 'dafuck', 'Bigfuck', 'Cocks', 'spics', 'Bigtwat', 'Kikes', 'Fukk you'];
  const fine = ['Scunthorpe', 'Penistone', 'Grapes', 'Drapes', 'Therapist', 'Cockburn', 'Hancock', 'Peacock', 'Dickens', 'Dickson', 'Classic Bass',
    'Assassin', 'Glass', 'Sussex', 'Essex', 'Analyst', 'Cumin', 'Titan', 'Title', 'Pakistan', 'Spice Girl', 'Raccoon', 'Niger', 'Nigeria',
    'Shitake', 'Matsushita', 'Swank', 'Retardant', 'Torpedo', 'Pedometer', 'Speedo', 'Clitheroe', 'Nazir', 'Japan', 'Janus', 'Cocktail',
    'Button', 'Arsenal', 'Sniggers', 'Niggle', 'Grass', 'Brass', 'Basset', 'Cumulus', 'Shuttlecock', 'Sextant', 'Hitchcock', 'Lass', 'Phil',
    'Tilt', 'Hilt', 'Holly', 'Kitten', 'Cockatoo', 'Assam', 'Mississippi', 'Sexton', 'Buttercup', 'Paul Otter',
    'Gus Hitman', 'Bass Hit', 'Moss Hit', 'Miss Hitch', 'Russ Hitt', 'Scun Thorpe', 'Glass Hit',
    // real names that only happen to contain a blocked word
    'Cook', 'Cookies', 'Chef Cook', 'Kooky', 'Kicker', 'Cicero', 'Spikes', 'Spiky', 'Saltwater', 'Atwater', 'Fukuoka', 'Kunta',
    'Kunta Kinte', 'Fukuda', 'Tofuku', 'Hancocks'];
  assert.deepStrictEqual(bad.filter(n => !nameBlocked(n)), [], 'every bad name is blocked');
  assert.deepStrictEqual(fine.filter(n => nameBlocked(n)), [], 'no harmless name is blocked');
  for (const a of NICK_A) for (const b of NICK_B) assert.ok(!nameBlocked(a + ' ' + b), 'nickname ' + a + ' ' + b);   // every stand-in nickname passes
  const [, x] = await call('POST', '/api/score', { diff: 'b', date: today, stones: [] });
  for (const n of ['Hitler', 'phuck you', 'N1gg3r']) assert.strictEqual((await call('POST', '/api/name', { uid: x.uid, token: x.token, name: n }))[0], 400, n);
  assert.strictEqual((await call('POST', '/api/name', { uid: x.uid, token: x.token, name: 'Scunthorpe' }))[0], 200);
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
await t('posts are counted by Cloudflare (RLW), not with database writes', async () => {
  let calls = 0, writes = 0;
  const RLW = { async limit() { calls++; return { success: calls <= 2 }; } };
  const spyDB = { prepare(q) { if (/INTO hits/.test(q)) writes++; return DB.prepare(q); } };
  const post = () => onRequest({ env: { DB: spyDB, ASSETS, RLW }, request: new Request('https://x/api/check', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.9' }, body: JSON.stringify({ uid: 'x', token: 'y' }) }) });
  for (let q = 0; q < 2; q++) assert.notStrictEqual((await post()).status, 429);
  assert.strictEqual((await post()).status, 429);
  assert.strictEqual(writes, 0, 'no spam-counter rows written when the edge gate is there');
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
await t('check says whether a player has anything on the server, so Delete shows only for them', async () => {
  assert.strictEqual((await call('POST', '/api/check', { uid: a.uid, token: a.token }))[1].records, true);   // has scores
  const uid = 'feedfacecafe0007', token = 'd'.repeat(32);
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: '' }))[0], 200);   // a player with no name and no scores
  assert.strictEqual((await call('POST', '/api/check', { uid, token }))[1].records, false);
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: 'Named Only' }))[0], 200);
  assert.strictEqual((await call('POST', '/api/check', { uid, token }))[1].records, true);   // a chosen name counts
  assert.ok((await call('POST', '/api/check', { uid: 'feedfacecafe0008', token }))[1].fresh);   // unknown phone: nothing there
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
await t('a deleted player stays deleted: a late score or name with the old keys can\u2019t bring them back', async () => {
  const uid = 'feedfacecafe0009', token = '9'.repeat(32);
  assert.strictEqual((await call('POST', '/api/score', { uid, token, diff: 'b', date: today, stones: P.stones, t: 1 }))[0], 200);
  assert.strictEqual((await call('POST', '/api/forget', { uid, token }))[0], 200);
  const [s1, r1] = await call('POST', '/api/score', { uid, token, diff: 'b', date: today, stones: P.stones, t: 2 });
  assert.strictEqual(s1, 410); assert.ok(r1.gone && r1.error);
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: 'Comeback' }))[0], 410);
  assert.ok(!sql.prepare('SELECT 1 FROM players WHERE uid = ?').get(uid), 'not made again');
  assert.ok(!sql.prepare('SELECT 1 FROM gscores WHERE uid = ?').get(uid), 'no score kept');
  const row = sql.prepare('SELECT uid_hash FROM gone').all();
  assert.ok(row.length && row.every(r => /^[0-9a-f]{64}$/.test(r.uid_hash) && r.uid_hash !== uid), 'only a scrambled id is kept');
  // a delete that reaches the server before the phone's first score: that score can't make the player either
  const u2 = 'feedfacecafe000a';
  assert.strictEqual((await call('POST', '/api/forget', { uid: u2, token }))[0], 200);
  assert.strictEqual((await call('POST', '/api/score', { uid: u2, token, diff: 'b', date: today, stones: P.stones, t: 1 }))[0], 410);
  // a new id from the same phone starts over normally
  assert.strictEqual((await call('POST', '/api/score', { uid: 'feedfacecafe000b', token, diff: 'b', date: today, stones: P.stones, t: 1 }))[0], 200);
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
  // a body that says it is too big is turned away unread; one that is too big without saying so is read only up to the limit
  const said = await onRequest({ env, request: new Request('https://runnel.pages.dev/api/score', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': '999999' }, body }) });
  assert.strictEqual(said.status, 413);
  const huge = await onRequest({ env, request: new Request('https://runnel.pages.dev/api/score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ diff: 'b', pad: 'x'.repeat(5000) }) }) });
  assert.strictEqual(huge.status, 413);
  // a score for a map that has closed says so, so the phone can tell the player instead of dropping it silently
  const [cs, cr] = await call('POST', '/api/score', { diff: 'b', date: '2020-01-01', stones: [] });
  assert.strictEqual(cs, 400); assert.strictEqual(cr.closed, true);
});

await t('lists are cached: a new score doesn\u2019t re-read every score for all time, and ranks need no query per player', async () => {
  const allQ = () => seenQ.filter(q => q.includes('FROM gtotals g')).length;
  const [, me] = await call('POST', '/api/score', { diff: 'b', date: today, stones: [] });
  await call('GET', '/api/board?diff=t&date=all&uid=' + me.uid);
  const before = allQ();
  await call('POST', '/api/score', { uid: me.uid, token: me.token, diff: 'b', date: today, stones: P.stones, t: 2 });
  const [, again] = await call('GET', '/api/board?diff=t&date=all&uid=' + me.uid);
  assert.strictEqual(allQ(), before, 'the all-time list was not read again');
  assert.ok(again.ok && again.total >= 1);
  const [, b1] = await call('GET', '/api/board?diff=b&date=' + today + '&uid=' + me.uid);
  const n0 = seenQ.length;
  const [, b2] = await call('GET', '/api/board?diff=b&date=' + today + '&uid=' + a.uid);
  assert.ok(b1.me && b2.me && b1.total === b2.total, 'both players get a rank from the same cached list');
  assert.ok(!seenQ.slice(n0).some(q => q.includes('FROM gscores') && !q.includes('COUNT(DISTINCT date)')), 'no score query for the second player\u2019s rank');
  assert.strictEqual(b1.me.count, P.par);
});

await t('made-up dates are refused and can\u2019t push the all-time list out of the cache', async () => {
  const allQ = () => seenQ.filter(q => q.includes('FROM gtotals g')).length;
  await call('GET', '/api/board?diff=t&date=all');
  const before = allQ();
  for (let k = 0; k < 400; k++) {   // a flood of dates that match the pattern but have no maps
    const d = new Date(Date.UTC(1990, 0, 1) + k * 7 * 864e5).toISOString().slice(0, 10);
    assert.strictEqual((await call('GET', '/api/board?diff=' + 'bipt'[k % 4] + '&date=' + d))[0], 400, d);
  }
  const tomorrow2 = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), dayBefore = new Date(Date.parse(R.EPOCH) - 864e5).toISOString().slice(0, 10);
  for (const d of ['2026-02-31', '2026-13-01', '2999-01-01', tomorrow2, dayBefore]) assert.strictEqual((await call('GET', '/api/board?diff=b&date=' + d))[0], 400, d);
  const notMonday = R.weekKey(today) === today ? new Date(Date.now() - 864e5).toISOString().slice(0, 10) : today;
  assert.strictEqual((await call('GET', '/api/board?diff=w&date=' + notMonday))[0], 400, 'a weekly board is asked for under its Monday');
  assert.strictEqual((await call('GET', '/api/board?diff=w&date=' + R.weekKey(today)))[0], 200);
  // every real day's lists still work (first day and tomorrow included), and filling the cache with them drops old lists one at a time
  for (let d = R.EPOCH; d <= new Date(Date.now() + 864e5).toISOString().slice(0, 10); d = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10))
    for (const df of 'bipt') assert.strictEqual((await call('GET', '/api/board?diff=' + df + '&date=' + d))[0], 200, df + ' ' + d);
  const [, all] = await call('GET', '/api/board?diff=t&date=all');
  assert.ok(all.ok); assert.strictEqual(allQ(), before, 'the all-time list was not read again');
});

await t('weekly challenge: scored on the week map under its Monday, 3 tries, kept out of the daily total', async () => {
  const wk = R.weekKey(today), WP = R.unpackMap(JSON.parse(fs.readFileSync('maps/weekly.json', 'utf8'))[wk]);
  WP.stones = R.solveMap(WP);   // the file carries no answer: work it out, as the phone does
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

await t('a score landing mid-delete leaves nothing behind', async () => {
  const token = '7'.repeat(32);
  const left = uid => ['players', 'gscores', 'gtries', 'gtotals', 'transfers'].filter(tb => sql.prepare('SELECT 1 FROM ' + tb + ' WHERE uid = ?').get(uid));
  // the delete runs at the worst moment: just before the score counts its try, just before it saves, or (for a phone
  // whose first score is still on its way) just before that score makes the player
  for (const [uid, at] of [['feedfacecafe00c1', 'INSERT INTO gtries'], ['feedfacecafe00c2', 'INSERT INTO gscores'], ['feedfacecafe00c3', 'INSERT INTO players']]) {
    if (at !== 'INSERT INTO players') assert.strictEqual((await call('POST', '/api/name', { uid, token, name: '' }))[0], 200);
    let fired = false;
    const midDB = { prepare(q) {
      const st = DB.prepare(q);
      if (!fired && q.startsWith(at)) {
        fired = true;
        const run = st.run, first = st.first, del = async () => assert.strictEqual((await call('POST', '/api/forget', { uid, token }))[0], 200);
        st.run = async () => { await del(); return run(); };
        st.first = async () => { await del(); return first(); };
        st.pre = del;   // sent inside an all-or-nothing batch: the delete lands just before that batch
      }
      return st;
    }, async batch(list) { for (const st of list) if (st.pre) { const f = st.pre; st.pre = null; await f(); } return DB.batch(list); } };
    const res = await onRequest({ env: { DB: midDB, ASSETS }, request: new Request('https://runnel.pages.dev/api/score', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ uid, token, diff: 'b', date: today, stones: P.stones, t: 1 }) }) });
    assert.ok(fired, at + ' was reached');
    assert.strictEqual(res.status, 410, at); assert.ok((await res.json()).gone);
    assert.deepStrictEqual(left(uid), [], 'nothing left after a delete before ' + at);
    assert.strictEqual((await call('POST', '/api/score', { uid, token, diff: 'b', date: today, stones: P.stones, t: 2 }))[0], 410, 'and the id stays deleted');
  }
  // the day lists and totals only count players who still exist
  const [, bd] = await call('GET', '/api/board?diff=b&date=' + today), [, tt] = await call('GET', '/api/board?diff=t&date=' + today);
  assert.strictEqual(bd.total, sql.prepare('SELECT COUNT(*) AS n FROM gscores s JOIN players p ON p.uid = s.uid WHERE s.date = ? AND s.diff = ?').get(today, 'b').n);
  assert.strictEqual(tt.total, sql.prepare("SELECT COUNT(DISTINCT s.uid) AS n FROM gscores s JOIN players p ON p.uid = s.uid WHERE s.date = ? AND s.diff != 'w'").get(today).n);
});
await t('a delete for an unknown id keeps nothing unless the id and key are well formed', async () => {
  const n = () => sql.prepare('SELECT COUNT(*) AS n FROM gone').get().n, n0 = n();
  for (const body of [{ uid: 'nope', token: 'x' }, { uid: 'feedfacecafe00d1' }, { uid: 'FEEDFACECAFE00D1', token: '1'.repeat(32) }, {}])
    assert.strictEqual((await call('POST', '/api/forget', body))[0], 200);
  assert.strictEqual(n(), n0, 'no row for a malformed id');
  // and well-formed ones are counted like new players, so one connection can't fill the table
  const from = (i) => new Request('https://x/api/forget', { method: 'POST', headers: { 'cf-connecting-ip': '192.0.2.99', 'content-type': 'application/json' }, body: JSON.stringify({ uid: (0xfeed00000000 + i).toString(16).padStart(16, '0'), token: '2'.repeat(32) }) });
  let refused = 0;
  for (let i = 0; i < 110; i++) if ((await onRequest({ env, request: from(i) })).status === 429) refused++;
  assert.ok(refused >= 9, 'a flood of made-up ids is turned away'); assert.ok(n() - n0 <= 101);
});

await t('friends and reminders are gone: their routes answer 404, and an old phone turning its reminder off still gets an ok', async () => {
  assert.strictEqual((await call('GET', '/api/friends?diff=b&date=' + today + '&nums=1'))[0], 404);
  assert.strictEqual((await call('GET', '/api/push/key'))[0], 404);
  const [s, r] = await call('POST', '/api/push', { sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/old' }, off: true });
  assert.strictEqual(s, 200); assert.ok(r.off);
});

await t('all-time sums: filled once from old scores, then moved only by a better score and a counted try, and cleared by a delete', async () => {
  // what the sums must be: worked out the slow way from every saved score and try
  const truth = () => Object.fromEntries(sql.prepare(
    'SELECT p.uid, COALESCE(s.c, 0) AS c, COALESCE(s.days, 0) AS days, COALESCE(t.n, 0) AS n FROM players p ' +
    "LEFT JOIN (SELECT uid, SUM(count) AS c, COUNT(DISTINCT date) AS days FROM gscores WHERE diff != 'w' GROUP BY uid) s ON s.uid = p.uid " +
    "LEFT JOIN (SELECT uid, SUM(n) AS n FROM gtries WHERE diff != 'w' GROUP BY uid) t ON t.uid = p.uid WHERE s.uid IS NOT NULL OR t.uid IS NOT NULL").all().map(r => [r.uid, [r.c, r.days, r.n]]));
  const kept = () => Object.fromEntries(sql.prepare('SELECT uid, c, days, n FROM gtotals WHERE c > 0 OR days > 0 OR n > 0').all().map(r => [r.uid, [r.c, r.days, r.n]]));
  const one = uid => { const r = sql.prepare('SELECT c, days, n FROM gtotals WHERE uid = ?').get(uid); return r ? { ...r } : null; };
  // the one-time fill: from nothing, and it overwrites a wrong row instead of skipping it
  sql.exec('DELETE FROM gtotals'); sql.prepare("DELETE FROM meta WHERE k = 'gtotals1'").run();
  sql.prepare('INSERT INTO gtotals (uid, c, days, n) VALUES (?, 999, 99, 0)').run(a.uid);
  await backfillTotals(DB);
  assert.deepStrictEqual(kept(), truth(), 'filled from the saved scores');
  assert.ok(sql.prepare("SELECT 1 AS x FROM meta WHERE k = 'gtotals1'").get(), 'marked done, so it runs once');
  assert.ok(Object.keys(truth()).length > 5);
  // a new player: a weak first try, a better second, a worse third, then the next map
  const [, m] = await call('POST', '/api/score', { diff: 'b', date: today, stones: [], t: 1 });
  const weak = one(m.uid).c;
  assert.deepStrictEqual(one(m.uid), { c: weak, days: 1, n: 1 });
  await call('POST', '/api/score', { uid: m.uid, token: m.token, diff: 'b', date: today, stones: P.stones, t: 2 });
  assert.deepStrictEqual(one(m.uid), { c: P.par, days: 1, n: 2 }, 'a better score adds only what it beats the best by');
  await call('POST', '/api/score', { uid: m.uid, token: m.token, diff: 'b', date: today, stones: [], t: 3 });
  assert.deepStrictEqual(one(m.uid), { c: P.par, days: 1, n: 3 }, 'a worse score adds a try and nothing else');
  assert.ok((await call('POST', '/api/score', { uid: m.uid, token: m.token, diff: 'b', date: today, stones: [], t: 3 }))[1].repeat);
  assert.deepStrictEqual(one(m.uid), { c: P.par, days: 1, n: 3 }, 'a resent try is not counted again');
  await call('POST', '/api/score', { uid: m.uid, token: m.token, diff: 'i', date: today, stones: PI.stones, t: 1 });
  assert.deepStrictEqual(one(m.uid), { c: P.par + PI.par, days: 1, n: 4 }, 'a second map the same day is not a second day');
  // two copies of one try at once, and tries past the limit, count once and not at all
  await Promise.all([1, 2].map(() => call('POST', '/api/score', { uid: m.uid, token: m.token, diff: 'i', date: today, stones: [], t: 2 })));
  for (let k = 3; k <= 6; k++) await call('POST', '/api/score', { uid: m.uid, token: m.token, diff: 'i', date: today, stones: [], t: k });
  assert.strictEqual(one(m.uid).n, 3 + 4, 'Intermediate counts its 4 tries, no more');
  // the weekly map stays out of the all-time sums
  const wk = R.weekKey(today), WP = R.unpackMap(JSON.parse(fs.readFileSync('maps/weekly.json', 'utf8'))[wk]); WP.stones = R.solveMap(WP);
  await call('POST', '/api/score', { uid: m.uid, token: m.token, diff: 'w', date: wk, stones: WP.stones, t: 1 });
  assert.deepStrictEqual(one(m.uid), { c: P.par + PI.par, days: 1, n: 7 });
  assert.deepStrictEqual(kept(), truth(), 'every player\u2019s sums match the saved scores after all of that');
  // the list reads one cached query with the names in it: no query per player and no second look-up for the names
  const [, del] = await call('POST', '/api/score', { diff: 'b', date: today, stones: P.stones, t: 1 });
  assert.ok(one(del.uid));
  const q0 = seenQ.length;
  assert.strictEqual((await call('POST', '/api/forget', { uid: del.uid, token: del.token }))[0], 200);   // also clears the cached lists
  assert.strictEqual(one(del.uid), null, 'a delete removes the sums too');
  const [, al] = await call('GET', '/api/board?diff=t&date=all&uid=' + m.uid);
  const lq = seenQ.slice(q0).filter(q => /FROM (gtotals|gscores|players)/.test(q) && !/^(INSERT|DELETE|UPDATE)/.test(q));
  assert.deepStrictEqual(lq.filter(q => !/^SELECT uid, token_hash/.test(q)).length, 1, 'one read for the whole list: ' + lq.join(' | '));
  assert.ok(!lq.some(q => /uid IN \(/.test(q)), 'no extra players look-up');
  const tr = truth(), rows = Object.entries(tr).filter(([, v]) => v[1] > 0);
  assert.strictEqual(al.total, rows.length, 'the deleted player is gone from the list');
  const mt = tr[m.uid], better = rows.filter(([, v]) => v[0] > mt[0] || (v[0] === mt[0] && v[2] < mt[2])).length;
  assert.deepStrictEqual(al.me, { rank: better + 1, count: mt[0], tries: mt[2], below: rows.filter(([, v]) => mt[0] > v[0] || (mt[0] === v[0] && mt[2] < v[2])).length });
  assert.ok(al.top.every((r, i) => i === 0 || al.top[i - 1].count > r.count || (al.top[i - 1].count === r.count && al.top[i - 1].tries <= r.tries)), 'best first');
  assert.ok(al.num, 'your number comes from the same list');
});

await t('the day total reads tries from that day only, never from a player\u2019s whole history', async () => {
  const q0 = seenQ.length;
  await call('POST', '/api/score', { diff: 'b', date: today, stones: [], t: 1 });   // a new score clears the day’s cached lists
  await call('GET', '/api/board?diff=t&date=' + today);
  const qs = seenQ.slice(q0).filter(q => /^SELECT uid, n FROM gtries/.test(q));   // two plain lists added up in the code: 6 rows per player, not 45
  assert.strictEqual(qs.length, 1);
  assert.ok(!seenQ.slice(q0).some(q => q.includes('FROM gscores s') && q.includes('gtries')), 'no joined day query');
  for (const q of qs) {
    const plan = sql.prepare('EXPLAIN QUERY PLAN ' + q).all(today).map(r => r.detail).join(' | ');
    assert.ok(!/gtries_uid/.test(plan) && !/SCAN gtries/.test(plan), plan);
    assert.ok(/SEARCH gtries USING .*\(date=\?\)/.test(plan), plan);
    assert.ok(!/CORRELATED/.test(plan), 'no per-player subquery: ' + plan);
  }
});

await t('a move code is never handed out for a player deleted a moment before', async () => {
  const [, x] = await call('POST', '/api/score', { diff: 'b', date: today, stones: [], t: 1 });
  let fired = false;
  const midDB = { prepare(q) {
    const st = DB.prepare(q);
    if (!fired && q.startsWith('INSERT INTO transfers')) {
      fired = true; const first = st.first;
      st.first = async () => { assert.strictEqual((await call('POST', '/api/forget', { uid: x.uid, token: x.token }))[0], 200); return first(); };
    }
    return st;
  }, batch: list => DB.batch(list) };
  const res = await onRequest({ env: { DB: midDB, ASSETS }, request: new Request('https://runnel.pages.dev/api/transfer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ uid: x.uid, token: x.token }) }) });
  assert.ok(fired); assert.strictEqual(res.status, 410);
  const j = await res.json(); assert.ok(j.gone && !j.code, 'no code');
  assert.ok(!sql.prepare('SELECT 1 FROM transfers WHERE uid = ?').get(x.uid));
});

await t('a new name or picture shows on the all-time list at once, not minutes later', async () => {
  const uid = 'feedfacecafe0c01', token = 'd'.repeat(32);
  assert.strictEqual((await call('POST', '/api/score', { uid, token, diff: 'b', date: today, stones: P.stones, t: 1 }))[0], 200);
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: 'Old Pine' }))[0], 200);
  const mine = async () => (await call('GET', '/api/board?diff=t&date=all&uid=' + uid))[1].top.find(r => r.me);
  assert.strictEqual((await mine()).name, 'Old Pine');   // the list is cached now
  assert.strictEqual((await call('POST', '/api/name', { uid, token, name: 'New Pine', av: 3 }))[0], 200);
  const r = await mine();
  assert.strictEqual(r.name, 'New Pine', 'renamed on the cached all-time list');
  assert.strictEqual(r.av, 3, 'new picture on the cached all-time list');
});
await t('after a 410 the phone resends a day from its first try, so its Intermediate score is not lost', async () => {
  const token = 'e'.repeat(32), old = 'feedfacecafe0c02', fresh = 'feedfacecafe0c03';
  assert.strictEqual((await call('POST', '/api/score', { uid: old, token, diff: 'b', date: today, stones: P.stones, t: 1 }))[0], 200);
  assert.strictEqual((await call('POST', '/api/forget', { uid: old, token }))[0], 200);   // a Delete whose reply never arrived
  const waiting = [{ diff: 'i', date: today, stones: PI.stones, t: 1 }];
  assert.strictEqual((await call('POST', '/api/score', { uid: old, token, ...waiting[0] }))[0], 410);
  // sent alone under the new id it would be refused...
  assert.strictEqual((await call('POST', '/api/score', { uid: 'feedfacecafe0c04', token, ...waiting[0] }))[0], 409);
  // ...so the phone rebuilds the outbox from the tries it saved: Beginner first
  const recs = { b: { pours: [{ s: P.stones }] }, i: { pours: [{ s: PI.stones }] } };
  const box = R.resendFromStart(waiting, d => recs[d] || null, '');
  assert.deepStrictEqual(box.map(x => x.diff + x.t), ['b1', 'i1']);
  for (const x of box) assert.strictEqual((await call('POST', '/api/score', { uid: fresh, token, diff: x.diff, date: x.date, stones: x.stones, t: x.t }))[0], 200, x.diff);
  assert.ok(sql.prepare("SELECT 1 FROM gscores WHERE uid = ? AND diff = 'i'").get(fresh), 'the Intermediate score is kept');
});

await t('a made-up player id on a board request costs no database read and shows no player', async () => {
  for (const q of ['diff=b&date=' + today, 'diff=t&date=' + today, 'diff=t&date=all']) {
    await call('GET', '/api/board?' + q);   // warm the lists' short cache
    const before = seenQ.length;
    const [s, r] = await call('GET', '/api/board?' + q + '&uid=' + encodeURIComponent("x' OR 1=1 --"));
    assert.strictEqual(s, 200, q); assert.strictEqual(r.me, null, q); assert.strictEqual(r.num, null, q);
    assert.ok(!seenQ.slice(before).some(x => /FROM players WHERE uid/.test(x)), 'no player lookup for ' + q);
  }
});
await t('after a Delete, a late Intermediate score from yesterday goes again from that day\u2019s first try', async () => {
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10), YB = R.makeDaily(y, 'b'), YI = R.makeDaily(y, 'i');
  const waiting = [{ diff: 'i', date: y, stones: YI.stones, t: 2 }, { diff: 'w', date: R.weekKey(today), stones: [], t: 1 }];
  const recs = { b: { pours: [{ s: YB.stones }] }, i: { pours: [{ s: [] }, { s: YI.stones }] } };
  const box = R.resendFromStart(waiting, (d, k) => (k === y ? recs[d] : d === 'w' ? { pours: [{ s: [] }] } : null) || null, today);
  assert.deepStrictEqual(box.map(x => x.diff + x.t), ['b1', 'i1', 'i2', 'w1']);
  assert.ok(box.every(x => x.re), 'marked as resent, so a second 410 never loops');
  const uid = 'feedfacecafe0c05', token = 'f'.repeat(32);
  for (const x of box.filter(z => z.diff !== 'w')) assert.strictEqual((await call('POST', '/api/score', { uid, token, diff: x.diff, date: x.date, stones: x.stones, t: x.t }))[0], 200, x.diff + x.t);
  const row = sql.prepare("SELECT count FROM gscores WHERE uid = ? AND diff = 'i' AND date = ?").get(uid, y);
  assert.strictEqual(row.count, YI.par, 'the late Intermediate score is kept');
});

console.log(pass, 'api tests passed');

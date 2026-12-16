// Runnel leaderboard API (Cloudflare Pages Function + D1 database bound as DB).
// Every score is re-checked here by replaying the player's pour on the published map,
// so a fake number can't be submitted. Accounts are a name plus a secret key kept on the
// player's phone: no email, no password, nothing personal stored.
import R from '../../core.js';

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS players (uid TEXT PRIMARY KEY, token_hash TEXT NOT NULL, name TEXT, name_lc TEXT UNIQUE, created INTEGER)',
  'CREATE TABLE IF NOT EXISTS gscores (date TEXT NOT NULL, diff TEXT NOT NULL, uid TEXT NOT NULL, count INTEGER NOT NULL, pour INTEGER NOT NULL, stones TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (date, diff, uid))',
  'CREATE INDEX IF NOT EXISTS gscores_board ON gscores (date, diff, count DESC, ts)',
  'CREATE INDEX IF NOT EXISTS gscores_uid ON gscores (uid)',
  'CREATE TABLE IF NOT EXISTS gtries (date TEXT NOT NULL, diff TEXT NOT NULL, uid TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (date, diff, uid))',
  // spam limits: a counter per connection or player per time window, deleted soon after the window ends
  'CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)',
  // one-time jobs already done
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY)',
  // one-time tickets that move a leaderboard player to another phone (a backup code carries one, never the secret key)
  'CREATE TABLE IF NOT EXISTS transfers (code_hash TEXT PRIMARY KEY, uid TEXT NOT NULL, exp INTEGER NOT NULL, next_hash TEXT)',
  // daily reminders: one row per phone that asked for one (the push address is the browser's own; we never see an email or number)
  'CREATE TABLE IF NOT EXISTS pushsubs (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, uid TEXT, tz TEXT NOT NULL, hh INTEGER NOT NULL, mm INTEGER NOT NULL, last TEXT, created INTEGER)',
  // server-only values the server makes for itself (the reminder signing key); never sent anywhere
  'CREATE TABLE IF NOT EXISTS keystore (k TEXT PRIMARY KEY, v TEXT NOT NULL)'
];
const TRANSFER_MS = 24 * 3600e3, CODE_RE = /^[0-9a-f]{24}$/, NEXT_RE = /^[0-9a-f]{32}$/;
// How much one connection or one player can send. A real player sends about a dozen scores a day,
// so these only stop scripts; a shared connection (a school, a phone network) still has plenty of room.
const LIMITS = {
  ip: [600, 10 * 6e4],        // any score or name, per connection, per 10 minutes
  newAcct: [100, 36e5],       // new players, per connection, per hour
  player: [60, 10 * 6e4],     // any score or name, per player, per 10 minutes
  rename: [20, 864e5]         // name changes, per player, per day
};
const SLOW = 'Too many tries from this connection. Wait a few minutes and try again.';
// The daily trail's rules, checked here too: tries per map, and win a map to unlock the next.
const TRIES0 = { b: 4, i: 4, p: 3, w: 3 }, PREV = { i: 'b', p: 'i' }, EASY_FROM = '2026-12-17';
const triesOf = (d, date) => d === 'p' && date >= EASY_FROM ? 4 : TRIES0[d];
// The weekly challenge: one map from Monday to Sunday, scored under the Monday's date as level 'w'. Kept out of the daily totals.
const LEVELS = ['b', 'i', 'p', 'w'];
function weekOk(date) {   // a Monday whose week is open somewhere in the world right now (or ended less than a day ago)
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || R.weekKey(date) !== date) return false;
  const t = Date.parse(date + 'T00:00:00Z'), now = Date.now();
  return now >= t - 14 * 36e5 && now <= t + 8 * 864e5;
}   // Pro has 4 tries from EASY_FROM (same as app.js triesFor)
const BLOCK = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'rape', 'nazi', 'admin', 'runnel', 'spry'];
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin', 'referrer-policy': 'no-referrer' }
});
// Leaderboard lists are the same for everyone for a few seconds, so they're kept briefly in memory instead of being read
// from the database on every request: a flood of board requests can't use up D1's free daily reads. A new score clears its day.
const memo = new Map();
async function remember(key, ms, make) {
  const hit = memo.get(key), now = Date.now();
  if (hit && hit.exp > now) return hit.v;
  const v = await make();
  if (memo.size > 300) memo.clear();
  memo.set(key, { v, exp: now + ms });
  return v;
}
const forgetDay = date => { for (const k of memo.keys()) if (k.includes(date) || k.startsWith('all')) memo.delete(k); };
// Players who haven't chosen a name get a friendly stand-in made from their id (same every day, reveals nothing).
const ADJ = ['Quiet', 'Swift', 'Mossy', 'Sunny', 'Misty', 'Brave', 'Gentle', 'Clever', 'Rapid', 'Calm', 'Bright', 'Lucky', 'Pebble', 'Rainy', 'Cozy', 'Nimble'];
const ANIMAL = ['Otter', 'Heron', 'Frog', 'Newt', 'Beaver', 'Trout', 'Duck', 'Kingfisher', 'Salmon', 'Turtle', 'Dragonfly', 'Swan', 'Crab', 'Moose', 'Eel', 'Vole'];
// Nicknames: two words, one per player number, never repeated (10,000 pairs, shuffled so neighbours don't look alike)
export const NICK_A = ["Amber", "Ancient", "Autumn", "Bold", "Brave", "Breezy", "Bright", "Brisk", "Calm", "Clever", "Cloudy", "Cosmic", "Cozy", "Crisp", "Curious", "Daring", "Dewy", "Dusty", "Eager", "Early", "Earthy", "Fancy", "Fiery", "Fizzy", "Fluffy", "Foggy", "Frosty", "Gentle", "Gilded", "Glad", "Glowing", "Golden", "Grand", "Happy", "Hardy", "Hasty", "Hidden", "Humble", "Icy", "Jolly", "Keen", "Kind", "Lively", "Lucky", "Lunar", "Mellow", "Merry", "Mighty", "Misty", "Mossy", "Nimble", "Noble", "Olive", "Pebbly", "Peppy", "Plucky", "Polar", "Proud", "Quick", "Quiet", "Rainy", "Rapid", "Rosy", "Royal", "Rusty", "Sandy", "Shady", "Shiny", "Silent", "Silver", "Sleepy", "Smooth", "Snowy", "Solar", "Sparky", "Speedy", "Steady", "Stormy", "Sunny", "Swift", "Tidy", "Tiny", "Velvet", "Vivid", "Warm", "Wavy", "Wild", "Windy", "Wise", "Witty", "Woolly", "Zesty", "Zippy", "Cheery", "Dreamy", "Mild", "Lofty", "Sturdy", "Spotty", "Hushed"];
export const NICK_B = ["Otter", "Heron", "Frog", "Newt", "Beaver", "Trout", "Duck", "Salmon", "Turtle", "Swan", "Crab", "Moose", "Eel", "Vole", "Badger", "Bison", "Robin", "Wren", "Finch", "Falcon", "Hawk", "Owl", "Raven", "Crane", "Stork", "Puffin", "Seal", "Walrus", "Whale", "Dolphin", "Shark", "Squid", "Oyster", "Clam", "Lobster", "Shrimp", "Pike", "Carp", "Minnow", "Toad", "Gecko", "Lizard", "Iguana", "Koala", "Panda", "Lemur", "Llama", "Alpaca", "Camel", "Zebra", "Hippo", "Rhino", "Tiger", "Lion", "Lynx", "Puma", "Jaguar", "Ocelot", "Fox", "Wolf", "Coyote", "Hare", "Rabbit", "Mole", "Shrew", "Ferret", "Mink", "Marten", "Weasel", "Stoat", "Raccoon", "Skunk", "Possum", "Gopher", "Marmot", "Beetle", "Cricket", "Firefly", "Moth", "Bee", "Wasp", "Hornet", "Ant", "Snail", "Slug", "Pebble", "Brook", "River", "Canyon", "Glacier", "Meadow", "Willow", "Maple", "Cedar", "Birch", "Aspen", "Fern", "Lotus", "Comet", "Breeze"];
const NICK_N = NICK_A.length * NICK_B.length, NICK_P = 7919;   // 7919 is prime, so number -> pair is one to one
export function aliasForNum(num) { const i = (Number(num) * NICK_P) % NICK_N; return NICK_A[i % NICK_A.length] + ' ' + NICK_B[Math.floor(i / NICK_A.length)]; }
function numForAlias(name) {   // the player number whose nickname this is, or -1
  const w = String(name || '').trim().toLowerCase().split(/\s+/); if (w.length !== 2) return -1;
  const a = NICK_A.findIndex(x => x.toLowerCase() === w[0]), b = NICK_B.findIndex(x => x.toLowerCase() === w[1]); if (a < 0 || b < 0) return -1;
  const i = b * NICK_A.length + a; for (let n = 0; n < NICK_N; n++) if ((n * NICK_P) % NICK_N === i) return n; return -1;
}
async function numOf(db, uid) { if (!uid) return null; const r = await db.prepare('SELECT num FROM players WHERE uid = ?').bind(String(uid)).first(); return r ? r.num : null; }
export function aliasFor(uid, num) { return num ? aliasForNum(num) : 'New player'; }
const bad = (msg, status = 400) => json({ ok: false, error: msg }, status);

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const randomHex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

// Names that only look different ("Pau1" and "Paul", "RunneI" and "Runnel", "Ri ver" and "River") count as the same name,
// so nobody can pass as another player or as the game. Letters only: names are plain A-Z already, so no foreign lookalikes.
export function nameKey(text) {
  return String(text).toLowerCase().replace(/[\s._-]+/g, '').replace(/0/g, 'o').replace(/[1i]/g, 'l').replace(/rn/g, 'm').replace(/vv/g, 'w');
}
// Compare two secrets in the same time whatever they hold, so timing reveals nothing.
function sameText(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0);
  return d === 0;
}

function cleanName(raw) {
  if (raw === null || raw === undefined || raw === '') return { name: null };
  const name = String(raw).trim().replace(/\s+/g, ' ');
  if (!/^[A-Za-z0-9_ .-]{3,16}$/.test(name)) return { error: 'Use 3 to 16 letters, numbers, spaces, dots, dashes or underscores.' };
  const lc = name.toLowerCase();
  // slurs are blocked anywhere in the name; short words only as whole words, so "grapes" or "drapes" are fine
  const squashed = lc.replace(/[^a-z]/g, ''), words = lc.split(/[^a-z0-9]+/), key = nameKey(name);
  const ANY = ['fuck', 'shit', 'bitch', 'cunt', 'nigg'], WHOLE = ['fag', 'rape', 'nazi', 'admin', 'runnel', 'spry'];
  if (ANY.some(w => squashed.includes(w) || key.includes(nameKey(w))) ||
      WHOLE.some(w => words.includes(w) || words.some(x => nameKey(x) === nameKey(w)) || key === nameKey(w))) return { error: 'Please choose a different name.' };
  return { name, lc: key, plain: lc };
}

// Count one hit; true when the limit is passed. The connection's address is stored only scrambled, for one window.
async function limited(db, what, who) {
  const [max, win] = LIMITS[what], now = Date.now(), bucket = Math.floor(now / win);
  const k = what + ':' + who + ':' + bucket;
  // already over: say no without writing, so a flood can't use up the database's free daily writes
  const seen = await db.prepare('SELECT n FROM hits WHERE k = ?').bind(k).first();
  if (seen && seen.n > max) return true;
  const row = await db.prepare('INSERT INTO hits (k, n, exp) VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(k, (bucket + 1) * win).first();
  if (Math.random() < 0.02) await db.prepare('DELETE FROM hits WHERE exp < ?').bind(now).run();
  return !!row && row.n > max;
}
// First gate, before the database: Cloudflare's own counter (the RL binding), free and kept in memory.
// A flood is turned away here without a single database read or write. Without the binding, everything still works.
async function edgeLimited(env, key) {
  if (!env.RL || typeof env.RL.limit !== 'function') return false;
  try { return !(await env.RL.limit({ key })).success; } catch (e) { return false; }
}
async function connKey(env, request) {
  const ip = (request.headers && request.headers.get('cf-connecting-ip')) || 'none';
  return (await sha('runnel-rl|' + (env.RL_SALT || '') + '|' + ip)).slice(0, 20);
}
const AV_COUNT = 40;   // profile pictures in icons/av/ (Open Peeps, CC0)
const avOk = v => Number.isInteger(v) && v >= 0 && v < AV_COUNT;
function pidOf(uid) {   // short public player ID (same as app.js pidOf); can't be turned back into the private id
  const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; let h1 = 2166136261, h2 = 5381, out = ''; const u = 'pid|' + String(uid || '');
  for (let i = 0; i < u.length; i++) { h1 = Math.imul(h1 ^ u.charCodeAt(i), 16777619) >>> 0; h2 = (Math.imul(h2, 33) + u.charCodeAt(i)) >>> 0; }
  for (let k = 0; k < 4; k++) { out += A[h1 & 31]; h1 >>>= 5; } for (let k = 0; k < 4; k++) { out += A[h2 & 31]; h2 >>>= 5; }
  return out.slice(0, 4) + '-' + out.slice(4);
}
function avFor(uid) { let h = 2166136261; for (const c of String(uid)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return (h >>> 4) % AV_COUNT; }   // a player who never picked one
const UID_RE = /^[0-9a-f]{16}$/, TOKEN_RE = /^[0-9a-f]{32}$/;

let ready = false;
async function init(db) {
  if (ready) return;
  for (const q of SCHEMA) await db.prepare(q).run();
  await migrateNames(db);
  if (!(await db.prepare("SELECT 1 AS x FROM meta WHERE k = 'num1'").first())) {   // once: every player gets a number, oldest first, starting at 10
    try { await db.prepare('ALTER TABLE players ADD COLUMN num INTEGER').run(); } catch (e) { /* already there */ }
    const all = (await db.prepare('SELECT uid FROM players WHERE num IS NULL ORDER BY created, uid').all()).results || [];
    let next = ((await db.prepare('SELECT MAX(num) AS m FROM players').first()) || {}).m || 9;
    for (const r of all) await db.prepare('UPDATE players SET num = ? WHERE uid = ?').bind(++next, r.uid).run();
    try { await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS players_num ON players (num)').run(); } catch (e) { }
    await db.prepare("INSERT OR IGNORE INTO meta (k) VALUES ('num1')").run();
  }
  if (!(await db.prepare("SELECT 1 AS x FROM meta WHERE k = 'av1'").first())) {      // once: a picture for each player
    try { await db.prepare('ALTER TABLE players ADD COLUMN av INTEGER').run(); } catch (e) { /* already there */ }
    await db.prepare("INSERT OR IGNORE INTO meta (k) VALUES ('av1')").run();
  }
  ready = true;
}
// Once: store names saved before lookalikes counted as the same in the new form, oldest player first.
// If two old names now look the same, the newer one keeps its old form (nobody loses a name).
export async function migrateNames(db) {
  if (await db.prepare("SELECT 1 AS x FROM meta WHERE k = 'namekey1'").first()) return;
  const rows = (await db.prepare('SELECT uid, name FROM players WHERE name IS NOT NULL ORDER BY created, uid').all()).results || [];
  for (const r of rows) {
    const k = nameKey(r.name);
    try { await db.prepare('UPDATE players SET name_lc = ? WHERE uid = ? AND name_lc != ?').bind(k, r.uid, k).run(); } catch (e) { /* lookalike of an older name */ }
  }
  await db.prepare("INSERT OR IGNORE INTO meta (k) VALUES ('namekey1')").run();
}

// A player's phone makes its own id and secret key, so a resent first score can't make a second player.
// Returns the player, null when the phone sent no account or one we don't know yet, or 'wrong' for a bad key.
async function auth(db, uid, token) {
  if (!uid || !token) return null;
  const row = await db.prepare('SELECT uid, token_hash, name FROM players WHERE uid = ?').bind(String(uid)).first();
  if (!row) return null;
  if (!sameText(row.token_hash, await sha(String(token)))) return 'wrong';
  return row;
}
// Names saved before lookalikes counted as the same are stored plainly, so check both forms.
async function nameTaken(db, n, uid) {
  const an = numForAlias(n.name);
  if (an >= 0 && await db.prepare('SELECT 1 AS x FROM players WHERE num = ? AND uid != ?').bind(an, uid).first()) return true;   // someone's nickname
  return !!(await db.prepare('SELECT 1 AS x FROM players WHERE name_lc IN (?, ?) AND uid != ?').bind(n.lc, n.plain, uid).first());
}
const ownKeys = body => UID_RE.test(String(body.uid || '')) && TOKEN_RE.test(String(body.token || ''));
async function createPlayer(db, name, own) {
  const uid = own ? own.uid : randomHex(8), token = own ? own.token : randomHex(16);
  const n = cleanName(name);
  if (n.error) throw new Error(n.error);
  if (n.name && await nameTaken(db, n, uid)) throw new Error('That name is taken. Try another.');
  try {
    await db.prepare('INSERT INTO players (uid, token_hash, name, name_lc, created) VALUES (?, ?, ?, ?, ?)')
      .bind(uid, await sha(token), n.name, n.lc || null, Date.now()).run();
    for (let t = 0; t < 5; t++) {   // the next player number (unique index: a clash just tries the next one)
      try { await db.prepare('UPDATE players SET num = (SELECT COALESCE(MAX(num), 9) + 1 FROM players) WHERE uid = ? AND num IS NULL').bind(uid).run(); break; } catch (e) { }
    }
  } catch (e) {
    // the phone resent its first request: the player is already there, so carry on as them
    if (own) { const p = await auth(db, uid, token); if (p && p !== 'wrong') return { uid, token, name: p.name, again: true }; }
    throw new Error('That name is taken. Try another.');
  }
  return { uid, token, name: n.name };
}

const mapCache = {};
async function loadMap(env, request, date, diff) {
  const month = diff === 'w' ? 'weekly' : date.slice(0, 7);
  if (!mapCache[month]) {
    const res = await env.ASSETS.fetch(new URL('/maps/' + month + '.json', request.url));
    if (!res.ok) return null;
    mapCache[month] = await res.json();
  }
  const day = mapCache[month][date];
  if (diff === 'w') return day ? R.unpackMap(day) : null;
  return day && day[diff] ? R.unpackMap(day[diff]) : null;
}
function dateOk(date) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return false;
  const t = Date.parse(date + 'T00:00:00Z'), now = Date.now();
  // Local dates around the world run up to 14 hours ahead or 12 behind UTC; allow late submissions too.
  return t >= now - 3 * 864e5 && t <= now + 14 * 36e5;   // a day opens first at UTC+14
}

async function postScore(env, request, body) {
  const db = env.DB, diff = body.diff, date = String(body.date || '');
  if (!LEVELS.includes(diff)) return bad('Unknown level.');
  if (diff === 'w' ? !weekOk(date) : !dateOk(date)) return bad('That map is not open for scores.');
  const map = await loadMap(env, request, date, diff);
  if (!map) return bad('Map not found.', 404);
  // Water always starts at the map's spring; the score is how many flowers it reaches.
  const n = map.w * map.w, pour = map.spring;
  const stones = Array.isArray(body.stones) ? body.stones.map(Number) : [];
  const rocks = (map.heights.feat && map.heights.feat.rock) || [];
  if (stones.length > map.stoneMax || new Set(stones).size !== stones.length ||
      stones.some(s => !Number.isInteger(s) || s < 0 || s >= n || s === pour || rocks.includes(s))) return bad('Bad stones.');
  const count = R.wateredCount(R.simulate(map.heights, map.w, map.w, pour, stones), map.flowers);

  let player = await auth(db, body.uid, body.token), fresh = null;
  if (player === 'wrong') return bad('This device\u2019s leaderboard key no longer works.', 401);
  if (!player && PREV[diff]) return bad('Clear the earlier map first.', 409);
  if (!player) {
    if (await limited(db, 'newAcct', await connKey(env, request))) return bad(SLOW, 429);
    const own = ownKeys(body) ? { uid: String(body.uid), token: String(body.token) } : null;
    fresh = await createPlayer(db, null, own); player = { uid: fresh.uid, name: fresh.name || null };
    if (own) fresh = null;   // the phone already knows its own id and key
  } else if (await limited(db, 'player', player.uid)) return bad(SLOW, 429);
  const used = await db.prepare('SELECT n FROM gtries WHERE date = ? AND diff = ? AND uid = ?').bind(date, diff, player.uid).first();
  // A resent try (the phone never got our answer) is already counted: answer again without using another try.
  const t = Number.isInteger(body.t) && body.t > 0 ? body.t : 0;
  let resend = false;
  if (t && used && used.n >= t) {
    // the try is counted; answer again, unless its score never got saved (then save it now, still without using a try)
    const saved = await db.prepare('SELECT 1 AS x FROM gscores WHERE date = ? AND diff = ? AND uid = ?').bind(date, diff, player.uid).first();
    if (saved) return json({ ok: true, repeat: true });
    resend = true;
  }
  if (!resend && used && used.n >= triesOf(diff, date)) return bad('No tries left on this map today.', 409);
  if (PREV[diff]) {
    const prevMap = await loadMap(env, request, date, PREV[diff]);
    // the earlier map must be finished: every fire out, or all its tries used (a lost map still opens the next)
    const prev = await db.prepare('SELECT count FROM gscores WHERE date = ? AND diff = ? AND uid = ?').bind(date, PREV[diff], player.uid).first();
    const prevTries = await db.prepare('SELECT n FROM gtries WHERE date = ? AND diff = ? AND uid = ?').bind(date, PREV[diff], player.uid).first();
    const done = (prev && prevMap && prev.count >= prevMap.par) || (prevTries && prevTries.n >= triesOf(PREV[diff], date));
    if (!done) return bad('Clear the earlier map first.', 409);
  }
  // one atomic step: count this try only if a try is left (two taps at once can't sneak past the limit)
  if (!resend) {
    // with a try number, count it only if that try isn't counted yet, so two copies sent at once use one try
    const took = await db.prepare('INSERT INTO gtries (date, diff, uid, n) VALUES (?, ?, ?, 1) ON CONFLICT (date, diff, uid) DO UPDATE SET n = n + 1 WHERE n < ? AND (? = 0 OR n < ?) RETURNING n')
      .bind(date, diff, player.uid, triesOf(diff, date), t, t).first();
    if (!took) {
      const now = await db.prepare('SELECT n FROM gtries WHERE date = ? AND diff = ? AND uid = ?').bind(date, diff, player.uid).first();
      if (t && now && now.n >= t && now.n <= triesOf(diff, date)) return json({ ok: true, repeat: true });
      return bad('No tries left on this map today.', 409);
    }
  }
  await db.prepare(
    'INSERT INTO gscores (date, diff, uid, count, pour, stones, ts) VALUES (?, ?, ?, ?, ?, ?, ?) ' +
    'ON CONFLICT (date, diff, uid) DO UPDATE SET count = excluded.count, pour = excluded.pour, stones = excluded.stones, ts = excluded.ts ' +
    'WHERE excluded.count > gscores.count'
  ).bind(date, diff, player.uid, count, pour, JSON.stringify(stones), Date.now()).run();
  forgetDay(date);
  const out = { ok: true, count, par: map.par };
  if (fresh) { out.uid = fresh.uid; out.token = fresh.token; }
  return json(out);
}

async function getBoard(env, url) {
  const db = env.DB, diff = url.searchParams.get('diff'), date = url.searchParams.get('date') || '';
  if (diff === 't' && date === 'all') return getAllTime(db, url.searchParams.get('uid'));
  if (!['b', 'i', 'p', 't', 'w'].includes(diff) || !/^\d{4}-\d\d-\d\d$/.test(date)) return bad('Bad request.');
  if (diff === 't') return getTotal(db, date, url.searchParams.get('uid'));
  const { rows, total } = await remember('day:' + date + ':' + diff, 15e3, async () => ({
    rows: (await db.prepare(
      'SELECT s.uid, p.name, p.av, p.num, s.count, s.pour, s.stones, COALESCE(t.n, 0) AS tries FROM gscores s JOIN players p ON p.uid = s.uid ' +
      'LEFT JOIN gtries t ON t.date = s.date AND t.diff = s.diff AND t.uid = s.uid ' +
      'WHERE s.date = ? AND s.diff = ? ORDER BY s.count DESC, tries ASC, s.ts ASC LIMIT 50'
    ).bind(date, diff).all()).results || [],
    total: (await db.prepare('SELECT COUNT(*) AS n FROM gscores WHERE date = ? AND diff = ?').bind(date, diff).first()).n
  }));
  let me = null;
  const uid = url.searchParams.get('uid');
  if (uid) {
    const mine = await db.prepare('SELECT s.count, COALESCE(t.n, 0) AS tries FROM gscores s LEFT JOIN gtries t ON t.date = s.date AND t.diff = s.diff AND t.uid = s.uid WHERE s.date = ? AND s.diff = ? AND s.uid = ?').bind(date, diff, uid).first();
    if (mine) {
      // same order as the list: most fires first, then fewest tries
      const cmp = 'SELECT COUNT(*) AS n FROM gscores s LEFT JOIN gtries t ON t.date = s.date AND t.diff = s.diff AND t.uid = s.uid WHERE s.date = ? AND s.diff = ? AND ';
      const ahead = (await db.prepare(cmp + '(s.count > ? OR (s.count = ? AND COALESCE(t.n, 0) < ?))').bind(date, diff, mine.count, mine.count, mine.tries).first()).n;
      const below = (await db.prepare(cmp + '(s.count < ? OR (s.count = ? AND COALESCE(t.n, 0) > ?))').bind(date, diff, mine.count, mine.count, mine.tries).first()).n;
      me = { rank: ahead + 1, count: mine.count, tries: mine.tries, below };
    }
  }
  // Other players' stones are the answer, so they are only sent once you have finished this map (or the day is long past).
  let reveal = Date.parse(date + 'T00:00:00Z') < Date.now() - (diff === 'w' ? 9 : 2) * 864e5;   // a weekly map stays secret until its week is over
  if (!reveal && me) {
    const map = await loadMap(env, { url: url.href }, date, diff);
    reveal = me.tries >= triesOf(diff, date) || !!(map && me.count >= map.par);   // finished = every fire out, or out of tries (a lost map shows its answer too)
    if (reveal) {   // ...and only for a real player: a throwaway account made today can't burn its tries to peek at the answers
      const past = await env.DB.prepare('SELECT COUNT(DISTINCT date) AS n FROM gscores WHERE uid = ? AND date < ?').bind(uid, date).first();
      reveal = !!(past && past.n >= 3);
    }
  }
  return json({
    ok: true, date, diff, total, me, num: await numOf(db, uid),
    top: rows.map((r, i) => ({ rank: rows.findIndex(x => x.count === r.count && x.tries === r.tries) + 1, name: r.name || null, alias: r.name ? null : aliasFor(r.uid, r.num), av: avOk(r.av) ? r.av : avFor(r.uid), pid: r.num || null, me: r.uid === uid, count: r.count, tries: r.tries, pour: reveal ? r.pour : null, stones: reveal ? JSON.parse(r.stones) : null }))
  });
}

/* All time: every fire each player has put out, over every day; ties go to fewer tries */
async function getAllTime(db, uid) {
  const q = "SELECT s.uid, SUM(s.count) AS c, COUNT(DISTINCT s.date) AS days, (SELECT COALESCE(SUM(t.n), 0) FROM gtries t WHERE t.uid = s.uid AND t.diff != 'w') AS n FROM gscores s WHERE s.diff != 'w' GROUP BY s.uid";
  const all = await remember('all', 60e3, async () => ((await db.prepare(q).all()).results || []).sort((a, b) => b.c - a.c || a.n - b.n));   // reads every score: once a minute at most
  const better = (x, m) => x.c > m.c || (x.c === m.c && x.n < m.n);
  const top = all.slice(0, 50), ids = top.map(r => r.uid);
  const people = {};
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50), rows = (await db.prepare('SELECT uid, name, av, num FROM players WHERE uid IN (' + part.map(() => '?').join(',') + ')').bind(...part).all()).results || [];
    rows.forEach(r => { people[r.uid] = r; });
  }
  let me = null; const mine = uid && all.find(x => x.uid === uid);
  if (mine) me = { rank: all.filter(x => better(x, mine)).length + 1, count: mine.c, tries: mine.n, below: all.filter(x => better(mine, x)).length };
  return json({ ok: true, date: 'all', diff: 't', total: all.length, me, num: await numOf(db, uid),
    top: top.map(r => { const p = people[r.uid] || {}; return { rank: top.findIndex(x => x.c === r.c && x.n === r.n) + 1, name: p.name || null, alias: p.name ? null : aliasFor(r.uid, p.num), av: avOk(p.av) ? p.av : avFor(r.uid), pid: p.num || null, me: r.uid === uid, count: r.c, days: r.days, tries: r.n }; }) });
}

/* The daily trail: each player's best rivers on all three maps added up */
async function getTotal(db, date, uid) {
  const rows = await remember('tot:' + date, 15e3, async () => (await db.prepare(
    'SELECT s.uid, p.name, p.av, p.num, SUM(s.count) AS count, COUNT(*) AS maps, MAX(s.ts) AS ts, ' +
    "(SELECT COALESCE(SUM(t.n), 0) FROM gtries t WHERE t.date = s.date AND t.uid = s.uid AND t.diff != 'w') AS tries " +
    "FROM gscores s JOIN players p ON p.uid = s.uid WHERE s.date = ? AND s.diff != 'w' GROUP BY s.uid ORDER BY count DESC, tries ASC, ts ASC LIMIT 50"
  ).bind(date).all()).results || []);
  // everyone's total, so your rank uses the same order as the board: flowers, then fewest tries
  const all = await remember('totall:' + date, 15e3, async () => (await db.prepare(
    "SELECT s.uid, SUM(s.count) AS c, (SELECT COALESCE(SUM(t.n), 0) FROM gtries t WHERE t.date = s.date AND t.uid = s.uid AND t.diff != 'w') AS n " +
    "FROM gscores s WHERE s.date = ? AND s.diff != 'w' GROUP BY s.uid").bind(date).all()).results || []);
  const better = (x, m) => x.c > m.c || (x.c === m.c && x.n < m.n);
  let me = null;
  const mine = uid && all.find(x => x.uid === uid);
  if (mine) me = { rank: all.filter(x => better(x, mine)).length + 1, count: mine.c, tries: mine.n, below: all.filter(x => better(mine, x)).length };
  return json({
    ok: true, date, diff: 't', total: all.length, me, num: await numOf(db, uid),
    top: rows.map(r => ({ rank: rows.findIndex(x => x.count === r.count && x.tries === r.tries) + 1, name: r.name || null, alias: r.name ? null : aliasFor(r.uid, r.num), av: avOk(r.av) ? r.av : avFor(r.uid), pid: r.num || null, me: r.uid === uid, count: r.count, maps: r.maps, tries: r.tries }))
  });
}

async function postName(env, request, body) {
  const db = env.DB, n = cleanName(body.name);
  if (n.error) return bad(n.error);
  const player = await auth(db, body.uid, body.token);
  if (player === 'wrong') return bad('This device\u2019s leaderboard key no longer works.', 401);
  if (!player) {
    if (await limited(db, 'newAcct', await connKey(env, request))) return bad(SLOW, 429);
    const own = ownKeys(body) ? { uid: String(body.uid), token: String(body.token) } : null;
    try {
      const p = await createPlayer(db, body.name, own);
      if (!p.again) {
        if (avOk(body.av)) await db.prepare('UPDATE players SET av = ? WHERE uid = ?').bind(body.av, p.uid).run();
        const nr = await db.prepare('SELECT num FROM players WHERE uid = ?').bind(p.uid).first();
        return json({ ok: true, uid: p.uid, token: p.token, name: p.name, av: avOk(body.av) ? body.av : avFor(p.uid), num: nr && nr.num });
      }
      // a resend of the very first request with a name: save the name now
      return await postName(env, request, body);
    }
    catch (e) { return bad(e.message); }
  }
  if (await limited(db, 'rename', player.uid) || await limited(db, 'player', player.uid)) return bad(SLOW, 429);
  if (n.name && await nameTaken(db, n, player.uid)) return bad('That name is taken. Try another.');
  try { await db.prepare('UPDATE players SET name = ?, name_lc = ? WHERE uid = ?').bind(n.name, n.lc || null, player.uid).run(); }
  catch (e) { return bad('That name is taken. Try another.'); }
  if (avOk(body.av)) await db.prepare('UPDATE players SET av = ? WHERE uid = ?').bind(body.av, player.uid).run();
  const nr = await db.prepare('SELECT num FROM players WHERE uid = ?').bind(player.uid).first();
  return json({ ok: true, uid: player.uid, name: n.name, av: avOk(body.av) ? body.av : avFor(player.uid), num: nr && nr.num });
}

// Make a one-time ticket for this player (replaces any older one). Valid for 24 hours.
async function postTransfer(env, request, body) {
  const db = env.DB, player = await auth(db, body.uid, body.token);
  if (!player) return bad('Unknown player.', 401);
  if (player === 'wrong') return bad('This device\u2019s leaderboard key no longer works.', 401);
  if (await limited(db, 'player', player.uid)) return bad(SLOW, 429);
  const code = randomHex(12);
  await db.prepare('DELETE FROM transfers WHERE uid = ? OR exp < ?').bind(player.uid, Date.now() - TRANSFER_MS).run();
  await db.prepare('INSERT INTO transfers (code_hash, uid, exp) VALUES (?, ?, ?)').bind(await sha(code), player.uid, Date.now() + TRANSFER_MS).run();
  return json({ ok: true, code, exp: Date.now() + TRANSFER_MS });
}
// Use a ticket once. The new phone picks its next key itself (body.next), so a lost reply can be retried with the same key.
async function postClaim(env, request, body) {
  const db = env.DB, code = String(body.code || ''), next = String(body.next || '');
  if (!CODE_RE.test(code) || !NEXT_RE.test(next)) return bad('That code is not valid.');
  if (await limited(db, 'newAcct', await connKey(env, request))) return bad(SLOW, 429);
  const ch = await sha(code), nh = await sha(next);
  let row = await db.prepare('UPDATE transfers SET next_hash = ? WHERE code_hash = ? AND next_hash IS NULL AND exp >= ? RETURNING uid').bind(nh, ch, Date.now()).first();
  if (row) await db.prepare('UPDATE players SET token_hash = ? WHERE uid = ?').bind(nh, row.uid).run();
  else row = await db.prepare('SELECT uid FROM transfers WHERE code_hash = ? AND next_hash = ?').bind(ch, nh).first();   // the same phone retrying
  if (!row) return bad('That code was already used or has expired.', 410);
  const p = await db.prepare('SELECT name FROM players WHERE uid = ?').bind(row.uid).first();
  return json({ ok: true, uid: row.uid, name: p ? p.name : null });
}
// Swap this phone's key for a new one (done once per phone, so keys inside old backup codes stop working).
async function postRotate(env, request, body) {
  const db = env.DB, player = await auth(db, body.uid, body.token);
  if (!player) return json({ ok: true, fresh: true });   // not on the leaderboard yet: nothing to protect
  if (player === 'wrong' && body.next && NEXT_RE.test(String(body.next))) { const again = await auth(db, body.uid, body.next); if (again && again !== 'wrong') return json({ ok: true, uid: again.uid }); }   // already swapped: the reply was lost
  if (player === 'wrong') return bad('This device\u2019s leaderboard key no longer works.', 401);
  if (await limited(db, 'player', player.uid)) return bad(SLOW, 429);
  const next = String(body.next || '');
  if (!NEXT_RE.test(next)) return bad('Bad key.');
  await db.prepare('UPDATE players SET token_hash = ? WHERE uid = ?').bind(await sha(next), player.uid).run();   // the phone chose and saved this key before asking
  await db.prepare('DELETE FROM transfers WHERE uid = ?').bind(player.uid).run();
  return json({ ok: true, uid: player.uid });
}

// Delete this player from the server: name, picture, number, every score and try, and any move-to-phone ticket.
// Only the phone holding the player's key can do it. The phone keeps its own progress.
async function postForget(env, request, body) {
  const db = env.DB, player = await auth(db, body.uid, body.token);
  if (!player) return json({ ok: true, gone: true });   // nothing on the server for this phone
  if (player === 'wrong') return bad('This device\u2019s leaderboard key no longer works.', 401);
  await db.prepare('DELETE FROM pushsubs WHERE uid = ?').bind(player.uid).run();
  for (const t of ['gscores', 'gtries', 'transfers', 'players']) await db.prepare('DELETE FROM ' + t + ' WHERE uid = ?').bind(player.uid).run();
  memo.clear();   // a deleted player leaves every list straight away
  return json({ ok: true, gone: true });
}

/* Friends: the same lists, only for the players you added (by player number) and you. Up to 50 friends. */
async function getFriends(env, url) {
  const db = env.DB, diff = url.searchParams.get('diff'), date = url.searchParams.get('date') || '', uid = url.searchParams.get('uid') || '';
  const nums = [...new Set(String(url.searchParams.get('nums') || '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 50);
  if (!['b', 'i', 'p', 't', 'w'].includes(diff) || !(date === 'all' || /^\d{4}-\d\d-\d\d$/.test(date)) || (date === 'all' && diff !== 't')) return bad('Bad request.');
  const who = '(p.num IN (' + (nums.length ? nums.map(() => '?').join(',') : 'NULL') + ') OR p.uid = ?)', args = [...nums, uid];
  let rows;
  if (diff === 't') {
    const when = date === 'all' ? '' : 's.date = ? AND ';
    rows = (await db.prepare(
      "SELECT s.uid, p.name, p.av, p.num, SUM(s.count) AS count, COUNT(DISTINCT s.date) AS days, (SELECT COALESCE(SUM(t.n), 0) FROM gtries t WHERE t.uid = s.uid AND t.diff != 'w'" + (date === 'all' ? '' : ' AND t.date = s.date') + ") AS tries " +
      "FROM gscores s JOIN players p ON p.uid = s.uid WHERE " + when + "s.diff != 'w' AND " + who + ' GROUP BY s.uid ORDER BY count DESC, tries ASC LIMIT 60'
    ).bind(...(date === 'all' ? [] : [date]), ...args).all()).results || [];
  } else {
    rows = (await db.prepare(
      'SELECT s.uid, p.name, p.av, p.num, s.count, COALESCE(t.n, 0) AS tries FROM gscores s JOIN players p ON p.uid = s.uid ' +
      'LEFT JOIN gtries t ON t.date = s.date AND t.diff = s.diff AND t.uid = s.uid WHERE s.date = ? AND s.diff = ? AND ' + who + ' ORDER BY s.count DESC, tries ASC, s.ts ASC LIMIT 60'
    ).bind(date, diff, ...args).all()).results || [];
  }
  // friends who haven't played this one still show, at the bottom, so you can see who's missing
  const seen = new Set(rows.map(r => r.num)), idle = nums.filter(n => !seen.has(n));
  const quiet = idle.length ? ((await db.prepare('SELECT num, name, av, uid FROM players WHERE num IN (' + idle.map(() => '?').join(',') + ')').bind(...idle).all()).results || []) : [];
  const top = rows.map(r => ({ rank: rows.findIndex(x => x.count === r.count && x.tries === r.tries) + 1, name: r.name || null, alias: r.name ? null : aliasFor(r.uid, r.num), av: avOk(r.av) ? r.av : avFor(r.uid), pid: r.num || null, me: r.uid === uid, count: r.count, tries: r.tries, days: r.days }))
    .concat(quiet.map(r => ({ rank: null, idle: true, name: r.name || null, alias: r.name ? null : aliasFor(r.uid, r.num), av: avOk(r.av) ? r.av : avFor(r.uid), pid: r.num, me: false, count: 0, tries: 0 })));
  const missing = nums.filter(n => !seen.has(n) && !quiet.some(q => q.num === n));
  return json({ ok: true, date, diff, total: rows.length, top, missing, num: await numOf(db, uid) });
}

/* ---------- Daily reminders (Web Push, no message body: the phone's app writes the words) ---------- */
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]*push\.apple\.com|[a-z0-9.-]*\.notify\.windows\.com)\//;
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uText = t => b64u(new TextEncoder().encode(t));
async function vapidKeys(db) {   // made once by the server itself and kept in the database; the private half never leaves it
  const row = await db.prepare("SELECT v FROM keystore WHERE k = 'vapid'").first();
  if (row) return JSON.parse(row.v);
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const keys = { priv: await crypto.subtle.exportKey('jwk', pair.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)) };
  await db.prepare("INSERT OR IGNORE INTO keystore (k, v) VALUES ('vapid', ?)").bind(JSON.stringify(keys)).run();
  return JSON.parse((await db.prepare("SELECT v FROM keystore WHERE k = 'vapid'").first()).v);   // if two made one at once, everyone uses the one saved first
}
function tzOk(tz) { try { if (typeof tz !== 'string' || tz.length > 64) return false; new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch (e) { return false; } }
async function postPush(env, request, body) {
  const db = env.DB, sub = body.sub || {}, endpoint = String(sub.endpoint || ''), keys = sub.keys || {};
  if (body.off) { if (endpoint) await db.prepare('DELETE FROM pushsubs WHERE endpoint = ?').bind(endpoint).run(); return json({ ok: true, off: true }); }
  if (!PUSH_HOSTS.test(endpoint) || endpoint.length > 600) return bad('That reminder address isn’t supported.');   // only real push services: the server never calls any other address
  const p256dh = String(keys.p256dh || ''), authKey = String(keys.auth || '');
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(p256dh) || !/^[A-Za-z0-9_-]{8,64}$/.test(authKey)) return bad('Bad reminder keys.');
  const hh = Number(body.hh), mm = Number(body.mm), tz = String(body.tz || '');
  if (!Number.isInteger(hh) || hh < 0 || hh > 23 || ![0, 15, 30, 45].includes(mm) || !tzOk(tz)) return bad('Bad reminder time.');
  let uid = null;
  const player = await auth(db, body.uid, body.token);
  if (player && player !== 'wrong') uid = player.uid;   // linked, so a day you already played sends nothing
  const n = (await db.prepare('SELECT COUNT(*) AS n FROM pushsubs').first()).n;
  if (n > 200000) return bad('Reminders are full right now. Try again later.', 503);
  await db.prepare('INSERT INTO pushsubs (endpoint, p256dh, auth, uid, tz, hh, mm, last, created) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?) ' +
    'ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, uid = excluded.uid, tz = excluded.tz, hh = excluded.hh, mm = excluded.mm')
    .bind(endpoint, p256dh, authKey, uid, tz, hh, mm, Date.now()).run();
  return json({ ok: true });
}
async function vapidHeader(keys, endpoint) {
  const aud = new URL(endpoint).origin, now = Math.floor(Date.now() / 1000);
  const head = b64uText(JSON.stringify({ typ: 'JWT', alg: 'ES256' })), body = b64uText(JSON.stringify({ aud, exp: now + 12 * 3600, sub: 'https://runnel.ryqeun.workers.dev/' }));
  const key = await crypto.subtle.importKey('jwk', keys.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head + '.' + body));
  return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + keys.pub;
}
// Runs every 15 minutes (the Worker's cron). Each phone gets one nudge a day, at its own local time, and none if it already played.
export async function sendReminders(env, fetcher = fetch) {
  const db = env.DB; if (!db) return { sent: 0 };
  await init(db);
  const subs = (await db.prepare('SELECT endpoint, uid, tz, hh, mm, last FROM pushsubs').all()).results || [];
  if (!subs.length) return { sent: 0 };
  const keys = await vapidKeys(db), now = new Date(), fmt = {};
  let sent = 0;
  for (const s of subs) {
    let parts;
    try {
      fmt[s.tz] = fmt[s.tz] || new Intl.DateTimeFormat('en-CA', { timeZone: s.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      parts = Object.fromEntries(fmt[s.tz].formatToParts(now).map(p => [p.type, p.value]));
    } catch (e) { continue; }
    const today = parts.year + '-' + parts.month + '-' + parts.day, mins = +parts.hour * 60 + +parts.minute, at = s.hh * 60 + s.mm;
    if (s.last === today || mins < at || mins >= at + 60) continue;   // its time (or within the hour after, in case a run was missed), once a day
    await db.prepare('UPDATE pushsubs SET last = ? WHERE endpoint = ?').bind(today, s.endpoint).run();
    if (s.uid && await db.prepare("SELECT 1 AS x FROM gscores WHERE uid = ? AND date = ? AND diff != 'w'").bind(s.uid, today).first()) continue;   // already played today
    try {
      const res = await fetcher(s.endpoint, { method: 'POST', headers: { TTL: '43200', Urgency: 'normal', Authorization: await vapidHeader(keys, s.endpoint), 'Content-Length': '0' } });
      if (res.status === 404 || res.status === 410) await db.prepare('DELETE FROM pushsubs WHERE endpoint = ?').bind(s.endpoint).run();   // the phone turned it off or uninstalled
      else if (res.ok) sent++;
    } catch (e) { }
  }
  return { sent };
}

export async function onRequest(context) {
  const { request, env } = context, url = new URL(request.url);
  if (!env.DB) return bad('Leaderboard is not set up yet.', 503);
  try {
    if (await edgeLimited(env, await connKey(env, request))) return bad(SLOW, 429);
    await init(env.DB);
    const route = url.pathname.replace(/^\/api\/?/, '');
    if (request.method === 'GET' && route === 'board') return await getBoard(env, url);
    if (request.method === 'GET' && route === 'friends') return await getFriends(env, url);
    if (request.method === 'GET' && route === 'push/key') return json({ ok: true, key: (await vapidKeys(env.DB)).pub });
    if (request.method === 'POST') {
      // Only the game itself may post: a JSON body (a plain web form or another site can't send one without our permission)
      // and, when the browser says where the request came from, it must be this site.
      if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return bad('Bad request.', 415);
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return bad('Not allowed.', 403);
      const text = await request.text();
      if (text.length > 2000) return bad('Too large.', 413);
      let body;
      try { body = JSON.parse(text || '{}'); } catch (e) { return bad('Bad JSON.'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('Bad request.');
      if (!['score', 'name', 'transfer', 'claim', 'rotate', 'check', 'forget', 'push'].includes(route)) return bad('Not found.', 404);
      if (await limited(env.DB, 'ip', await connKey(env, request))) return bad(SLOW, 429);
      if (route === 'score') return await postScore(env, request, body);
      if (route === 'transfer') return await postTransfer(env, request, body);
      if (route === 'claim') return await postClaim(env, request, body);
      if (route === 'rotate') return await postRotate(env, request, body);
      if (route === 'forget') return await postForget(env, request, body);
      if (route === 'push') return await postPush(env, request, body);
      if (route === 'check') {   // is this phone's key still the player's? (it stops working after the name moves to another phone)
        const pl = await auth(env.DB, body.uid, body.token);
        return pl && pl !== 'wrong' ? json({ ok: true }) : pl === 'wrong' ? bad('This device\u2019s leaderboard key no longer works.', 401) : json({ ok: true, fresh: true });
      }
      return await postName(env, request, body);
    }
    if (request.method !== 'GET' && request.method !== 'POST') return bad('Not allowed.', 405);
    return bad('Not found.', 404);
  } catch (e) {
    return bad('Something went wrong.', 500);
  }
}

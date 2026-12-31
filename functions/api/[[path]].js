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
  // each player's tries, found by player: used when a player deletes their data and by the one-time all-time fill
  'CREATE INDEX IF NOT EXISTS gtries_uid ON gtries (uid, diff, n)',
  // each player's all-time sums over the daily maps (weekly kept out), kept up to date as scores and tries come in,
  // so the all-time list reads one row per player instead of adding up every score ever sent
  'CREATE TABLE IF NOT EXISTS gtotals (uid TEXT PRIMARY KEY, c INTEGER NOT NULL, days INTEGER NOT NULL, n INTEGER NOT NULL)',
  // spam limits: a counter per connection or player per time window, deleted soon after the window ends
  'CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)',
  // one-time jobs already done
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY)',
  // one-time tickets that move a leaderboard player to another phone (a backup code carries one, never the secret key)
  'CREATE TABLE IF NOT EXISTS transfers (code_hash TEXT PRIMARY KEY, uid TEXT NOT NULL, exp INTEGER NOT NULL, next_hash TEXT)',
  // players who deleted their data (build 123): only a scrambled copy of the id, so a late score or name sent with the
  // old id can't quietly bring the player back. Nothing else about them is kept.
  'CREATE TABLE IF NOT EXISTS gone (uid_hash TEXT PRIMARY KEY, ts INTEGER NOT NULL)'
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
const SLOW = 'That was a lot in a short time. Wait a few minutes, then try again.';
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
// Names nobody may pick. ANY words are blocked anywhere in the name, even hidden inside other letters or split up
// ("f.u.c.k", "Ph uck"); START words only where a word starts or ends, because they hide inside harmless names ("twat" in
// "Atwater", "kike" in "Cicero", "fuk" in "Tofuku"), though "fuck" spelled out with its ck still counts anywhere
// ("dafuck"); WHOLE words only as a whole word or the whole name, because they hide inside harmless ones ("ass" in
// "glass", "cock" in "peacock", "rape" in "grapes"). All are matched after the name is normalised (normForms), with
// any letter allowed to repeat ("fuuuck"). SAFE words are taken out first, so a town or a name that only happens to
// contain a bad word ("Scunthorpe", "Penistone", "therapist", "Cook") still works.
const BLOCK_ANY = [
  // swearing and sexual words
  'fcuk', 'fxck', 'fuxk', 'motherf', 'shit', 'bitch', 'bytch', 'cunt', 'wank', 'whore', 'slut', 'pussy', 'dildo', 'porn', 'penis', 'vagina',
  'biatch', 'biotch', 'cocksuck', 'dickhead', 'asshole', 'arsehole', 'dumbass', 'jackass', 'fatass', 'asshat', 'jizz', 'cumshot', 'blowjob', 'handjob',
  'rimjob', 'milf', 'hentai', 'orgasm', 'masturbat', 'bollock', 'clit', 'pedo', 'paedo', 'incest', 'bestial', 'molest', 'bukkake', 'fckyou',
  // slurs
  'nigg', 'nigga', 'nibba', 'faggot', 'gook', 'wetback', 'raghead', 'towelhead', 'tranny', 'retard', 'beaner', 'chingchong', 'golliwog',
  // hate figures, groups and slogans
  'hitler', 'himmler', 'goebbels', 'mengele', 'eichmann', 'heydrich', 'mussolini', 'polpot', 'binladen', 'alqaeda', 'neonazi', 'nazism',
  'kkk', 'kukluxklan', 'siegheil', 'whitepow', 'whitepride', 'holocaust', 'auschwitz', 'genocide'
];
const BLOCK_START = ['fuck', 'twat', 'kike'];
const BLOCK_WHOLE = ['ass', 'arse', 'anal', 'anus', 'dick', 'tit', 'tits', 'boob', 'boobs', 'cum', 'sex', 'sexy', 'nude', 'horny',
  'xxx', 'semen', 'fck', 'stfu', 'rape', 'raped', 'rapist', 'fag', 'negro', 'coon', 'chink', 'paki', 'dyke', 'spaz', 'homo',
  'jap', 'sambo', 'nazi', 'heil', 'kys'];
const BLOCK_BARE = ['cock', 'spic'];   // WHOLE words that take only a plain -s ("Cocks"), never -es or -y, so "Spikes", "Spiky" and "Kooky" pass
const BLOCK_SAFE = ['scunthorpe', 'penistone', 'therapist', 'snigger', 'niggle', 'shitake', 'shiitake', 'matsushita', 'swank',
  'retardant', 'torpedo', 'speedo', 'pedometer', 'clitheroe', 'cocktail', 'hitchcock', 'cook', 'cookie', 'kooky', 'kicker',
  'cicero', 'spike', 'spiky', 'saltwater', 'atwater', 'fukuoka', 'fukuda', 'fukushima', 'fukuyama', 'fukui', 'kunta'];
// The forms a name is checked in: lower case, digits read as the letters they stand for (1 as i and as l, and an l that
// looks like a capital I as i), and sounds that spell the same word (ph = f, ck, c and q = k, v = u). Separators go.
// The l-as-i form is only used for ANY words: for short WHOLE words it would turn "Tilt" into "tiit".
export function normForms(text, lookalikes = true) {
  const lc = String(text).toLowerCase(), out = new Set();
  const lead = { 0: 'o', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };
  for (const [one, ell] of lookalikes ? [['i', 'l'], ['l', 'l'], ['i', 'i']] : [['i', 'l'], ['l', 'l']]) {
    let t = lc.replace(/[0-9]/g, d => d === '1' ? one : lead[d] || '').replace(/l/g, ell);
    t = t.replace(/[^a-z]/g, '').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/[cq]/g, 'k').replace(/v/g, 'u');
    out.add(t);
  }
  return [...out];
}
const normWord = w => normForms(w)[0];
// "fuck" -> f+u+k+ ; a WHOLE word may also end in -s, -es, -z, -y or -ies ("chinky", "boobies"). A doubled letter must stay doubled ("ass" -> a+s{2,}), so "as" or "Niger" are not "ass" or "nigger".
const repPattern = w => normWord(w).replace(/(.)\1*/g, run => run.length > 1 ? run[0] + '{' + run.length + ',}' : run[0] + '+');
const ANY_RE = new RegExp(BLOCK_ANY.map(repPattern).join('|'));
const ANY_START_RE = new RegExp('^(?:' + BLOCK_ANY.concat(BLOCK_START).map(repPattern).join('|') + ')');
const WHOLE_RE = new RegExp('^(?:' + BLOCK_WHOLE.map(repPattern).join('|') + ')(?:e?s|z|y|ies)?$|^(?:' + BLOCK_BARE.map(repPattern).join('|') + ')s?$');
const START_END_RE = new RegExp('(?:' + BLOCK_START.map(repPattern).join('|') + ')s?$');   // ...or where one ends ("Bigtwat")
const FUCK_RE = /(?:f|ph)+[uv]+c+k+/;   // spelled out with its ck, it counts anywhere in a word ("dafuck", "x_fuck_x")
const SAFE_RE = new RegExp([...new Set(BLOCK_SAFE.flatMap(w => normForms(w)))].join('|'), 'g');
// An ANY word counts anywhere inside one word ("Xshitx"), but across words only when it starts where a word starts
// ("f.u.c.k", "Ph uck", "big shi t"): "Gus Hitman" and "Bass Hit" only happen to spell one across the gap.
// A WHOLE word must fill one word, or a run of words exactly ("a s s").
export function nameBlocked(name) {
  const lc = String(name).toLowerCase();
  if (/1\W*4\W*8\W*8/.test(lc)) return true;   // a neo-Nazi number
  const words = lc.split(/[^a-z0-9]+/).filter(Boolean), runs = [];
  for (let i = 0; i < words.length; i++) for (let j = i + 2; j <= words.length; j++) runs.push(words.slice(i, j).join(''));
  const clean = f => f.replace(SAFE_RE, '');   // one pass, so a safe word can't hide a bad one around it
  if (words.some(w => FUCK_RE.test(w.replace(/[0-9]/g, '')))) return true;
  if (words.some(w => normForms(w).some(f => ANY_RE.test(clean(f)) || ANY_START_RE.test(clean(f)) || START_END_RE.test(clean(f))))) return true;
  if (runs.some(r => normForms(r).some(f => ANY_START_RE.test(clean(f))))) return true;
  return words.concat(runs).some(w => normForms(w, false).some(f => WHOLE_RE.test(clean(f))));
}
// Run statements as one all-or-nothing step and give back the last one's first row (D1's batch answers each statement's rows).
async function lastRow(db, list) {
  const res = await db.batch(list), last = res && res[res.length - 1];
  return (last && last.results && last.results[0]) || null;
}
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin', 'referrer-policy': 'no-referrer' }
});
// Leaderboard lists are the same for everyone for a few seconds, so they're kept briefly in memory instead of being read
// from the database on every request: a flood of board requests can't use up D1's free daily reads. A new score clears its day.
// Only real map days can be asked for (getBoard checks the date), and a full cache drops its oldest list one at a time,
// so a flood of different dates can never empty it. The all-time list has a place of its own outside it.
const memo = new Map(), MEMO_MAX = 300;
let allMemo = null;
async function remember(key, ms, make) {
  const hit = memo.get(key), now = Date.now();
  if (hit && hit.exp > now) return hit.v;
  const v = await make();
  memo.delete(key);   // stored again below as the newest
  while (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value);
  memo.set(key, { v, exp: now + ms });
  return v;
}
async function rememberAll(make) {
  const now = Date.now();
  if (allMemo && allMemo.exp > now) return allMemo.v;
  const v = await make();
  allMemo = { v, exp: now + ALL_MS };
  return v;
}
const forgetAll = () => { memo.clear(); allMemo = null; };
// A new score clears its own day's lists. The all-time list is not cleared (re-reading every score after each new one would
// use up D1's free reads): it simply lives ALL_MS, so it is at most a few minutes behind. A rename, a new picture and a
// delete do clear it (forgetAll), on the server copy that took the request; other copies catch up within ALL_MS.
const forgetDay = date => { for (const k of memo.keys()) if (k.includes(date)) memo.delete(k); };
const ALL_MS = 3 * 6e4;
// Leaderboard days that exist: from puzzle #1 (core.js EPOCH) to tomorrow in UTC (a day opens first at UTC+14).
// A weekly board is asked for under its Monday, and that week must have started by tomorrow.
const realDay = d => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const lastDay = () => new Date(Date.now() + 864e5).toISOString().slice(0, 10);
function boardDayOk(date, diff) {
  if (!realDay(date)) return false;
  if (diff === 'w') return R.weekKey(date) === date && date >= R.weekKey(R.EPOCH) && date <= lastDay();
  return date >= R.EPOCH && date <= lastDay();
}
// Players who haven't chosen a name get a friendly stand-in made from their id (same every day, reveals nothing).
const ADJ = ['Quiet', 'Swift', 'Mossy', 'Sunny', 'Misty', 'Brave', 'Gentle', 'Clever', 'Rapid', 'Calm', 'Bright', 'Lucky', 'Pebble', 'Rainy', 'Cozy', 'Nimble'];
const ANIMAL = ['Otter', 'Heron', 'Frog', 'Newt', 'Beaver', 'Trout', 'Duck', 'Kingfisher', 'Salmon', 'Turtle', 'Dragonfly', 'Swan', 'Crab', 'Moose', 'Eel', 'Vole'];
// Nicknames: two words, one per player number, never repeated (10,000 pairs, shuffled so neighbours don't look alike)
export const NICK_A = ["Amber", "Ancient", "Autumn", "Bold", "Brave", "Breezy", "Bright", "Brisk", "Calm", "Clever", "Cloudy", "Cosmic", "Cosy", "Crisp", "Curious", "Daring", "Dewy", "Dusty", "Eager", "Early", "Earthy", "Fancy", "Fiery", "Fizzy", "Fluffy", "Foggy", "Frosty", "Gentle", "Gilded", "Glad", "Glowing", "Golden", "Grand", "Happy", "Hardy", "Hasty", "Hidden", "Humble", "Icy", "Jolly", "Keen", "Kind", "Lively", "Lucky", "Lunar", "Mellow", "Merry", "Mighty", "Misty", "Mossy", "Nimble", "Noble", "Olive", "Pebbly", "Peppy", "Plucky", "Polar", "Proud", "Quick", "Quiet", "Rainy", "Rapid", "Rosy", "Royal", "Rusty", "Sandy", "Shady", "Shiny", "Silent", "Silver", "Sleepy", "Smooth", "Snowy", "Solar", "Sparky", "Speedy", "Steady", "Stormy", "Sunny", "Swift", "Tidy", "Tiny", "Velvet", "Vivid", "Warm", "Wavy", "Wild", "Windy", "Wise", "Witty", "Woolly", "Zesty", "Zippy", "Cheery", "Dreamy", "Mild", "Lofty", "Sturdy", "Spotty", "Hushed"];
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
  // slurs, sexual words and hate names (nameBlocked); and nobody may pass as the game or its makers
  const words = lc.split(/[^a-z0-9]+/), key = nameKey(name), RESERVED = ['admin', 'runnel', 'spry'];
  if (nameBlocked(name) ||
      RESERVED.some(w => words.includes(w) || words.some(x => nameKey(x) === nameKey(w)) || key === nameKey(w) || key.startsWith(nameKey(w)))) return { error: 'Please choose a different name.' };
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
async function edgeLimited(env, key, rl) {
  rl = rl || env.RL;
  if (!rl || typeof rl.limit !== 'function') return false;
  try { return !(await rl.limit({ key })).success; } catch (e) { return false; }
}
const hasEdge = rl => !!(rl && typeof rl.limit === 'function');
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
  if (!(await db.prepare("SELECT 1 AS x FROM meta WHERE k = 'nopush1'").first())) {  // once: daily reminders were removed, so forget every push address and the signing key
    await db.prepare('DROP TABLE IF EXISTS pushsubs').run();
    await db.prepare('DROP TABLE IF EXISTS keystore').run();
    await db.prepare("INSERT OR IGNORE INTO meta (k) VALUES ('nopush1')").run();
  }
  ready = true;
}
// The one-time fill below can read every score ever saved, so no player's request waits on it: it runs after the answer is
// sent (waitUntil), once per server copy until it is marked done. It is one statement, so a copy that starts it again
// meanwhile only writes the same sums.
let totalsJob = null, totalsDone = false;
function ensureTotals(db, context) {
  if (totalsDone || totalsJob) return;
  totalsJob = (async () => {
    if (!(await db.prepare("SELECT 1 AS x FROM meta WHERE k = 'gtotals1'").first())) await backfillTotals(db);
    totalsDone = true;
  })().catch(() => {}).finally(() => { totalsJob = null; });   // a failed fill is tried again by a later request
  if (context && typeof context.waitUntil === 'function') context.waitUntil(totalsJob);
}
// Once: fill the all-time sums from the scores already saved. One statement, so it sees every score at one moment, and it
// overwrites (never skips) a row a new score made meanwhile: that score is in the sums it reads, so nothing counts twice.
export async function backfillTotals(db) {
  await db.prepare(
    'INSERT INTO gtotals (uid, c, days, n) SELECT p.uid, COALESCE(s.c, 0), COALESCE(s.days, 0), COALESCE(t.n, 0) FROM players p ' +
    "LEFT JOIN (SELECT uid, SUM(count) AS c, COUNT(DISTINCT date) AS days FROM gscores WHERE diff != 'w' GROUP BY uid) s ON s.uid = p.uid " +
    "LEFT JOIN (SELECT uid, SUM(n) AS n FROM gtries WHERE diff != 'w' GROUP BY uid) t ON t.uid = p.uid " +
    'WHERE s.uid IS NOT NULL OR t.uid IS NOT NULL ' +
    'ON CONFLICT (uid) DO UPDATE SET c = excluded.c, days = excluded.days, n = excluded.n'
  ).run();
  await db.prepare("INSERT OR IGNORE INTO meta (k) VALUES ('gtotals1')").run();
}
// A player's all-time row, made empty if missing (only while the player exists, so a delete can't be undone by it).
const totalsRow = (db, uid) => db.prepare('INSERT INTO gtotals (uid, c, days, n) SELECT ?, 0, 0, 0 WHERE EXISTS (SELECT 1 FROM players WHERE uid = ?) ON CONFLICT (uid) DO NOTHING').bind(uid, uid);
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
const goneHash = uid => sha('runnel-gone|' + String(uid));
// Was this id deleted? Then a phone resending it must not make the player again (it starts over with a new id).
async function wasDeleted(db, uid) { return !!(await db.prepare('SELECT 1 AS x FROM gone WHERE uid_hash = ?').bind(await goneHash(uid)).first()); }
const GONE = 'This player was deleted. Your next score starts a new nickname.';
const stillThere = async (db, uid) => !!(await db.prepare('SELECT 1 AS x FROM players WHERE uid = ?').bind(uid).first());
async function createPlayer(db, name, own) {
  const uid = own ? own.uid : randomHex(8), token = own ? own.token : randomHex(16);
  const n = cleanName(name);
  if (n.error) throw new Error(n.error);
  if (n.name && await nameTaken(db, n, uid)) throw new Error('That name is taken. Try another.');
  try {
    // never for an id that was deleted, even when the delete lands between the caller's check and this insert
    const made = await db.prepare('INSERT INTO players (uid, token_hash, name, name_lc, created) SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM gone WHERE uid_hash = ?) RETURNING uid')
      .bind(uid, await sha(token), n.name, n.lc || null, Date.now(), await goneHash(uid)).first();
    if (!made) { const e = new Error(GONE); e.gone = true; throw e; }
    for (let t = 0; t < 5; t++) {   // the next player number (unique index: a clash just tries the next one)
      try { await db.prepare('UPDATE players SET num = (SELECT COALESCE(MAX(num), 9) + 1 FROM players) WHERE uid = ? AND num IS NULL').bind(uid).run(); break; } catch (e) { }
    }
  } catch (e) {
    if (e.gone) throw e;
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
  if (diff === 'w' ? !weekOk(date) : !dateOk(date)) return json({ ok: false, error: 'That map is not open for scores.', closed: true }, 400);   // closed: the phone tells the player once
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
  const own = !player && ownKeys(body) ? { uid: String(body.uid), token: String(body.token) } : null;
  // a deleted id hears 410 on every level (not "clear the earlier map"), so the phone moves all its waiting scores to a new id
  if (!player && PREV[diff]) return own && await wasDeleted(db, own.uid) ? json({ ok: false, error: GONE, gone: true }, 410) : bad('Clear the earlier map first.', 409);
  if (!player) {
    if (await limited(db, 'newAcct', await connKey(env, request))) return bad(SLOW, 429);
    if (own && await wasDeleted(db, own.uid)) return json({ ok: false, error: GONE, gone: true }, 410);
    try { fresh = await createPlayer(db, null, own); } catch (e) { if (e.gone) return json({ ok: false, error: GONE, gone: true }, 410); throw e; }
    player = { uid: fresh.uid, name: fresh.name || null };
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
    // ...and only while the player still exists: a delete that lands mid-score leaves no row behind
    const takeQ = db.prepare('INSERT INTO gtries (date, diff, uid, n) SELECT ?, ?, ?, 1 WHERE EXISTS (SELECT 1 FROM players WHERE uid = ?) ON CONFLICT (date, diff, uid) DO UPDATE SET n = n + 1 WHERE n < ? AND (? = 0 OR n < ?) RETURNING n')
      .bind(date, diff, player.uid, player.uid, triesOf(diff, date), t, t);
    // a daily try also adds one to the player's all-time tries, in the same step and only when this try is counted
    // (the same test as the line above: the try's count so far is below the limit, and below the try number when one is sent)
    const lim = t ? Math.min(triesOf(diff, date), t) : triesOf(diff, date);
    const took = diff === 'w' ? await takeQ.first() : await lastRow(db, [totalsRow(db, player.uid),
      db.prepare('UPDATE gtotals SET n = n + 1 WHERE uid = ? AND COALESCE((SELECT n FROM gtries WHERE date = ? AND diff = ? AND uid = ?), 0) < ?').bind(player.uid, date, diff, player.uid, lim),
      takeQ]);
    if (!took) {
      if (!(await stillThere(db, player.uid))) return json({ ok: false, error: GONE, gone: true }, 410);
      const now = await db.prepare('SELECT n FROM gtries WHERE date = ? AND diff = ? AND uid = ?').bind(date, diff, player.uid).first();
      if (t && now && now.n >= t && now.n <= triesOf(diff, date)) return json({ ok: true, repeat: true });
      return bad('No tries left on this map today.', 409);
    }
  }
  const saveQ = db.prepare(
    'INSERT INTO gscores (date, diff, uid, count, pour, stones, ts) SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM players WHERE uid = ?) ' +
    'ON CONFLICT (date, diff, uid) DO UPDATE SET count = excluded.count, pour = excluded.pour, stones = excluded.stones, ts = excluded.ts ' +
    'WHERE excluded.count > gscores.count'
  ).bind(date, diff, player.uid, count, pour, JSON.stringify(stones), Date.now(), player.uid);
  if (diff === 'w') await saveQ.run();
  // a daily score adds to the all-time sums in the same step, read before it is saved: only by how much it beats this
  // map's best so far (a worse score adds nothing), and one more day when it is the player's first daily map that day
  else await db.batch([totalsRow(db, player.uid),
    db.prepare("UPDATE gtotals SET c = c + MAX(0, ? - COALESCE((SELECT count FROM gscores WHERE date = ? AND diff = ? AND uid = ?), 0)), " +
      "days = days + (NOT EXISTS (SELECT 1 FROM gscores WHERE date = ? AND uid = ? AND diff != 'w')) WHERE uid = ?")
      .bind(count, date, diff, player.uid, date, player.uid, player.uid),
    saveQ]);
  forgetDay(date);
  if (!(await stillThere(db, player.uid))) return json({ ok: false, error: GONE, gone: true }, 410);   // deleted while this score was on its way: nothing was kept
  const out = { ok: true, count, par: map.par };
  if (fresh) { out.uid = fresh.uid; out.token = fresh.token; }
  return json(out);
}

async function getBoard(env, url) {
  const db = env.DB, diff = url.searchParams.get('diff'), date = url.searchParams.get('date') || '';
  const q = url.searchParams.get('uid'), uid = UID_RE.test(q || '') ? q : null;   // a made-up id is just left out: no database read for it
  if (diff === 't' && date === 'all') return getAllTime(db, uid);
  if (!['b', 'i', 'p', 't', 'w'].includes(diff) || !boardDayOk(date, diff)) return bad('Bad request.');   // only days that have maps, so made-up dates can't crowd the cache
  if (diff === 't') return getTotal(db, date, uid);
  const rows = await remember('day:' + date + ':' + diff, 15e3, async () => (await db.prepare(
    'SELECT s.uid, p.name, p.av, p.num, s.count, s.pour, s.stones, COALESCE(t.n, 0) AS tries FROM gscores s JOIN players p ON p.uid = s.uid ' +
    'LEFT JOIN gtries t ON t.date = s.date AND t.diff = s.diff AND t.uid = s.uid ' +
    'WHERE s.date = ? AND s.diff = ? ORDER BY s.count DESC, tries ASC, s.ts ASC LIMIT 50'
  ).bind(date, diff).all()).results || []);
  // everyone's score on this map, kept as briefly as the list: the count and every player's rank come from it, with no query per player
  const all = await remember('dayall:' + date + ':' + diff, 15e3, async () => (await db.prepare(
    'SELECT s.uid, s.count AS c, COALESCE(t.n, 0) AS n FROM gscores s JOIN players p ON p.uid = s.uid LEFT JOIN gtries t ON t.date = s.date AND t.diff = s.diff AND t.uid = s.uid WHERE s.date = ? AND s.diff = ?'
  ).bind(date, diff).all()).results || []);
  const total = all.length;
  let me = null;
  const mine = uid && all.find(x => x.uid === uid);
  if (mine) {   // same order as the list: most fires first, then fewest tries
    const better = (x, m) => x.c > m.c || (x.c === m.c && x.n < m.n);
    me = { rank: all.filter(x => better(x, mine)).length + 1, count: mine.c, tries: mine.n, below: all.filter(x => better(mine, x)).length };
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
  // one pre-summed row per player (gtotals), with the name and picture read in the same cached query: once every few
  // minutes at most, whatever is sent meanwhile, and no other query for the list
  const all = await rememberAll(async () => ((await db.prepare(
    'SELECT g.uid, g.c, g.days, g.n, p.name, p.av, p.num FROM gtotals g JOIN players p ON p.uid = g.uid WHERE g.days > 0'
  ).all()).results || []).sort((a, b) => b.c - a.c || a.n - b.n));
  const better = (x, m) => x.c > m.c || (x.c === m.c && x.n < m.n);
  const top = all.slice(0, 50);
  let me = null; const mine = uid && all.find(x => x.uid === uid);
  if (mine) me = { rank: all.filter(x => better(x, mine)).length + 1, count: mine.c, tries: mine.n, below: all.filter(x => better(mine, x)).length };
  return json({ ok: true, date: 'all', diff: 't', total: all.length, me, num: mine ? mine.num : await numOf(db, uid),
    top: top.map(r => ({ rank: top.findIndex(x => x.c === r.c && x.n === r.n) + 1, name: r.name || null, alias: r.name ? null : aliasFor(r.uid, r.num), av: avOk(r.av) ? r.av : avFor(r.uid), pid: r.num || null, me: r.uid === uid, count: r.c, days: r.days, tries: r.n })) });
}

/* The daily trail: each player's best rivers on all three maps added up */
// Read as two plain lists (that day's scores, that day's tries) and added up here: 6 rows per player instead of the 45 the
// joined queries read, so a crowd of about 1,000 in one day still fits D1's free reads. The key of both tables starts with the date.
async function getTotal(db, date, uid) {
  const all = await remember('totall:' + date, 15e3, async () => {
    const [s, t] = await db.batch([
      db.prepare("SELECT uid, count, ts FROM gscores WHERE date = ? AND diff != 'w'").bind(date),
      db.prepare("SELECT uid, n FROM gtries WHERE date = ? AND diff != 'w'").bind(date)
    ]);
    const by = new Map();
    for (const r of (s && s.results) || []) {
      const x = by.get(r.uid) || { uid: r.uid, c: 0, n: 0, maps: 0, ts: 0 };
      x.c += r.count; x.maps++; x.ts = Math.max(x.ts, r.ts); by.set(r.uid, x);
    }
    for (const r of (t && t.results) || []) { const x = by.get(r.uid); if (x) x.n += r.n; }
    return [...by.values()].sort((a, b) => b.c - a.c || a.n - b.n || a.ts - b.ts);   // most fires, then fewest tries, then who was first
  });
  // names and pictures only for the 50 shown
  const rows = await remember('tot:' + date, 15e3, async () => {
    const top = all.slice(0, 50); if (!top.length) return [];
    const who = new Map(((await db.prepare('SELECT uid, name, av, num FROM players WHERE uid IN (' + top.map(() => '?').join(',') + ')').bind(...top.map(x => x.uid)).all()).results || []).map(p => [p.uid, p]));
    return top.filter(x => who.has(x.uid)).map(x => ({ ...who.get(x.uid), count: x.c, maps: x.maps, tries: x.n }));
  });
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
    if (own && await wasDeleted(db, own.uid)) return json({ ok: false, error: GONE, gone: true }, 410);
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
    catch (e) { return e.gone ? json({ ok: false, error: GONE, gone: true }, 410) : bad(e.message); }
  }
  if (await limited(db, 'player', player.uid)) return bad(SLOW, 429);
  if (n.name && await nameTaken(db, n, player.uid)) return bad('That name is taken. Try another.');   // a taken name doesn't use up a rename
  if (await limited(db, 'rename', player.uid)) return bad(SLOW, 429);
  try { await db.prepare('UPDATE players SET name = ?, name_lc = ? WHERE uid = ?').bind(n.name, n.lc || null, player.uid).run(); }
  catch (e) { return bad('That name is taken. Try another.'); }
  if (avOk(body.av)) await db.prepare('UPDATE players SET av = ? WHERE uid = ?').bind(body.av, player.uid).run();
  forgetAll();   // the new name and picture show on this server copy's lists at once (other copies catch up within their cache times)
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
  const made = await db.prepare('INSERT INTO transfers (code_hash, uid, exp) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM players WHERE uid = ?) RETURNING uid').bind(await sha(code), player.uid, Date.now() + TRANSFER_MS, player.uid).first();
  if (!made) return json({ ok: false, error: GONE, gone: true }, 410);   // deleted a moment ago: no ticket was made, so no code is handed out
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
  if (!player) {   // nothing on the server for this phone: still remember the id, so a first score already on its way can't make it
    // only for a well-formed id and key, and counted like making a player, so a script can't fill the table with made-up ids
    if (!ownKeys(body)) return json({ ok: true, gone: true });
    if (await limited(db, 'newAcct', await connKey(env, request))) return bad(SLOW, 429);
    await db.prepare('INSERT OR IGNORE INTO gone (uid_hash, ts) VALUES (?, ?)').bind(await goneHash(String(body.uid)), Date.now()).run();
    return json({ ok: true, gone: true });
  }
  if (player === 'wrong') return bad('This device\u2019s leaderboard key no longer works.', 401);
  // all in one step: the id is remembered and every row goes at once. A score that passed the key check before this
  // writes only while the player still exists, so nothing it sends can land after the delete.
  await db.batch([db.prepare('INSERT OR IGNORE INTO gone (uid_hash, ts) VALUES (?, ?)').bind(await goneHash(player.uid), Date.now())]
    .concat(['gscores', 'gtries', 'gtotals', 'transfers', 'players'].map(t => db.prepare('DELETE FROM ' + t + ' WHERE uid = ?').bind(player.uid))));
  forgetAll();   // this server copy's lists drop the player at once; other copies catch up within their cache times (seconds for a day, ALL_MS for all time)
  return json({ ok: true, gone: true });
}

// A post's body, read only up to max bytes (null when it is longer), so a huge body is never held in memory.
async function readCapped(request, max) {
  const body = request.body;
  if (!body || typeof body.getReader !== 'function') { const t = await request.text(); return t.length > max ? null : t; }
  const reader = body.getReader(), parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { try { await reader.cancel(); } catch (e) { } return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

export async function onRequest(context) {
  const { request, env } = context, url = new URL(request.url);
  if (!env.DB) return bad('Leaderboard is not set up yet.', 503);
  try {
    if (await edgeLimited(env, await connKey(env, request))) return bad(SLOW, 429);
    await init(env.DB);
    ensureTotals(env.DB, context);
    const route = url.pathname.replace(/^\/api\/?/, '');
    if (request.method === 'GET' && route === 'board') return await getBoard(env, url);
    if (request.method === 'POST') {
      // Only the game itself may post: a JSON body (a plain web form or another site can't send one without our permission)
      // and, when the browser says where the request came from, it must be this site.
      if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return bad('Bad request.', 415);
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) return bad('Not allowed.', 403);
      const declared = Number(request.headers.get('content-length') || 0);
      if (declared > 2000) return bad('Too large.', 413);   // said to be too big: turned away before a byte is read
      const text = await readCapped(request, 2000);   // and one that says nothing is read only up to the limit
      if (text === null) return bad('Too large.', 413);
      let body;
      try { body = JSON.parse(text || '{}'); } catch (e) { return bad('Bad JSON.'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('Bad request.');
      if (!['score', 'name', 'transfer', 'claim', 'rotate', 'check', 'forget', 'push'].includes(route)) return bad('Not found.', 404);
      // Writes get a tighter gate, also counted in Cloudflare's memory (RLW), so even a steady trickle of junk posts
      // costs no database writes. Only where that binding is missing (local dev) does the database count them.
      const ck = await connKey(env, request);
      if (hasEdge(env.RLW) ? await edgeLimited(env, ck, env.RLW) : await limited(env.DB, 'ip', ck)) return bad(SLOW, 429);
      if (route === 'score') return await postScore(env, request, body);
      if (route === 'transfer') return await postTransfer(env, request, body);
      if (route === 'claim') return await postClaim(env, request, body);
      if (route === 'rotate') return await postRotate(env, request, body);
      if (route === 'forget') return await postForget(env, request, body);
      if (route === 'push') return json({ ok: true, off: true });   // reminders are gone; an old phone saying "turn mine off" just gets an ok
      if (route === 'check') {   // is this phone's key still the player's? (it stops working after the name moves to another phone)
        const pl = await auth(env.DB, body.uid, body.token);
        if (pl && pl !== 'wrong') {   // records: does this player have anything of theirs on the server (a score or a chosen name)?
          const sc = await env.DB.prepare('SELECT 1 AS x FROM gscores WHERE uid = ? LIMIT 1').bind(pl.uid).first();
          return json({ ok: true, records: !!(sc || pl.name) });
        }
        return pl === 'wrong' ? bad('This device\u2019s leaderboard key no longer works.', 401) : json({ ok: true, fresh: true });
      }
      return await postName(env, request, body);
    }
    if (request.method !== 'GET' && request.method !== 'POST') return bad('Not allowed.', 405);
    return bad('Not found.', 404);
  } catch (e) {
    return bad('Something went wrong.', 500);
  }
}

// Local stand-in for Cloudflare Pages: static files + the /api function with SQLite as D1.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const ROOT = process.env.ROOT || ''+'.'+'', PORT = +(process.env.PORT || 8767); process.chdir(ROOT);
const { onRequest } = await import(ROOT + '/functions/api/[[path]].js');
const sql = new DatabaseSync(':memory:');
const DB = { prepare(q) { let a = []; const st = { bind(...x) { a = x; return st; }, async first() { return sql.prepare(q).get(...a) || null; }, async all() { return { results: sql.prepare(q).all(...a) }; }, async run() { sql.prepare(q).run(...a); return {}; }, runNow() { return sql.prepare(q).all(...a); } }; return st; }, async batch(list) { sql.exec('BEGIN'); let out; try { out = list.map(st => ({ results: st.runNow() })); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; } return out; } };
const ASSETS = { async fetch(u) { const f = new URL(u).pathname.slice(1); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); } };
const CSP = fs.existsSync('_headers') && ((fs.readFileSync('_headers', 'utf8').match(/^\s*Content-Security-Policy:\s*(.+)$/mi) || [])[1] || '').trim();
const types = { '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:' + PORT);
  if (url.pathname.startsWith('/api/')) {
    let body = ''; for await (const c of req) body += c;
    const r = await onRequest({ env: { DB, ASSETS }, request: new Request(url, { method: req.method, headers: Object.fromEntries(['content-type', 'origin'].filter(h => req.headers[h]).map(h => [h, req.headers[h]])), body: req.method === 'POST' ? body : undefined }) });
    res.writeHead(r.status, { 'content-type': 'application/json' }); res.end(await r.text()); return;
  }
  let f = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  const h = { 'content-type': types[path.extname(f)] || 'application/octet-stream' };
  if (CSP) h['content-security-policy'] = CSP;   // the same content policy the live site sends (from _headers)
  res.writeHead(200, h); res.end(fs.readFileSync(f));
}).listen(PORT, () => console.log('dev server on ' + PORT));

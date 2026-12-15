#!/usr/bin/env node
/*
 * AMSA server: serves the app and provides user accounts and per-user dashboard storage.
 * Zero dependencies: Node 22.13+ (built-in node:sqlite, node:crypto, node:http).
 *
 *   node server.js                       # http://localhost:3000
 *   PORT=8080 DATA_DIR=/var/data node server.js
 *
 * Security: scrypt password hashing, HttpOnly session cookies (token stored only as a SHA-256 hash),
 * same-origin check on writes, login rate limiting, security headers, input validation.
 * Stored per user: profile and scores/check-ins/self-test results. Audio and video never reach the server.
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
process.removeAllListeners('warning'); // silence the node:sqlite experimental warning
const { DatabaseSync } = require('node:sqlite');

const PORT = +process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const SESSION_DAYS = 30;
fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------------- database ---------------- */
const db = new DatabaseSync(path.join(DATA_DIR, 'amsa.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, dob TEXT NOT NULL,
  pass TEXT NOT NULL, guardian INTEGER NOT NULL DEFAULT 0,
  prefs TEXT NOT NULL DEFAULT '{}', created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS entries (
  id TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, date TEXT NOT NULL, ts INTEGER NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS entries_user ON entries(user_id, ts);
`);
const q = {
  userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  addUser: db.prepare('INSERT INTO users (name, email, dob, pass, guardian, created) VALUES (?, ?, ?, ?, ?, ?)'),
  setPrefs: db.prepare('UPDATE users SET prefs = ? WHERE id = ?'),
  updProfile: db.prepare('UPDATE users SET name = ? WHERE id = ?'),
  delUser: db.prepare('DELETE FROM users WHERE id = ?'),
  addSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)'),
  session: db.prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires > ?'),
  delSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE expires <= ?'),
  entries: db.prepare('SELECT data FROM entries WHERE user_id = ? ORDER BY ts'),
  upsertEntry: db.prepare(`INSERT INTO entries (id, user_id, kind, date, ts, data) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, id) DO UPDATE SET kind = excluded.kind, date = excluded.date, ts = excluded.ts, data = excluded.data`),
  countEntries: db.prepare('SELECT COUNT(*) AS n FROM entries WHERE user_id = ?'),
  delEntries: db.prepare('DELETE FROM entries WHERE user_id = ?')
};
setInterval(() => q.purgeSessions.run(Date.now()), 3600e3).unref();

/* ---------------- helpers ---------------- */
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [, saltHex, keyHex] = String(stored).split('$');
  if (!saltHex || !keyHex) return false;
  const key = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(key, Buffer.from(keyHex, 'hex'));
}
const DUMMY_HASH = hashPassword(crypto.randomBytes(8).toString('hex')); // equalises timing for unknown emails
function ageFrom(dob) {
  const [y, m, d] = dob.split('-').map(Number), t = new Date();
  let a = t.getFullYear() - y; if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) a--; return a;
}
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
function publicUser(u) { return { id: u.id, name: u.name, email: u.email, dob: u.dob, age: ageFrom(u.dob), guardian: !!u.guardian, research: !!u.research, created: u.created }; }

function parseCookies(req) {
  const out = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return out;
}
const isHttps = req => req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
function setSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  q.addSession.run(sha256(token), userId, Date.now() + SESSION_DAYS * 864e5);
  res.setHeader('Set-Cookie', `amsa_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${isHttps(req) ? '; Secure' : ''}`);
}
function currentUser(req) {
  const tok = parseCookies(req).amsa_session; if (!tok) return null;
  const s = q.session.get(sha256(tok), Date.now()); if (!s) return null;
  return q.userById.get(s.user_id) || null;
}
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(body);
}
function readJson(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    if (!/application\/json/.test(req.headers['content-type'] || '')) return reject(Object.assign(new Error('Expected JSON'), { code: 415 }));
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(Object.assign(new Error('Bad JSON'), { code: 400 })); } });
  });
}
// Same-origin check for state-changing requests (CSRF defence alongside SameSite cookies)
function sameOrigin(req) {
  const o = req.headers.origin; if (!o) return true;
  try { return new URL(o).host === req.headers.host; } catch (e) { return false; }
}
// Simple login/signup rate limiter: 10 attempts per 15 minutes per IP+email
const attempts = new Map();
function limited(key) {
  const now = Date.now(), a = (attempts.get(key) || []).filter(t => now - t < 15 * 60e3);
  a.push(now); attempts.set(key, a); return a.length > 10;
}
setInterval(() => { const now = Date.now(); for (const [k, a] of attempts) if (!a.some(t => now - t < 15 * 60e3)) attempts.delete(k); }, 600e3).unref();

/* ---------------- features: consents, research, reminders, organisations, booking, admin ---------------- */
const F = require('./lib/features')({ db, DATA_DIR, ROOT, send, readJson, ageFrom });

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const route = req.method + ' ' + url.pathname;
  if (req.method !== 'GET' && !sameOrigin(req)) return send(res, 403, { error: 'Cross-origin request blocked' });
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  if (route === 'GET /api/health') return send(res, 200, { ok: true, accounts: true, features: ['reports', 'push', 'orgs', 'booking', 'research'] });
  if (await F.publicRoute(req, res, route, url)) return;

  if (route === 'POST /api/signup') {
    const b = await readJson(req);
    const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const email = String(b.email || '').trim().toLowerCase();
    const dob = String(b.dob || ''), pw = String(b.password || '');
    if (limited('s:' + ip)) return send(res, 429, { error: 'Too many attempts. Please wait 15 minutes.' });
    if (name.length < 2) return send(res, 400, { error: 'Please enter your name.', field: 'name' });
    if (!EMAIL_RE.test(email)) return send(res, 400, { error: 'Please enter a valid email address.', field: 'email' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || isNaN(Date.parse(dob)) || new Date(dob) > new Date()) return send(res, 400, { error: 'Please enter a valid date of birth.', field: 'dob' });
    const age = ageFrom(dob);
    if (age < 11) return send(res, 400, { error: 'AMSA is for ages 11 and over.', field: 'dob' });
    if (age > 110) return send(res, 400, { error: 'Please check your date of birth.', field: 'dob' });
    if (age < 18 && !b.guardian) return send(res, 400, { error: 'A parent or guardian must agree for users under 18.', field: 'guardian' });
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return send(res, 400, { error: 'Password needs at least 8 characters, including a letter and a number.', field: 'password' });
    if (pw.length > 200) return send(res, 400, { error: 'Password is too long.', field: 'password' });
    if (!b.terms) return send(res, 400, { error: 'Please accept the Terms and Privacy notice.', field: 'terms' });
    if (q.userByEmail.get(email)) return send(res, 409, { error: 'An account with this email already exists. Try signing in.', field: 'email' });
    const r = q.addUser.run(name, email, dob, hashPassword(pw), age < 18 ? 1 : 0, new Date().toISOString());
    const uid = Number(r.lastInsertRowid);
    F.addConsent(uid, 'terms_privacy', true);
    if (age < 18) F.addConsent(uid, 'guardian', true);
    if (b.research) { db.prepare('UPDATE users SET research = 1 WHERE id = ?').run(uid); F.addConsent(uid, 'research', true); }
    setSession(req, res, uid);
    return send(res, 201, { user: publicUser(q.userById.get(uid)), prefs: {} });
  }

  if (route === 'POST /api/login') {
    const b = await readJson(req);
    const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
    if (limited('l:' + ip + ':' + email)) return send(res, 429, { error: 'Too many attempts. Please wait 15 minutes and try again.' });
    const u = q.userByEmail.get(email);
    const ok = checkPassword(pw.slice(0, 200), u ? u.pass : DUMMY_HASH) && !!u;
    if (!ok) return send(res, 401, { error: 'Incorrect email or password.' });
    setSession(req, res, u.id);
    return send(res, 200, { user: publicUser(u), prefs: JSON.parse(u.prefs || '{}') });
  }

  if (route === 'POST /api/logout') {
    const tok = parseCookies(req).amsa_session; if (tok) q.delSession.run(sha256(tok));
    res.setHeader('Set-Cookie', 'amsa_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    return send(res, 200, { ok: true });
  }

  // ---- everything below requires a signed-in user ----
  const user = currentUser(req);
  if (!user) return send(res, 401, { error: 'Not signed in' });

  if (route === 'GET /api/me') return send(res, 200, { user: publicUser(user), prefs: JSON.parse(user.prefs || '{}') });

  if (route === 'PUT /api/profile') {
    const b = await readJson(req); const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (name.length < 2) return send(res, 400, { error: 'Please enter your name.' });
    q.updProfile.run(name, user.id); return send(res, 200, { user: publicUser(q.userById.get(user.id)) });
  }
  if (route === 'PUT /api/prefs') {
    const b = await readJson(req, 64 * 1024); const s = JSON.stringify(b.prefs || {});
    if (s.length > 60000) return send(res, 413, { error: 'Too large' });
    q.setPrefs.run(s, user.id); return send(res, 200, { ok: true });
  }
  if (route === 'GET /api/entries') return send(res, 200, { entries: q.entries.all(user.id).map(r => JSON.parse(r.data)) });
  if (route === 'POST /api/entries') {
    const b = await readJson(req);
    const list = Array.isArray(b.entries) ? b.entries : [b.entry];
    if (list.length > 2000) return send(res, 413, { error: 'Too many entries' });
    if (q.countEntries.get(user.id).n > 20000) return send(res, 413, { error: 'Storage limit reached' });
    for (const e of list) {
      if (!e || typeof e !== 'object' || !/^[\w.-]{1,60}$/.test(String(e.id)) || !['checkin', 'assessment', 'selftest'].includes(e.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return send(res, 400, { error: 'Invalid entry' });
      const data = JSON.stringify(e); if (data.length > 8000) return send(res, 413, { error: 'Entry too large' });
      q.upsertEntry.run(String(e.id), user.id, e.kind, e.date, Number(e.ts) || Date.now(), data);
    }
    return send(res, 200, { ok: true, saved: list.length });
  }
  if (route === 'DELETE /api/entries') { q.delEntries.run(user.id); return send(res, 200, { ok: true }); }
  if (route === 'DELETE /api/account') {
    const b = await readJson(req);
    if (!checkPassword(String(b.password || '').slice(0, 200), user.pass)) return send(res, 401, { error: 'Incorrect password.' });
    q.delUser.run(user.id); // cascades to sessions and entries
    res.setHeader('Set-Cookie', 'amsa_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    return send(res, 200, { ok: true });
  }
  if (await F.userRoute(req, res, route, url, user)) return;
  return send(res, 404, { error: 'Not found' });
}

/* ---------------- static files ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.bin': 'application/octet-stream', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const PUBLIC = /^\/(index\.html|admin\.html|manifest\.json|sw\.js|(js|vendor|icons|models)\/[\w./-]+)$/;
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname); if (p === '/') p = '/index.html';
  if (!PUBLIC.test(p) || p.includes('..')) { res.writeHead(404); return res.end('Not found'); }
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(404); return res.end('Not found'); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size,
      'Cache-Control': /\/(vendor|models)\//.test(p) ? 'public, max-age=604800' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

/* ---------------- server ---------------- */
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) send(res, e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.code ? e.message : 'Server error' });
    if (!e.code) console.error(e);
  }
});
server.listen(PORT, () => console.log(`AMSA running at http://localhost:${PORT}  (data: ${DATA_DIR})`));

/* AMSA server features: consent records, research opt-in, push reminders, organisations (B2B),
 * counsellor booking and the admin API. Loaded by server.js.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const TERMS_VERSION = '2026-12';
const MIN_GROUP = 5; // k-anonymity threshold for organisation aggregates

module.exports = function features({ db, DATA_DIR, ROOT, send, readJson, ageFrom }) {
  /* ---------------- schema ---------------- */
  const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!cols.includes('research')) db.exec("ALTER TABLE users ADD COLUMN research INTEGER NOT NULL DEFAULT 0");
  if (!cols.includes('consents')) db.exec("ALTER TABLE users ADD COLUMN consents TEXT NOT NULL DEFAULT '[]'");
  db.exec(`
  CREATE TABLE IF NOT EXISTS push_subs (
    endpoint TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    time TEXT NOT NULL, tz TEXT NOT NULL, weekly_day INTEGER NOT NULL DEFAULT -1, last_sent TEXT, created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS orgs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE,
    admin_user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS org_members (
    org_id INTEGER NOT NULL REFERENCES orgs(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    share INTEGER NOT NULL DEFAULT 1, joined TEXT NOT NULL, PRIMARY KEY (org_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_id TEXT NOT NULL, preferred TEXT, mode TEXT, note TEXT, snapshot TEXT, status TEXT NOT NULL DEFAULT 'requested', created TEXT NOT NULL
  );`);

  /* ---------------- secrets ---------------- */
  const secretPath = path.join(DATA_DIR, 'secret.key');
  if (!fs.existsSync(secretPath)) fs.writeFileSync(secretPath, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  const SECRET = fs.readFileSync(secretPath, 'utf8').trim();
  const vapidPath = path.join(DATA_DIR, 'vapid.json');
  if (!fs.existsSync(vapidPath)) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    fs.writeFileSync(vapidPath, JSON.stringify(privateKey.export({ format: 'jwk' })), { mode: 0o600 });
  }
  const vapidJwk = JSON.parse(fs.readFileSync(vapidPath, 'utf8'));
  const vapidKey = crypto.createPrivateKey({ key: vapidJwk, format: 'jwk' });
  const VAPID_PUBLIC = Buffer.concat([Buffer.from([4]), Buffer.from(vapidJwk.x, 'base64url'), Buffer.from(vapidJwk.y, 'base64url')]).toString('base64url');
  const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:support@amsa.app';
  const ADMIN_TOKEN = process.env.ADMIN_TOKEN && process.env.ADMIN_TOKEN.length >= 16 ? process.env.ADMIN_TOKEN : null;

  /* ---------------- helpers ---------------- */
  const now = () => new Date().toISOString();
  function addConsent(userId, type, granted) {
    const u = db.prepare('SELECT consents FROM users WHERE id = ?').get(userId);
    const list = JSON.parse(u?.consents || '[]'); list.push({ type, granted: !!granted, version: TERMS_VERSION, at: now() });
    db.prepare('UPDATE users SET consents = ? WHERE id = ?').run(JSON.stringify(list.slice(-200)), userId);
  }
  const userEntries = (ids, sinceTs) => ids.length ? db.prepare(`SELECT user_id, data FROM entries WHERE user_id IN (${ids.map(() => '?').join(',')}) AND ts >= ?`).all(...ids, sinceTs).map(r => ({ uid: r.user_id, ...JSON.parse(r.data) })) : [];
  const avg = a => a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length * 10) / 10 : null;
  function localParts(tz) {
    try {
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
      const p = Object.fromEntries(f.formatToParts(new Date()).map(x => [x.type, x.value]));
      return { date: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}`, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
    } catch (e) { return null; }
  }
  const validTz = tz => typeof tz === 'string' && tz.length < 64 && !!localParts(tz);
  const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;
  function endpointAllowed(ep) {
    try { const u = new URL(ep); if (u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname)) return true; return process.env.ALLOW_TEST_PUSH === '1' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname); } catch (e) { return false; }
  }
  function vapidJwt(endpoint) {
    const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    const head = enc({ typ: 'JWT', alg: 'ES256' }), body = enc({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: VAPID_SUBJECT });
    const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key: vapidKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    return `${head}.${body}.${sig}`;
  }
  // Payload-free Web Push: the service worker fetches /api/reminder for the text, so nothing needs encrypting.
  async function sendPush(endpoint) {
    const r = await fetch(endpoint, { method: 'POST', headers: { TTL: '43200', Urgency: 'normal', 'Content-Length': '0', Authorization: `vapid t=${vapidJwt(endpoint)}, k=${VAPID_PUBLIC}` } });
    if (r.status === 404 || r.status === 410) db.prepare('DELETE FROM push_subs WHERE endpoint = ?').run(endpoint);
    return r.status;
  }
  const Trends = require('../js/trends.js'), Beh = require('../js/behaviour.js');
  function warningFor(userId) {
    try {
      const since = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
      const es = db.prepare("SELECT data FROM entries WHERE user_id = ? AND kind IN ('assessment','checkin') AND date >= ?").all(userId, since).map(r => JSON.parse(r.data));
      return Trends.analyse(es, Beh.MARKERS);
    } catch (e) { return { level: 'none', items: [] }; }
  }
  function reminderFor(userId) {
    const sub = db.prepare('SELECT * FROM push_subs WHERE user_id = ? ORDER BY created DESC').get(userId);
    // Early warning: the lock-screen text stays general on purpose, so nobody glancing at the phone learns anything private.
    const w = warningFor(userId);
    if (w.level !== 'none') return { title: 'A gentle check-in from AMSA 💜', body: 'We noticed some changes in your recent check-ins. Take a minute to see how you’re doing.', url: '/#dashboard', kind: 'warning' };
    const lp = localParts(sub?.tz || 'UTC');
    const checked = lp && db.prepare("SELECT 1 FROM entries WHERE user_id = ? AND kind = 'checkin' AND date = ?").get(userId, lp.date);
    if (sub && lp && sub.weekly_day === lp.dow) return { title: 'Your weekly AMSA check-in 🧠', body: 'Take 5 quiet minutes for your weekly assessment and see how this week compares.', url: '/#dashboard', kind: 'assessment' };
    return { title: checked ? 'Nice work today 💜' : 'How are you feeling today? 💜', body: checked ? 'You’ve already checked in today. Here’s today’s insight.' : 'One tap to log your mood and keep your streak going.', url: checked ? '/#insights' : '/#dashboard', kind: 'checkin' };
  }
  // Scheduler: every 30 s, send any reminder that is due in its owner's own time zone (within a 30-minute window)
  async function tick() {
    for (const s of db.prepare('SELECT * FROM push_subs').all()) {
      const lp = localParts(s.tz); if (!lp || s.last_sent === lp.date) continue;
      const [h, m] = s.time.split(':').map(Number), [nh, nm] = lp.hm.split(':').map(Number);
      const diff = (nh * 60 + nm) - (h * 60 + m);
      if (diff < 0 || diff > 30) continue;
      const isWeekly = s.weekly_day === lp.dow;
      const checked = db.prepare("SELECT 1 FROM entries WHERE user_id = ? AND kind = 'checkin' AND date = ?").get(s.user_id, lp.date);
      db.prepare('UPDATE push_subs SET last_sent = ? WHERE endpoint = ?').run(lp.date, s.endpoint);
      if (checked && !isWeekly) continue; // already checked in today, so no nudge needed
      try { await sendPush(s.endpoint); } catch (e) { console.warn('push failed', e.message); }
    }
  }
  setInterval(() => tick().catch(e => console.warn(e)), 30000).unref();

  function providers() {
    for (const p of [path.join(DATA_DIR, 'providers.json'), path.join(ROOT, 'providers.json')]) {
      try { const list = JSON.parse(fs.readFileSync(p, 'utf8')); if (Array.isArray(list)) return list.filter(x => x && x.id && x.name).slice(0, 200); } catch (e) { }
    }
    return [];
  }
  const orgCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (const b of crypto.randomBytes(6)) c += A[b % A.length]; return 'AMSA-' + c; };
  function orgStats(orgId) {
    const members = db.prepare('SELECT user_id, share FROM org_members WHERE org_id = ?').all(orgId);
    const sharing = members.filter(m => m.share).map(m => m.user_id);
    const base = { members: members.length, sharing: sharing.length, minGroup: MIN_GROUP };
    if (sharing.length < MIN_GROUP) return { ...base, insufficient: true };
    const since = Date.now() - 30 * 864e5, es = userEntries(sharing, since);
    const users = k => new Set(es.filter(e => e.kind === k).map(e => e.uid)).size;
    const checks = es.filter(e => e.kind === 'checkin'), as = es.filter(e => e.kind === 'assessment'), who = es.filter(e => e.kind === 'selftest' && e.test === 'wellbeing');
    const weeks = [3, 2, 1, 0].map(w => {
      const from = Date.now() - (w + 1) * 7 * 864e5, to = Date.now() - w * 7 * 864e5, c = checks.filter(e => e.ts >= from && e.ts < to);
      return new Set(c.map(e => e.uid)).size >= MIN_GROUP ? { week: 4 - w, mood: avg(c.map(e => e.mood)), stress: avg(c.filter(e => e.stress).map(e => e.stress)) } : { week: 4 - w, mood: null, stress: null };
    });
    const bands = {}; if (users('assessment') >= MIN_GROUP) as.forEach(a => bands[a.band] = (bands[a.band] || 0) + 1);
    return {
      ...base, activeMembers: new Set(es.map(e => e.uid)).size, weeks,
      checkins: users('checkin') >= MIN_GROUP ? { count: checks.length, mood: avg(checks.map(e => e.mood)), stress: avg(checks.filter(e => e.stress).map(e => e.stress)), sleep: avg(checks.filter(e => e.sleep != null).map(e => e.sleep)) } : null,
      assessments: users('assessment') >= MIN_GROUP ? { count: as.length, avgScore: avg(as.map(a => a.score)), aboveCutoffPct: Math.round(as.filter(a => a.score >= 11).length / as.length * 100), bands } : null,
      who5: new Set(who.map(e => e.uid)).size >= MIN_GROUP ? avg(who.map(e => e.value)) : null
    };
  }
  const isAdmin = req => ADMIN_TOKEN && (req.headers.authorization || '') === 'Bearer ' + ADMIN_TOKEN;
  const pseudonym = id => crypto.createHmac('sha256', SECRET).update('p' + id).digest('hex').slice(0, 12);
  const ageBand = a => a <= 16 ? '11-16' : a <= 25 ? '17-25' : a <= 40 ? '26-40' : a <= 60 ? '41-60' : '61+';
  const csvCell = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : s; };

  /* ---------------- routes ---------------- */
  return {
    VAPID_PUBLIC, addConsent, TERMS_VERSION,
    // routes needing no session
    async publicRoute(req, res, route, url) {
      if (route === 'GET /api/push/key') return send(res, 200, { key: VAPID_PUBLIC }), true;
      if (route === 'GET /api/providers') return send(res, 200, { providers: providers() }), true;
      if (url.pathname.startsWith('/api/admin/')) {
        if (!isAdmin(req)) return send(res, ADMIN_TOKEN ? 401 : 503, { error: ADMIN_TOKEN ? 'Admin token required' : 'Admin API disabled: set ADMIN_TOKEN (16+ characters)' }), true;
        if (route === 'GET /api/admin/summary') {
          const c = sql => db.prepare(sql).get().n;
          return send(res, 200, { users: c('SELECT COUNT(*) n FROM users'), research: c('SELECT COUNT(*) n FROM users WHERE research = 1'), entries: c('SELECT COUNT(*) n FROM entries'), assessments: c("SELECT COUNT(*) n FROM entries WHERE kind = 'assessment'"), orgs: c('SELECT COUNT(*) n FROM orgs'), bookings: c('SELECT COUNT(*) n FROM bookings'), pushSubs: c('SELECT COUNT(*) n FROM push_subs'), activeLast7: db.prepare('SELECT COUNT(DISTINCT user_id) n FROM entries WHERE ts >= ?').get(Date.now() - 7 * 864e5).n }), true;
        }
        if (route === 'GET /api/admin/bookings') return send(res, 200, { bookings: db.prepare('SELECT b.*, u.name, u.email FROM bookings b JOIN users u ON u.id = b.user_id ORDER BY b.created DESC LIMIT 500').all().map(b => ({ ...b, snapshot: JSON.parse(b.snapshot || 'null') })) }), true;
        const m = url.pathname.match(/^\/api\/admin\/bookings\/(\d+)$/);
        if (m && req.method === 'PUT') {
          const b = await readJson(req); if (!['requested', 'confirmed', 'completed', 'cancelled'].includes(b.status)) return send(res, 400, { error: 'Bad status' }), true;
          db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(b.status, +m[1]); return send(res, 200, { ok: true }), true;
        }
        if (route === 'GET /api/admin/research.csv') {
          const users = db.prepare('SELECT id, dob FROM users WHERE research = 1').all();
          const head = ['participant', 'age_band', 'month', 'kind', 'instrument', 'score', 'band', ...Array.from({ length: 10 }, (_, i) => 'item' + (i + 1)), 'risk_item', 'face_index', 'face_top', 'voice_index', 'voice_label', 'combined', 'mood', 'stress', 'sleep', 'selftest', 'selftest_value'];
          const lines = [head.join(',')];
          for (const u of users) for (const r of db.prepare('SELECT data FROM entries WHERE user_id = ? ORDER BY ts').all(u.id)) {
            const e = JSON.parse(r.data), ans = Array.isArray(e.answers) ? e.answers : [];
            lines.push([pseudonym(u.id), ageBand(ageFrom(u.dob)), e.date.slice(0, 7), e.kind, e.instrument, e.score, e.band, ...Array.from({ length: 10 }, (_, i) => ans[i]), e.safety == null ? '' : e.safety ? 1 : 0, e.face, e.faceTop, e.voice, e.voiceLabel, e.composite, e.mood, e.stress, e.sleep, e.test, e.value].map(csvCell).join(','));
          }
          res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="amsa-research.csv"', 'Cache-Control': 'no-store' });
          res.end(lines.join('\n')); return true;
        }
        return send(res, 404, { error: 'Not found' }), true;
      }
      return false;
    },
    // routes for a signed-in user
    async userRoute(req, res, route, url, user) {
      if (route === 'GET /api/reminder') return send(res, 200, reminderFor(user.id)), true;
      if (route === 'GET /api/push') return send(res, 200, { subs: db.prepare('SELECT endpoint, time, tz, weekly_day FROM push_subs WHERE user_id = ?').all(user.id) }), true;
      if (route === 'POST /api/push/subscribe') {
        const b = await readJson(req); const ep = b.subscription?.endpoint;
        if (!ep || !endpointAllowed(ep)) return send(res, 400, { error: 'Unsupported push endpoint' }), true;
        if (!/^\d{2}:\d{2}$/.test(b.time || '') || !validTz(b.tz)) return send(res, 400, { error: 'Bad time or time zone' }), true;
        const wd = Number.isInteger(b.weeklyDay) && b.weeklyDay >= -1 && b.weeklyDay <= 6 ? b.weeklyDay : -1;
        db.prepare(`INSERT INTO push_subs (endpoint, user_id, time, tz, weekly_day, created) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, time = excluded.time, tz = excluded.tz, weekly_day = excluded.weekly_day, last_sent = NULL`).run(ep, user.id, b.time, b.tz, wd, now());
        addConsent(user.id, 'push_reminders', true);
        return send(res, 200, { ok: true }), true;
      }
      if (route === 'DELETE /api/push/subscribe') { const b = await readJson(req); db.prepare('DELETE FROM push_subs WHERE user_id = ? AND (endpoint = ? OR ? = 1)').run(user.id, String(b.endpoint || ''), b.all ? 1 : 0); return send(res, 200, { ok: true }), true; }
      if (route === 'POST /api/push/test') { const subs = db.prepare('SELECT endpoint FROM push_subs WHERE user_id = ?').all(user.id); const out = []; for (const s of subs) out.push(await sendPush(s.endpoint).catch(e => 'error: ' + e.message)); return send(res, 200, { sent: out }), true; }

      if (route === 'GET /api/consents') return send(res, 200, { consents: JSON.parse(user.consents || '[]'), research: !!user.research }), true;
      if (route === 'PUT /api/research') { const b = await readJson(req); db.prepare('UPDATE users SET research = ? WHERE id = ?').run(b.research ? 1 : 0, user.id); addConsent(user.id, 'research', !!b.research); return send(res, 200, { ok: true, research: !!b.research }), true; }

      // organisations
      if (route === 'GET /api/orgs') {
        const member = db.prepare('SELECT o.id, o.name, m.share, m.joined FROM org_members m JOIN orgs o ON o.id = m.org_id WHERE m.user_id = ?').all(user.id);
        const admin = db.prepare('SELECT id, name, code, created FROM orgs WHERE admin_user = ?').all(user.id);
        return send(res, 200, { member, admin }), true;
      }
      if (route === 'POST /api/orgs') {
        const b = await readJson(req); const name = String(b.name || '').trim().slice(0, 80);
        if (name.length < 2) return send(res, 400, { error: 'Enter your organisation’s name.' }), true;
        if (db.prepare('SELECT COUNT(*) n FROM orgs WHERE admin_user = ?').get(user.id).n >= 10) return send(res, 400, { error: 'Organisation limit reached.' }), true;
        const code = orgCode(); db.prepare('INSERT INTO orgs (name, code, admin_user, created) VALUES (?, ?, ?, ?)').run(name, code, user.id, now());
        return send(res, 201, { ok: true, code }), true;
      }
      if (route === 'POST /api/orgs/join') {
        const b = await readJson(req); const o = db.prepare('SELECT * FROM orgs WHERE code = ?').get(String(b.code || '').trim().toUpperCase());
        if (!o) return send(res, 404, { error: 'No organisation found with that code.' }), true;
        db.prepare('INSERT INTO org_members (org_id, user_id, share, joined) VALUES (?, ?, ?, ?) ON CONFLICT(org_id, user_id) DO UPDATE SET share = excluded.share').run(o.id, user.id, b.share === false ? 0 : 1, now());
        addConsent(user.id, 'org_share:' + o.id, b.share !== false);
        return send(res, 200, { ok: true, org: { id: o.id, name: o.name } }), true;
      }
      if (route === 'POST /api/orgs/leave') { const b = await readJson(req); db.prepare('DELETE FROM org_members WHERE org_id = ? AND user_id = ?').run(+b.orgId, user.id); addConsent(user.id, 'org_share:' + b.orgId, false); return send(res, 200, { ok: true }), true; }
      const sm = url.pathname.match(/^\/api\/orgs\/(\d+)\/stats$/);
      if (sm && req.method === 'GET') {
        const o = db.prepare('SELECT * FROM orgs WHERE id = ? AND admin_user = ?').get(+sm[1], user.id);
        if (!o) return send(res, 403, { error: 'Only the organisation’s admin can view its dashboard.' }), true;
        return send(res, 200, { org: { id: o.id, name: o.name, code: o.code }, stats: orgStats(o.id) }), true;
      }

      // counsellor booking
      if (route === 'GET /api/bookings') return send(res, 200, { bookings: db.prepare('SELECT id, provider_id, preferred, mode, status, created FROM bookings WHERE user_id = ? ORDER BY created DESC').all(user.id) }), true;
      if (route === 'POST /api/bookings') {
        const b = await readJson(req); const p = providers().find(x => x.id === b.providerId);
        if (!p) return send(res, 400, { error: 'Please choose a counsellor.' }), true;
        if (db.prepare("SELECT COUNT(*) n FROM bookings WHERE user_id = ? AND status = 'requested'").get(user.id).n >= 5) return send(res, 429, { error: 'You already have several pending requests.' }), true;
        let snapshot = null;
        if (b.shareReport) {
          const r = db.prepare("SELECT data FROM entries WHERE user_id = ? AND kind = 'assessment' ORDER BY ts DESC LIMIT 1").get(user.id);
          if (r) { const a = JSON.parse(r.data); snapshot = { date: a.date, instrument: a.instrument, score: a.score, band: a.band, safety: a.safety, composite: a.composite }; }
          addConsent(user.id, 'share_with_provider:' + p.id, true);
        }
        db.prepare('INSERT INTO bookings (user_id, provider_id, preferred, mode, note, snapshot, created) VALUES (?, ?, ?, ?, ?, ?, ?)').run(user.id, p.id, String(b.preferred || '').slice(0, 100), String(b.mode || '').slice(0, 20), String(b.note || '').slice(0, 1000), snapshot ? JSON.stringify(snapshot) : null, now());
        return send(res, 201, { ok: true }), true;
      }
      return false;
    }
  };
};

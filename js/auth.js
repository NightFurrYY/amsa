/* AMSA accounts: sign in / sign up / guest mode, and syncing the dashboard to the server.
 * With the AMSA server (server.js), data is stored per account and follows the user across devices.
 * Without it (static hosting), AMSA runs in guest mode and keeps data on this device.
 */
'use strict';
const Auth = { mode: null, user: null, prefs: {}, server: false };
const SYNC_KEYS = ['reflected', 'amy.name', 'activity', 'space', 'games', 'calmLog'];   // coins, rocket, game bests and calm log follow the account

async function apiCall(method, url, body) {
  const r = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  let data = {}; try { data = await r.json(); } catch (e) { }
  if (!r.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: r.status, field: data.field });
  return data;
}
const ageFromDob = dob => { if (!dob) return null; const [y, m, d] = dob.split('-').map(Number), t = new Date(); let a = t.getFullYear() - y; if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) a--; return a; };
const firstName = () => (Auth.user?.name || '').split(' ')[0];

/* ---------- server sync for History ---------- */
const Sync = {
  queue: [],
  load() { try { this.queue = JSON.parse(localStorage.getItem('amsa.u' + Auth.user.id + '.pending') || '[]'); } catch (e) { this.queue = []; } },
  persist() { try { localStorage.setItem('amsa.u' + Auth.user.id + '.pending', JSON.stringify(this.queue)); } catch (e) { } },
  push(entries) {
    if (Auth.mode !== 'user') return;
    const ids = new Set(entries.map(e => e.id));
    this.queue = this.queue.filter(e => !ids.has(e.id)).concat(entries); this.persist(); this.flush();
  },
  async flush() {
    if (this.busy) { this.again = true; return this.busyP; }
    if (!this.queue.length) return;
    let release; this.busyP = new Promise(r => release = r);
    this.busy = true; const batch = this.queue.slice(0, 500);
    try { await apiCall('POST', '/api/entries', { entries: batch }); const ids = new Set(batch.map(e => e.id)); this.queue = this.queue.filter(e => !ids.has(e.id)); this.persist(); }
    catch (e) { if (e.status === 401) { toast('Your session ended. Please sign in again.'); setTimeout(() => location.reload(), 1500); } else this.again = false; }
    this.busy = false; release();
    if (this.again) { this.again = false; if (this.queue.length) return this.flush(); }
    if (this.queue.length && !this._retry) this._retry = setTimeout(() => { this._retry = null; this.flush(); }, 15000);
  }
};
window.addEventListener('online', () => Sync.flush());
let prefsTimer = null;
function syncPref(k, v) {
  if (Auth.mode !== 'user' || !SYNC_KEYS.includes(k)) return;
  Auth.prefs[k] = v; clearTimeout(prefsTimer);
  prefsTimer = setTimeout(() => apiCall('PUT', '/api/prefs', { prefs: Auth.prefs }).catch(() => { }), 800);
}

/* ---------- session start ---------- */
async function enterAsUser(user, prefs) {
  Auth.mode = 'user'; Auth.user = user; Auth.prefs = prefs || {};
  NS = 'u' + user.id + '.';
  // hydrate synced prefs into this device's namespaced storage
  SYNC_KEYS.forEach(k => { if (Auth.prefs[k] !== undefined) store.setLocal(k, Auth.prefs[k]); });
  if (!store.get('amy.name')) store.set('amy.name', firstName());
  store.setLocal('onboarded', 'account');
  Sync.load();
  try { const r = await apiCall('GET', '/api/entries'); History.load(r.entries.concat(Sync.queue.filter(q => !r.entries.some(e => e.id === q.id)))); }
  catch (e) { History.load(store.get('cache', [])); toast('You’re offline. Showing your last synced data.'); }
  Sync.flush();
  try { localStorage.removeItem('amsa.guest'); } catch (e) { }
  renderAccountUI();
  startApp();
}
function continueAsGuest() {
  Auth.mode = 'guest'; Auth.user = null; NS = '';
  try { localStorage.setItem('amsa.guest', '1'); } catch (e) { }
  History.load(store.get('history', []));
  renderAccountUI();
  startApp();
}

async function bootAuth() {
  try { await apiCall('GET', '/api/health'); Auth.server = true; } catch (e) { Auth.server = false; }
  if (Auth.server) {
    try { const me = await apiCall('GET', '/api/me'); return enterAsUser(me.user, me.prefs); } catch (e) { /* not signed in */ }
  }
  let guest = false; try { guest = localStorage.getItem('amsa.guest') === '1'; } catch (e) { }
  if (guest && !location.hash.includes('signin')) return continueAsGuest();
  showAuth(Auth.server ? 'login' : 'offline');
}

/* ---------- auth screen ---------- */
function showAuth(tab) {
  hideAll(); $('authSection').style.display = 'block';
  document.body.classList.add('auth-mode');
  $('authOffline').hidden = tab !== 'offline';
  $('authForms').hidden = tab === 'offline';
  if (tab !== 'offline') switchAuthTab(tab);
}
function switchAuthTab(tab) {
  $('loginForm').hidden = tab !== 'login'; $('signupForm').hidden = tab !== 'signup';
  $('tabLogin').classList.toggle('active', tab === 'login'); $('tabSignup').classList.toggle('active', tab === 'signup');
  $('authError').textContent = '';
  setTimeout(() => (tab === 'login' ? $('loginEmail') : $('suName')).focus(), 30);
}
function authError(msg, field) {
  $('authError').textContent = msg;
  document.querySelectorAll('.auth-card .bad').forEach(el => el.classList.remove('bad'));
  const map = { name: 'suName', email: $('signupForm').hidden ? 'loginEmail' : 'suEmail', dob: 'suDob', password: $('signupForm').hidden ? 'loginPassword' : 'suPassword', confirm: 'suConfirm' };
  if (map[field]) { $(map[field]).classList.add('bad'); $(map[field]).focus(); }
}
function updateDobHint() {
  const a = ageFromDob($('suDob').value), h = $('dobHint');
  $('suGuardianRow').hidden = !(a !== null && a >= 11 && a < 18);
  if (a === null || isNaN(a)) { h.textContent = 'We use this to choose the right questionnaire for your age.'; return; }
  if (a < 11) h.textContent = 'AMSA is designed for ages 11 and over.';
  else if (a > 110) h.textContent = 'Please check the year.';
  else h.textContent = `You’re ${a}, so you’ll answer the ${a <= 16 ? 'YP-CORE (for ages 11–16)' : 'CORE-10 (for adults)'}.`;
}
function pwStrength() {
  const p = $('suPassword').value; let s = 0;
  if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^\w]/.test(p)) s++;
  const lv = [['', '#eeeaf5'], ['Weak', '#e0464f'], ['Fair', '#f28a4b'], ['Good', '#c9a400'], ['Strong', '#43b581'], ['Very strong', '#2f9e6a']][s];
  $('pwBar').style.width = (s * 20) + '%'; $('pwBar').style.background = lv[1]; $('pwLabel').textContent = p ? lv[0] : '';
}
function togglePw(id, btn) { const i = $(id); i.type = i.type === 'password' ? 'text' : 'password'; btn.textContent = i.type === 'password' ? 'Show' : 'Hide'; }

async function doLogin(ev) {
  ev.preventDefault();
  const email = $('loginEmail').value.trim(), password = $('loginPassword').value;
  if (!email || !password) return authError('Enter your email and password.', !email ? 'email' : 'password');
  const btn = ev.submitter || $('loginBtn'); btn.disabled = true; btn.textContent = 'Signing in…';
  try { const r = await apiCall('POST', '/api/login', { email, password }); document.body.classList.remove('auth-mode'); toast(`Welcome back, ${r.user.name.split(' ')[0]} 💜`); await enterAsUser(r.user, r.prefs); }
  catch (e) { authError(e.message, e.field); }
  btn.disabled = false; btn.textContent = 'Sign in';
}
async function doSignup(ev) {
  ev.preventDefault();
  const name = $('suName').value.trim(), dob = $('suDob').value, email = $('suEmail').value.trim(), password = $('suPassword').value;
  const age = ageFromDob(dob);
  if (name.length < 2) return authError('Please enter your name.', 'name');
  if (!dob || age === null || isNaN(age)) return authError('Please enter your date of birth.', 'dob');
  if (age < 11) return authError('AMSA is for ages 11 and over.', 'dob');
  if (!email) return authError('Please enter your email.', 'email');
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return authError('Password needs at least 8 characters, including a letter and a number.', 'password');
  if (password !== $('suConfirm').value) return authError('Passwords don’t match.', 'confirm');
  if (age < 18 && !$('suGuardian').checked) return authError('A parent or guardian must agree for users under 18.');
  if (!$('suTerms').checked) return authError('Please accept the Terms and Privacy notice.');
  const btn = $('signupBtn'); btn.disabled = true; btn.textContent = 'Creating account…';
  try {
    const r = await apiCall('POST', '/api/signup', { name, dob, email, password, guardian: $('suGuardian').checked, terms: true, research: $('suResearch').checked });
    document.body.classList.remove('auth-mode');
    // bring along anything saved in guest mode on this device
    let guestData = []; try { guestData = JSON.parse(localStorage.getItem('amsa.history') || '[]'); } catch (e) { }
    await enterAsUser(r.user, r.prefs);
    if (guestData.length) { importGuestData(true); }
    toast(`Welcome to AMSA, ${r.user.name.split(' ')[0]}! 🎉`);
    setTimeout(() => { if (A.running) return; $('amyPanel').classList.add('open'); amySay(`Hi ${r.user.name.split(' ')[0]}! 🎉 Welcome to AMSA. Your account is ready.\n\nA good first step: log today’s mood on your dashboard, then take your first AMSA assessment when you have 5 quiet minutes.`, ['Open dashboard', 'Start assessment', 'How does AMSA work?']); }, 900);
  } catch (e) { authError(e.message, e.field); }
  btn.disabled = false; btn.textContent = 'Create my account';
}
function guestEntries() { try { return JSON.parse(localStorage.getItem('amsa.history') || '[]'); } catch (e) { return []; } }
function importGuestData(silent) {
  const g = guestEntries(); if (!g.length || Auth.mode !== 'user') return;
  const have = new Set(History.all().map(e => e.id));
  const add = g.filter(e => !have.has(e.id));
  History.load(History.all().concat(add).sort((a, b) => a.ts - b.ts));
  Sync.push(add);
  try { localStorage.removeItem('amsa.history'); } catch (e) { }
  if (!silent) toast(`Added ${add.length} entries from this device to your account`);
  renderDashboard();
}

/* ---------- account UI ---------- */
function renderAccountUI() {
  const u = Auth.user;
  $('menuInitial').textContent = u ? u.name.trim()[0].toUpperCase() : '☰';
  $('menuBtn').classList.toggle('signed-in', !!u);
  $('drawerAccount').innerHTML = u
    ? `<div class="acct-avatar">${esc(u.name.trim()[0].toUpperCase())}</div><div><strong>${esc(u.name)}</strong><span>${esc(u.email)}</span></div>`
    : `<div class="acct-avatar">👤</div><div><strong>Guest</strong><span>Data stays on this device</span></div>`;
  $('acctItems').innerHTML = u
    ? `<button class="menu-item" onclick="openProfile()"><span>👤</span> Profile & account</button><button class="menu-item" onclick="signOut()"><span>🚪</span> Sign out</button>`
    : (Auth.server ? `<button class="menu-item" onclick="closeDrawer();showAuth('signup')"><span>✨</span> Create an account</button><button class="menu-item" onclick="closeDrawer();showAuth('login')"><span>🔑</span> Sign in</button>` : '');
}
async function signOut() {
  try { await Sync.flush(); await apiCall('POST', '/api/logout'); } catch (e) { }
  try { localStorage.removeItem('amsa.guest'); } catch (e) { }
  location.hash = ''; location.reload();
}
function openProfile() {
  closeDrawer(); const u = Auth.user; if (!u) return;
  const all = History.all();
  $('pfName').value = u.name; $('pfEmail').textContent = u.email;
  $('pfDob').textContent = parseDay(u.dob).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) + ` (age ${ageFromDob(u.dob)})`;
  $('pfSince').textContent = new Date(u.created).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  $('pfStats').textContent = `${all.filter(e => e.kind === 'assessment').length} assessments · ${all.filter(e => e.kind === 'checkin').length} check-ins · ${all.filter(e => e.kind === 'selftest').length} self-tests`;
  $('pfResearch').checked = !!u.research; $('pfConsents').textContent = '';
  $('pfDelete').hidden = true; $('pfDeletePw').value = ''; $('pfMsg').textContent = '';
  $('profileModal').classList.add('show');
}
function closeProfile() { $('profileModal').classList.remove('show'); }
async function saveProfile() {
  try { const r = await apiCall('PUT', '/api/profile', { name: $('pfName').value }); Auth.user = r.user; store.set('amy.name', firstName()); renderAccountUI(); $('pfMsg').textContent = 'Saved ✓'; renderDashboard(); }
  catch (e) { $('pfMsg').textContent = e.message; }
}
async function deleteAccount() {
  if ($('pfDelete').hidden) { $('pfDelete').hidden = false; $('pfDeletePw').focus(); return; }
  try {
    await apiCall('DELETE', '/api/account', { password: $('pfDeletePw').value });
    try { Object.keys(localStorage).filter(k => k.startsWith('amsa.u' + Auth.user.id + '.')).forEach(k => localStorage.removeItem(k)); } catch (e) { }
    toast('Your account and all its data were deleted.'); setTimeout(() => { location.hash = ''; location.reload(); }, 1200);
  } catch (e) { $('pfMsg').textContent = e.message; }
}

bootAuth();

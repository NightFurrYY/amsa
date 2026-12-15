/* AMSA client features: reminders (push + calendar), counsellor booking, organisations, research consent. */
'use strict';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const needAccount = what => { if (Auth.user) return false; if (Auth.server) { toast(`Create a free account to use ${what}.`); showAuth('signup'); } else toast(`${what} needs the AMSA server.`); return true; };

/* ======================= REMINDERS ======================= */
function reminderPrefs() { return store.get('reminders', { time: '20:00', weeklyDay: 0, push: false }); }
function renderReminders() {
  const r = reminderPrefs();
  $('remTime').value = r.time; $('remDay').value = String(r.weeklyDay);
  const pushOk = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const st = $('remStatus');
  if (!Auth.user) st.textContent = 'Calendar reminders work for everyone. Sign in to get phone and browser notifications.';
  else if (!pushOk) st.textContent = 'This browser doesn’t support notifications. On iPhone, add AMSA to your Home Screen first (Share → Add to Home Screen). Calendar reminders work everywhere.';
  else st.textContent = r.push ? `🔔 Notifications on: daily at ${r.time}${r.weeklyDay >= 0 ? `, with the weekly assessment on ${DAYS[r.weeklyDay]}s` : ''}. We skip the reminder on days you’ve already checked in.` : 'Notifications are off.';
  $('remPushBtn').textContent = r.push ? 'Update notifications' : '🔔 Turn on notifications';
  $('remOffBtn').hidden = !r.push;
}
function saveReminderPrefs() { const r = { ...reminderPrefs(), time: $('remTime').value || '20:00', weeklyDay: +$('remDay').value }; store.setLocal('reminders', r); return r; }
const b64ToBytes = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function enablePush() {
  if (needAccount('notifications')) return;
  const r = saveReminderPrefs();
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Notifications aren’t supported in this browser.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them in your browser settings.');
    const reg = await navigator.serviceWorker.ready;
    const { key } = await apiCall('GET', '/api/push/key');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    await apiCall('POST', '/api/push/subscribe', { subscription: sub.toJSON(), time: r.time, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, weeklyDay: r.weeklyDay });
    store.setLocal('reminders', { ...r, push: true }); toast('Reminders on 🔔'); renderReminders();
  } catch (e) { toast(e.message || 'Couldn’t turn on notifications'); $('remStatus').textContent = e.message; }
}
async function disablePush() {
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); await apiCall('DELETE', '/api/push/subscribe', { endpoint: sub?.endpoint || '', all: !sub }); await sub?.unsubscribe(); } catch (e) { }
  store.setLocal('reminders', { ...reminderPrefs(), push: false }); toast('Notifications off'); renderReminders();
}
function downloadCalendar() {
  const r = saveReminderPrefs(), [h, m] = r.time.split(':'), d = new Date(), pad2 = n => String(n).padStart(2, '0');
  const ymd = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`, stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const url = location.origin + location.pathname;
  const ev = (uid, summary, rule, desc) => ['BEGIN:VEVENT', `UID:${uid}@amsa`, `DTSTAMP:${stamp}`, `DTSTART:${ymd}T${h}${m}00`, 'DURATION:PT5M', rule, `SUMMARY:${summary}`, `DESCRIPTION:${desc} ${url}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${summary}`, 'END:VALARM', 'END:VEVENT'];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AMSA//Reminders//EN', 'CALSCALE:GREGORIAN',
    ...ev('daily-checkin', 'AMSA daily check-in 💜', 'RRULE:FREQ=DAILY', 'Log today’s mood in 20 seconds:')];
  if (r.weeklyDay >= 0) lines.push(...ev('weekly-assessment', 'AMSA weekly assessment 🧠', `RRULE:FREQ=WEEKLY;BYDAY=${['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][r.weeklyDay]}`, 'Take your 5-minute weekly assessment:'));
  lines.push('END:VCALENDAR');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' })); a.download = 'AMSA-reminders.ics'; document.body.appendChild(a); a.click(); a.remove();
  toast('Open the file to add the reminders to your calendar');
}

/* ======================= TALK TO A PROFESSIONAL ======================= */
let providerCache = null;
async function renderSupport() {
  const last = History.of('assessment').pop();
  $('supportLast').innerHTML = last ? `Your latest result: <b>${esc(last.band)}</b> (${esc(last.instrument)} ${last.score}/40, ${fmtDay(last.date)}). <button class="mini" onclick="downloadAssessmentReport('${esc(last.id)}')">📄 Report for your counsellor</button>` : 'Tip: take an AMSA assessment first. You can then share your report with the counsellor.';
  if (!Auth.server) { $('providerList').innerHTML = '<p class="empty-note">Booking needs the AMSA server. You can still call the free services above.</p>'; return; }
  try { providerCache = (await apiCall('GET', '/api/providers')).providers; } catch (e) { providerCache = []; }
  $('providerList').innerHTML = providerCache.length ? providerCache.map(p => `<div class="provider">
      <div class="prov-avatar">${esc((p.name || '?').trim()[0])}</div>
      <div class="prov-body"><strong>${esc(p.name)}</strong><span>${esc(p.title || '')}</span>
        <div class="test-meta">${(p.languages || []).map(l => `<span class="meta">${esc(l)}</span>`).join('')}${(p.modes || []).map(m => `<span class="meta">${esc(m)}</span>`).join('')}${p.fee ? `<span class="meta">${esc(p.fee)}</span>` : ''}</div>
        ${p.about ? `<p>${esc(p.about)}</p>` : ''}</div>
      <button class="primary" onclick="openBooking('${esc(p.id)}')">Request a session</button></div>`).join('')
    : '<p class="empty-note">Partner counsellors will be listed here soon. In the meantime, Tele-MANAS (14416) offers free counselling and can refer you to services near you.</p>';
  if (Auth.user) {
    try {
      const { bookings } = await apiCall('GET', '/api/bookings');
      $('myBookings').innerHTML = bookings.length ? '<h3 style="margin:18px 0 8px">Your requests</h3>' + bookings.map(b => `<div class="answer-row"><div class="answer-question">${esc(providerCache.find(p => p.id === b.provider_id)?.name || b.provider_id)} · ${esc(b.mode || '')} · ${esc(b.preferred || '')}</div><div class="answer-response"><span class="pill ${b.status === 'confirmed' || b.status === 'completed' ? 'green' : b.status === 'cancelled' ? 'grey' : 'yellow'}">${esc(b.status)}</span> sent ${new Date(b.created).toLocaleDateString()}</div></div>`).join('') : '';
    } catch (e) { }
  }
}
function openBooking(id) {
  if (needAccount('booking')) return;
  const p = providerCache.find(x => x.id === id); if (!p) return;
  $('bkProvider').value = id; $('bkTitle').textContent = 'Request a session with ' + p.name;
  $('bkMode').innerHTML = (p.modes?.length ? p.modes : ['video', 'phone', 'in person']).map(m => `<option>${esc(m)}</option>`).join('');
  $('bkShare').checked = !!History.of('assessment').length; $('bkShare').disabled = !History.of('assessment').length;
  $('bkMsg').textContent = ''; $('bookingModal').classList.add('show');
}
function closeBooking() { $('bookingModal').classList.remove('show'); }
async function submitBooking(ev) {
  ev.preventDefault();
  try {
    await apiCall('POST', '/api/bookings', { providerId: $('bkProvider').value, preferred: $('bkWhen').value, mode: $('bkMode').value, note: $('bkNote').value, shareReport: $('bkShare').checked });
    closeBooking(); toast('Request sent. The counsellor’s team will contact you to confirm.'); renderSupport();
  } catch (e) { $('bkMsg').textContent = e.message; }
}

/* ======================= ORGANISATIONS (B2B) ======================= */
async function renderOrg() {
  if (!Auth.user) { $('orgBody').innerHTML = `<div class="dash-card"><h3>Organisations need an account</h3><p class="sub">Join your college or workplace programme with an account.</p>${Auth.server ? '<button class="primary" onclick="showAuth(\'signup\')">Create a free account</button>' : ''}</div>`; return; }
  $('orgBody').innerHTML = '<p class="empty-note">Loading…</p>';
  let data; try { data = await apiCall('GET', '/api/orgs'); } catch (e) { $('orgBody').innerHTML = '<p class="empty-note">Couldn’t load organisations.</p>'; return; }
  const member = data.member.map(o => `<div class="answer-row" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><div><b>${esc(o.name)}</b><div style="font-size:12px;color:var(--muted)">${o.share ? 'Sharing anonymised trends' : 'Member, not sharing'} · joined ${new Date(o.joined).toLocaleDateString()}</div></div><button class="secondary" style="margin:0" onclick="leaveOrg(${o.id})">Leave</button></div>`).join('');
  $('orgBody').innerHTML = `
    <div class="dash-grid">
      <div class="dash-card"><h3>Join your organisation</h3><div class="sub">Your college or employer gives you a code like AMSA-7K2Q9P.</div>
        <div class="field"><input id="orgCode" placeholder="AMSA-XXXXXX" maxlength="11" style="text-transform:uppercase"></div>
        <label class="check"><input type="checkbox" id="orgShare" checked><span>Include my check-ins and scores in <b>anonymised group trends</b>. Your organisation never sees your name, answers or individual results, and groups smaller than 5 people are never shown.</span></label>
        <button class="primary" style="margin:6px 0 0" onclick="joinOrg()">Join</button><div class="auth-error" id="orgMsg"></div>
        ${member ? '<h3 style="margin-top:16px">Your organisations</h3>' + member : ''}
      </div>
      <div class="dash-card"><h3>For colleges & employers</h3><div class="sub">Create a programme, share the join code, and see anonymised wellbeing trends to plan support.</div>
        <div class="field"><input id="orgName" placeholder="Organisation name, e.g. Acme College" maxlength="80"></div>
        <button class="secondary" style="margin:0" onclick="createOrg()">Create organisation</button>
        <div class="small-legal">Only aggregates of at least ${5} consenting members are shown. Individual data is never shown to the organisation.</div>
      </div>
    </div>
    <div id="orgAdmin">${data.admin.map(o => `<div class="dash-card" style="margin-top:16px" id="orgStats${o.id}"><h3>${esc(o.name)}</h3><div class="sub">Loading dashboard…</div></div>`).join('')}</div>`;
  data.admin.forEach(o => loadOrgStats(o.id));
}
async function loadOrgStats(id) {
  const el = $('orgStats' + id);
  try {
    const { org, stats: s } = await apiCall('GET', `/api/orgs/${id}/stats`);
    const head = `<h3>${esc(org.name)}: organisation dashboard</h3><div class="sub">Join code <b style="font-size:15px;letter-spacing:1px">${esc(org.code)}</b> · ${s.members} members · ${s.sharing} sharing anonymised trends · last 30 days</div>`;
    if (s.insufficient) { el.innerHTML = head + `<p class="empty-note">Trends appear once at least ${s.minGroup} members share their data (now ${s.sharing}). This protects everyone’s privacy. Share the join code to invite people.</p>`; return; }
    const kpi = (l, v, sub) => `<div class="kpi"><small>${l}</small><strong>${v ?? '–'}</strong><em>${sub}</em></div>`;
    el.innerHTML = head + `<div class="kpi-grid">${kpi('Active members', s.activeMembers, 'used AMSA in 30 days')}${kpi('Average mood', s.checkins ? s.checkins.mood + ' / 5' : '–', s.checkins ? s.checkins.count + ' check-ins' : 'not enough data')}${kpi('Above clinical cut-off', s.assessments ? s.assessments.aboveCutoffPct + '%' : '–', s.assessments ? 'of ' + s.assessments.count + ' assessments' : 'not enough data')}${kpi('Average WHO-5', s.who5 ?? '–', 'wellbeing, 0–100')}</div>
      <div class="dash-grid"><div class="dash-card"><h3>Weekly mood & stress</h3><div class="chart-box"><canvas id="orgWeek${id}"></canvas></div></div><div class="dash-card"><h3>Distress bands</h3><div class="chart-box"><canvas id="orgBand${id}"></canvas></div></div></div>
      <div class="weekly">${s.assessments && s.assessments.aboveCutoffPct >= 30 ? `<b>${s.assessments.aboveCutoffPct}%</b> of recent assessments are above the clinical cut-off. Consider promoting counselling services and checking workload or exam pressure.` : 'Trends look stable. Keep promoting daily check-ins and the support services you offer.'} Weeks with fewer than 5 contributors are hidden.</div>`;
    makeChart('orgWeek' + id, { type: 'line', data: { labels: s.weeks.map(w => 'Week ' + w.week), datasets: [{ label: 'Mood', data: s.weeks.map(w => w.mood), borderColor: PAL.purple, tension: .3, spanGaps: true }, { label: 'Stress', data: s.weeks.map(w => w.stress), borderColor: PAL.orange, borderDash: [4, 4], tension: .3, spanGaps: true }] }, options: { scales: { y: { min: 1, max: 5 } } } });
    const order = ['Healthy', 'Low Level', 'Mild', 'Moderate', 'Moderate-to-Severe', 'Severe'], bands = s.assessments?.bands || {};
    makeChart('orgBand' + id, { type: 'bar', data: { labels: order, datasets: [{ label: 'Assessments', data: order.map(b => bands[b] || 0), backgroundColor: ['#9fe0c0', '#c8eedb', '#ffe08a', '#ffc27a', '#ff9fa8', '#e0464f'], borderRadius: 6 }] }, options: { plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#77718a' } }, y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0, color: '#77718a' }, grid: { color: PAL.grid } } } } });
  } catch (e) { el.innerHTML = `<p class="empty-note">${esc(e.message)}</p>`; }
}
async function joinOrg() {
  try { const r = await apiCall('POST', '/api/orgs/join', { code: $('orgCode').value, share: $('orgShare').checked }); toast('Joined ' + r.org.name); renderOrg(); }
  catch (e) { $('orgMsg').textContent = e.message; }
}
async function leaveOrg(id) { try { await apiCall('POST', '/api/orgs/leave', { orgId: id }); toast('You left the organisation'); renderOrg(); } catch (e) { toast(e.message); } }
async function createOrg() {
  try { const r = await apiCall('POST', '/api/orgs', { name: $('orgName').value }); toast('Created. Share the code ' + r.code); renderOrg(); }
  catch (e) { toast(e.message); }
}

/* ======================= RESEARCH CONSENT ======================= */
async function setResearch(on) {
  try { await apiCall('PUT', '/api/research', { research: on }); Auth.user.research = on; toast(on ? 'Thank you for supporting research 💜' : 'You’ve left the research programme'); }
  catch (e) { toast(e.message); $('pfResearch').checked = !on; }
}
async function showConsents() {
  try {
    const { consents } = await apiCall('GET', '/api/consents');
    $('pfConsents').innerHTML = consents.slice().reverse().map(c => `<div>${c.granted ? '✅' : '⛔'} ${esc(c.type.replace(/_/g, ' '))} · v${esc(c.version)} · ${new Date(c.at).toLocaleString()}</div>`).join('') || 'No records.';
  } catch (e) { $('pfConsents').textContent = e.message; }
}

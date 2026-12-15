/* AMSA — Artificial Mental State Analyzer
 * All processing happens in the browser. Nothing is sent to a server.
 */
'use strict';

/* ======================= UTILITIES ======================= */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmtDay = k => parseDay(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let NS = ''; // per-account namespace for this device's storage ('' = guest)
const store = {
  get(k, def) { try { const v = localStorage.getItem('amsa.' + NS + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
  setLocal(k, v) { try { localStorage.setItem('amsa.' + NS + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  set(k, v) { const ok = this.setLocal(k, v); if (typeof syncPref === 'function') syncPref(k, v); return ok; }
};

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ======================= HISTORY (local only) ======================= */
// One list in memory. Guests: persisted to this device. Accounts: synced to the server (with an offline cache).
const History = {
  _list: [],
  load(list) { this._list = Array.isArray(list) ? list : []; this._persist(); if (typeof Rewards !== 'undefined') setTimeout(() => Rewards.resync(), 0); },
  all() { return this._list; },
  _persist() { if (typeof Auth !== 'undefined' && Auth.mode === 'user') store.setLocal('cache', this._list); else store.setLocal('history', this._list); },
  _sync(entries) { if (typeof Auth !== 'undefined' && Auth.mode === 'user') Sync.push(entries); },
  save(list) { this._list = list; this._persist(); if (typeof Rewards !== 'undefined') setTimeout(() => Rewards.changed(), 0); },
  clear() { this._list = []; this._persist(); if (typeof Auth !== 'undefined' && Auth.mode === 'user') { Sync.queue = []; Sync.persist(); apiCall('DELETE', '/api/entries').catch(() => toast('Couldn’t reach the server. Try again.')); } },
  add(entry) { const l = this.all(); entry.id = Date.now() + '-' + Math.random().toString(36).slice(2, 7); entry.ts = Date.now(); entry.date = entry.date || dayKey(); l.push(entry); this.save(l); this._sync([entry]); return entry; },
  checkins() { return this.all().filter(e => e.kind === 'checkin'); },
  checkin(date) { return this.checkins().find(e => e.date === date); },
  upsertCheckin(date, data) {
    const l = this.all(); const i = l.findIndex(e => e.kind === 'checkin' && e.date === date);
    if (i >= 0) { l[i] = { ...l[i], ...data, ts: Date.now() }; this.save(l); this._sync([l[i]]); return l[i]; }
    return this.add({ kind: 'checkin', date, ...data });
  },
  of(kind, sub) { return this.all().filter(e => e.kind === kind && (!sub || e.test === sub)); }
};

/* ======================= CRISIS RESOURCES ======================= */
function getResources() {
  const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
  const india = /Kolkata|Calcutta/.test(tz);
  const list = [];
  if (india) {
    list.push({ name: 'Tele-MANAS (Govt. of India)', desc: 'Free, 24×7 mental-health support in 20 languages · 14416 or 1-800-891-4416', tel: '14416', label: 'Call 14416' });
    list.push({ name: 'Emergency (India)', desc: 'Police, ambulance and fire · 112', tel: '112', label: 'Call 112' });
    const age = (typeof Auth !== 'undefined' && Auth.user) ? ageFromDob(Auth.user.dob) : (A.age || null);
    if (age !== null && age < 18) list.splice(1, 0, { name: 'Childline (for under-18s)', desc: 'Free, 24×7 help for children and young people in India · 1098', tel: '1098', label: 'Call 1098' });
  } else {
    list.push({ name: 'Emergency services', desc: 'If you are in immediate danger, call your local emergency number (e.g. 112, 911 or 999).', tel: '112', label: 'Call 112' });
  }
  list.push({ name: 'Find a Helpline', desc: 'Free, confidential helplines in over 130 countries · findahelpline.com', href: 'https://findahelpline.com', label: 'Open' });
  return list;
}
function renderResources() {
  const html = getResources().map(r => `<div class="resource"><div><strong>${esc(r.name)}</strong><span>${esc(r.desc)}</span></div>
    <a href="${r.tel ? 'tel:' + r.tel : esc(r.href)}" ${r.href ? 'target="_blank" rel="noopener"' : ''}>${esc(r.label)}</a></div>`).join('');
  document.querySelectorAll('[data-resources]').forEach(el => el.innerHTML = html);
}
function openHelp() { $('helpModal').classList.add('show'); }
function closeHelp() { $('helpModal').classList.remove('show'); }

/* ======================= AVATAR ======================= */
const AVATAR_SVG = `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
<defs><linearGradient id="ag" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efe9ff"/><stop offset="1" stop-color="#ffe3f0"/></linearGradient></defs>
<rect width="64" height="64" fill="url(#ag)"/>
<line x1="32" y1="8" x2="32" y2="15" stroke="#7c5cff" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="7" r="3.2" fill="#ff8fbd"/>
<path d="M12 36c0-14 9-22 20-22s20 8 20 22c0 3-1 6-3 8H15c-2-2-3-5-3-8z" fill="#6b4fd8"/>
<rect x="16" y="20" width="32" height="30" rx="14" fill="#fff"/>
<rect x="19" y="27" width="26" height="11" rx="5.5" fill="#2b2160"/>
<circle cx="26" cy="32.5" r="2.6" fill="#7ef0ff"/><circle cx="38" cy="32.5" r="2.6" fill="#7ef0ff"/>
<path d="M27 43c3 2.4 7 2.4 10 0" stroke="#ff8fbd" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<circle cx="20.5" cy="41" r="2" fill="#ffc4dc"/><circle cx="43.5" cy="41" r="2" fill="#ffc4dc"/>
<path d="M16 30c0-9 6-14 16-14 7 0 12 3 14 8-6-2-14-1-20 3-3 2-7 3-10 3z" fill="#7c5cff"/>
<rect x="22" y="50" width="20" height="10" rx="4" fill="#b9a7ff"/></svg>`;
function renderAvatars() { document.querySelectorAll('[data-avatar]').forEach(el => el.innerHTML = AVATAR_SVG); }

/* ======================= NAVIGATION ======================= */
const SECTIONS = { home: 'homeScreen', tests: 'testsSection', insights: 'insightsSection', dashboard: 'dashboardSection', support: 'supportSection', org: 'orgSection', space: 'spaceSection', calm: 'calmSection', games: 'gamesSection', iq: 'iqSection' };
function hideAll() {
  Object.values(SECTIONS).forEach(id => $(id).style.display = 'none');
  ['agePanel', 'assessment', 'analysis', 'authSection'].forEach(id => $(id).style.display = 'none');
}
function showSection(name) {
  if (A.running) { toast('Finish or stop the assessment first.'); return; }
  hideAll(); closeDrawer();
  $(SECTIONS[name] || SECTIONS.home).style.display = 'block';
  if (name === 'dashboard') renderDashboard();
  if (name === 'insights') renderInsight();
  if (name === 'support') { renderResources(); renderSupport(); }
  if (name === 'org') renderOrg();
  renderFeature(name);
  if (typeof applyLang === 'function') applyLang();
  try { history.replaceState(null, '', name === 'home' ? location.pathname : '#' + name); } catch (e) { }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function goHome() { showSection('home'); }
// coins & rocket, calm corner, mind games and the IQ test render when opened
function renderFeature(name) {
  if (name === 'space' && typeof Space !== 'undefined') Space.render();
  if (name === 'calm' && typeof Calm !== 'undefined') Calm.render();
  if (name === 'games' && typeof Games !== 'undefined') Games.render();
  if (name === 'iq' && typeof IQ !== 'undefined') IQ.render();
}
function openDrawer() { $('drawer').classList.add('open'); $('drawerBackdrop').classList.add('open'); }
function closeDrawer() { $('drawer').classList.remove('open'); $('drawerBackdrop').classList.remove('open'); }

/* ======================= LEGAL & ONBOARDING ======================= */
function openLegal(tab) { closeDrawer(); $('legalModal').classList.add('show'); showLegalTab(tab || 'terms'); }
function closeLegal() { $('legalModal').classList.remove('show'); }
function showLegalTab(tab) {
  ['terms', 'eula', 'privacy'].forEach(t => {
    $('legal' + t[0].toUpperCase() + t.slice(1)).style.display = t === tab ? 'block' : 'none';
    $(t + 'Tab').classList.toggle('active', t === tab);
  });
}
function finishOnboarding() { store.set('onboarded', dayKey()); $('onboardModal').classList.remove('show'); }

/* ======================= QUESTIONNAIRES ======================= */
// YP-CORE (ages 11–16) and CORE-10 (17+) © CORE System Trust — items reproduced unchanged.
const youthQuestions = [
  { text: "I've felt edgy or nervous" },
  { text: "I haven't felt like talking to anyone" },
  { text: "I've felt able to cope when things go wrong", reverse: true },
  { text: "I've thought of hurting myself", safetyItem: true },
  { text: "There's been someone I felt able to ask for help", reverse: true },
  { text: "My thoughts and feelings distressed me" },
  { text: "My problems have felt too much for me" },
  { text: "It's been hard to go to sleep or stay asleep" },
  { text: "I've felt unhappy" },
  { text: "I've done all the things I wanted to", reverse: true }
];
const adultQuestions = [
  { text: 'I have felt tense, anxious or nervous' },
  { text: 'I have felt I have someone to turn to for support when needed', reverse: true },
  { text: 'I have felt able to cope when things go wrong', reverse: true },
  { text: 'Talking to people has felt too much for me' },
  { text: 'I have felt panic or terror' },
  { text: 'I made plans to end my life', safetyItem: true },
  { text: 'I have had difficulty getting to sleep or staying asleep' },
  { text: 'I have felt despairing or hopeless' },
  { text: 'I have felt unhappy' },
  { text: 'Unwanted images or memories have been distressing me' }
];
const responseOptions = ['Not at all', 'Only occasionally', 'Sometimes', 'Often', 'Most or all of the time'];

const BANDS = [
  { max: 5, name: 'Healthy', flag: 'green' },
  { max: 10, name: 'Low Level', flag: 'green' },
  { max: 14, name: 'Mild', flag: 'yellow' },
  { max: 19, name: 'Moderate', flag: 'yellow' },
  { max: 24, name: 'Moderate-to-Severe', flag: 'red' },
  { max: 40, name: 'Severe', flag: 'red' }
];
const bandOf = s => BANDS.find(b => s <= b.max);

/* ======================= ASSESSMENT STATE ======================= */
const A = {
  running: false, age: null, group: null, questions: adultQuestions, q: 0,
  answers: [], recordings: [], voice: [], faceSamples: [],
  stream: null, recorder: null, chunks: [], recStart: 0, timer: null, faceTimer: null,
  audioCtx: null, analyser: null, meterRaf: null, pending: [], voiceModel: null, faceReady: false, shownSupport: false
};

function detectAge() {
  const age = parseInt($('ageInput').value, 10);
  document.querySelectorAll('.age-group').forEach(g => g.classList.remove('selected'));
  A.age = null; A.group = null;
  const msg = $('ageMessage');
  if (isNaN(age)) { msg.textContent = ''; }
  else if (age < 11) { msg.textContent = 'AMSA assessments are designed for ages 11 and over. Please speak with a parent, teacher or doctor.'; }
  else if (age > 100) { msg.textContent = 'Please enter an age between 11 and 100.'; }
  else {
    A.age = age;
    A.group = age <= 16 ? '11-16' : age <= 35 ? '17-35' : age <= 60 ? '36-60' : '61-100';
    $({ '11-16': 'group11', '17-35': 'group17', '36-60': 'group36', '61-100': 'group61' }[A.group]).classList.add('selected');
    msg.textContent = age <= 16 ? 'You will answer the YP-CORE, a 10-item questionnaire for young people.' : 'You will answer the CORE-10, a 10-item questionnaire for adults.';
  }
  updateContinue();
}
function selectAgeGroup(g) {
  if (Auth.user) { toast('Your age comes from your date of birth in your profile.'); return; }
  const min = parseInt(g, 10);
  const cur = parseInt($('ageInput').value, 10);
  const [lo, hi] = g.split('-').map(Number);
  if (isNaN(cur) || cur < lo || cur > hi) $('ageInput').value = min;
  detectAge();
}
function updateContinue() {
  const minor = A.age !== null && A.age < 18;
  $('guardianNote').classList.toggle('show', minor);
  const ok = A.age !== null && $('consentTerms').checked && (!minor || $('consentGuardian').checked);
  $('continueButton').disabled = !ok;
}
function showAssessmentIntro() {
  if (A.running) return;
  hideAll(); closeDrawer();
  $('agePanel').style.display = 'block';
  prewarmVision();
  const u = typeof Auth !== 'undefined' && Auth.user;
  $('ageInput').readOnly = !!u;
  if (u) {
    $('ageInput').value = ageFromDob(u.dob); detectAge();
    if (u.guardian) $('consentGuardian').checked = true;
    $('ageMessage').textContent += ` (from your date of birth, ${parseDay(u.dob).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })})`;
    updateContinue();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function continueFromAge() {
  if (A.age === null) return;
  Object.assign(A, {
    running: true, q: 0, answers: [], recordings: [], voice: [], faceSamples: [], shownSupport: false, pending: [], changes: 0,
    behaviourOn: $('consentAV').checked && !!$('behaviourToggle')?.checked && typeof AMSABehaviour !== 'undefined',
    questions: A.age <= 16 ? youthQuestions : adultQuestions
  });
  A.recordings.forEach(r => URL.revokeObjectURL(r.url));
  hideAll();
  $('amyPanel').classList.remove('open'); // keep the questions clear
  $('assessment').style.display = 'block';
  $('inlineSupport').classList.remove('show');
  renderQuestion();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  loadModels();
  $('behaviourModelStatus').textContent = A.behaviourOn ? 'Waiting for camera…' : 'Off';
  if ($('consentAV').checked) await startMedia(); else mediaUnavailable('Camera and microphone are off because you didn’t give consent.');
}

async function startMedia() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('not supported');
    A.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    try { A.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e2) { A.stream = null; }
  }
  const hasVideo = !!A.stream?.getVideoTracks().length, hasAudio = !!A.stream?.getAudioTracks().length;
  $('camStatus').textContent = hasVideo ? 'ACTIVE' : 'UNAVAILABLE';
  $('micStatus').textContent = hasAudio ? 'ACTIVE' : 'UNAVAILABLE';
  $('camStatus').style.color = hasVideo ? '' : '#a3202a';
  $('micStatus').style.color = hasAudio ? '' : '#a3202a';
  $('liveIndicator').style.display = hasVideo ? '' : 'none';
  if (hasVideo) { $('video').srcObject = A.stream; startVision(); }
  else if (A.behaviourOn) $('behaviourModelStatus').textContent = 'Needs the camera';
  if (hasAudio) { startMeter(); ensureRecording(); }
  if (!hasVideo || !hasAudio) mediaUnavailable(!A.stream ? 'Camera/microphone permission was blocked or this browser doesn’t allow it.' : (!hasVideo ? 'No camera found.' : 'No microphone found.'));
  updateRecordStatus();
}
function mediaUnavailable(reason) {
  if (!A.stream) { $('camStatus').textContent = 'OFF'; $('micStatus').textContent = 'OFF'; $('liveIndicator').style.display = 'none'; }
  $('fallbackBox').classList.add('show');
  $('fallbackMsg').textContent = reason + ' You can still complete the questionnaire.';
  setEmotionChip('Camera off', '');
  updateRecordStatus();
}
function stopMedia() {
  if (typeof AMSAVision !== 'undefined') AMSAVision.stop();
  if (typeof AMSABehaviour !== 'undefined') AMSABehaviour.stop();
  cancelAnimationFrame(A.meterRaf);
  if (A.recorder && A.recorder.state !== 'inactive') try { A.recorder.stop(); } catch (e) { }
  clearInterval(A.timer);
  A.stream?.getTracks().forEach(t => t.stop()); A.stream = null;
  try { A.audioCtx?.close(); } catch (e) { } A.audioCtx = null;
  $('video').srcObject = null;
}

/* ---------- Model loading ---------- */
// The face CNN and the Behaviour Marker models load and run in a background thread (js/vision.js), so the page
// never freezes while they download and compile. They start warming up on the consent screen.
function prewarmVision() {
  if (typeof AMSAVision === 'undefined') return;
  AMSAVision.warm({ beh: !!$('behaviourToggle')?.checked && typeof AMSABehaviour !== 'undefined' });
}
let visionWatched = false;
function watchVision() {
  if (visionWatched || typeof AMSAVision === 'undefined') return;
  visionWatched = true;
  AMSAVision.onStatus(st => {
    A.faceReady = st.face === 'ready';
    const where = st.thread === 'worker' ? ', background thread' : '';
    $('faceModelStatus').textContent = st.face === 'ready' ? `Ready (${st.backend || 'webgl'}${where})` : st.face === 'failed' ? 'Unavailable' : st.face === 'loading' ? 'Loading…' : $('faceModelStatus').textContent;
    if (A.running && A.behaviourOn) {
      if (st.beh === 'failed') AMSABehaviour.unavailable();
      else if (st.beh === 'loading' && AMSABehaviour.status === 'loading') $('behaviourModelStatus').textContent = 'Getting ready… (questions can start now)';
    }
  });
}
let modelsPromise = null;
function loadModels() {
  watchVision();
  if (typeof AMSAVision !== 'undefined') AMSAVision.warm({ beh: A.behaviourOn });
  else $('faceModelStatus').textContent = 'Unavailable';
  if (modelsPromise) return modelsPromise;
  modelsPromise = (async () => {
    // Voice: trained MFCC classifier if present, else prosody markers
    try {
      const r = await fetch('models/voice/voice-model.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error('no model');
      const m = await r.json();
      if (!AMSAVoice.supports(m)) throw new Error('bad model');
      A.voiceModel = m;
      $('voiceModelStatus').textContent = 'Trained voice model (' + m.classes.length + ' emotions' + (m.members ? ', ' + m.members.length + '-network ensemble' : '') + (m.testAccuracy ? ', ' + Math.round(m.testAccuracy * 1000) / 10 + '% on unseen voices' : '') + ')';
    } catch (e) {
      A.voiceModel = null;
      $('voiceModelStatus').textContent = typeof Meyda !== 'undefined' ? 'Ready (MFCC + prosody markers)' : 'Unavailable';
    }
  })();
  return modelsPromise;
}

/* ---------- Facial expression loop ---------- */
const EXPR_LABELS = { neutral: 'Neutral', happy: 'Happy', sad: 'Sad', angry: 'Angry', fearful: 'Fearful', disgusted: 'Disgusted', surprised: 'Surprised' };
const EXPR_COLORS = { neutral: '#9b8fac', happy: '#43b581', sad: '#3298f2', angry: '#e0464f', fearful: '#ff9b62', disgusted: '#8a6200', surprised: '#40c9d8' };
function setEmotionChip(label, conf, key) {
  const c = $('amyEmotion');
  c.querySelector('.emotion-value').textContent = label;
  c.querySelector('.emotion-confidence').textContent = conf ? conf : '';
  c.querySelector('.emotion-dot').style.background = EXPR_COLORS[key] || '#9b8fac';
}
function startVision() {
  if (typeof AMSAVision === 'undefined') { setEmotionChip('Face model unavailable', ''); return; }
  if (A.behaviourOn) AMSABehaviour.start($('video'));
  let misses = 0;
  AMSAVision.start($('video'), {
    face: true,
    beh: () => A.behaviourOn && AMSABehaviour.wantsFrames(),
    onCapture: () => AMSABehaviour.capture(),
    onFeatures: (f, tag, ms) => AMSABehaviour.addFrame(f, tag, ms),
    onFace: det => {
      if (!A.running) return;
      if (det) {
        misses = 0;
        A.faceSamples.push({ q: A.q, e: det.e, w: det.w });
        const top = Object.entries(det.e).sort((a, b) => b[1] - a[1])[0];
        setEmotionChip(EXPR_LABELS[top[0]] || top[0], Math.round(top[1] * 100) + '%', top[0]);
      } else if (++misses > 3) setEmotionChip('No face detected', '');
    }
  });
}
async function analysePhoto(input) {
  const f = input.files?.[0]; if (!f) return;
  $('fallbackMsg').textContent = 'Analysing photo…';
  loadModels();
  const det = typeof AMSAVision !== 'undefined' ? await AMSAVision.photo(f).catch(() => undefined) : undefined;
  input.value = '';
  if (det === undefined) { $('fallbackMsg').textContent = 'The facial model could not load.'; return; }
  if (!det) { $('fallbackMsg').textContent = 'No face was found in that photo. Try one with your face well lit and centred.'; return; }
  for (let i = 0; i < 6; i++) A.faceSamples.push({ q: A.q, e: { ...det.e }, w: det.w, photo: true });
  const top = Object.entries(det.e).sort((a, b) => b[1] - a[1])[0];
  setEmotionChip(EXPR_LABELS[top[0]], Math.round(top[1] * 100) + '%', top[0]);
  $('fallbackMsg').textContent = 'Photo analysed: ' + EXPR_LABELS[top[0]] + '.';
}

/* ---------- Microphone level meter ---------- */
function startMeter() {
  try {
    A.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = A.audioCtx.createMediaStreamSource(new MediaStream(A.stream.getAudioTracks()));
    A.analyser = A.audioCtx.createAnalyser(); A.analyser.fftSize = 1024;
    src.connect(A.analyser);
    const buf = new Float32Array(A.analyser.fftSize);
    const tick = () => {
      A.analyser.getFloatTimeDomainData(buf);
      let s = 0; for (const v of buf) s += v * v;
      const db = 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-9);
      $('levelBar').style.width = clamp((db + 60) * 2) + '%';
      if (A.behaviourOn) AMSABehaviour.audioLevel(db);
      A.meterRaf = requestAnimationFrame(tick);
    };
    tick();
  } catch (e) { console.warn('meter', e); }
}

/* ---------- Questions ---------- */
function renderQuestion() {
  const q = A.questions[A.q], total = A.questions.length;
  $('progressBar').style.width = (A.q / total * 100) + '%';
  $('progressText').textContent = `Question ${A.q + 1} of ${total}`;
  $('questionNumber').textContent = `QUESTION ${A.q + 1}`;
  $('question').textContent = q.text;
  $('options').innerHTML = responseOptions.map((o, i) => `<label class="option ${A.answers[A.q] === i ? 'selected' : ''}"><input type="radio" name="opt" value="${i}" ${A.answers[A.q] === i ? 'checked' : ''}> ${o}</label>`).join('');
  $('options').querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => selectAnswer(+inp.value)));
  $('nextButton').disabled = A.answers[A.q] === undefined;
  $('nextButton').textContent = A.q === total - 1 ? 'See My Results →' : 'Next Question →';
  $('backButton').disabled = A.q === 0;
  updateRecordStatus();
  ensureRecording();
  if (A.behaviourOn) AMSABehaviour.questionShown(A.q);
  const tips = [
    'Read the question and all five options out loud, then say “My answer is …” and tap it.',
    'There are no right or wrong answers. Answer for the past week, in your normal voice.',
    'Take a breath before you start reading. Speak at your normal pace. Your voice is recorded automatically.',
    'Keep your face in the frame while you read. Lighting from the front works best.'
  ];
  $('amyTip').textContent = tips[A.q % tips.length];
}
function selectAnswer(i) {
  if (A.answers[A.q] !== undefined && A.answers[A.q] !== i) A.changes++;   // second-guessing is a behaviour marker
  A.answers[A.q] = i;
  $('options').querySelectorAll('.option').forEach((el, j) => el.classList.toggle('selected', j === i));
  $('nextButton').disabled = false;
  const q = A.questions[A.q];
  if (q.safetyItem && i > 0 && !A.shownSupport) {
    A.shownSupport = true;
    $('inlineSupport').innerHTML = `<b>Thank you for telling us.</b> If you're thinking about hurting yourself, you deserve support from a real person right now.
      <div class="resource-list" style="margin-top:10px">${document.querySelector('#helpModal [data-resources]').innerHTML}</div>
      <div style="margin-top:8px">You can keep going with the assessment, or stop and reach out first. Either is OK.</div>`;
    $('inlineSupport').classList.add('show');
  } else if (q.safetyItem && i === 0) $('inlineSupport').classList.remove('show');
}
function hasMic() { return !!A.stream?.getAudioTracks().length && typeof MediaRecorder !== 'undefined'; }
function updateRecordStatus() {
  if (!hasMic()) { $('timer').textContent = 'Microphone off'; $('timer').classList.remove('recording'); $('recordStatus').textContent = 'Voice isn’t being recorded. You can still answer by tapping.'; return; }
  $('recordStatus').textContent = 'Read the question and all five options aloud, then say your answer. Recording is automatic.';
}

/* ---------- Continuous recording: one clip per question, no buttons ---------- */
function ensureRecording() {
  if (!A.running || !hasMic() || (A.recorder && A.recorder.state === 'recording')) return;
  startRecording();
}
function startRecording() {
  try {
    const audioStream = new MediaStream(A.stream.getAudioTracks());
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
    A.recorder = new MediaRecorder(audioStream, mime ? { mimeType: mime } : undefined);
  } catch (e) { $('recordStatus').textContent = 'Recording isn’t supported in this browser. You can still answer by tapping.'; return; }
  const rec = A.recorder, chunks = [], qi = A.q, started = Date.now();
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  rec._done = new Promise(resolve => {
    rec.onstop = () => {
      const dur = (Date.now() - started) / 1000;
      if (dur >= 1 && chunks.length) A.pending.push(handleRecording(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), qi, dur));
      resolve();
    };
  });
  rec.start(250);
  $('timer').classList.add('recording');
  clearInterval(A.timer);
  A.timer = setInterval(() => {
    const t = Math.floor((Date.now() - started) / 1000);
    $('timer').textContent = `● Recording your voice · ${Math.floor(t / 60)}:${pad(t % 60)}`;
    if (t >= 180) stopRecording(); // safety cap per question
  }, 250);
}
function stopRecording() {
  const rec = A.recorder;
  if (!rec || rec.state === 'inactive') return Promise.resolve();
  clearInterval(A.timer);
  $('timer').classList.remove('recording');
  try { rec.stop(); } catch (e) { return Promise.resolve(); }
  return rec._done;
}
async function handleRecording(blob, qi, duration) {
  const old = A.recordings.findIndex(r => r.q === qi);
  if (old >= 0) { URL.revokeObjectURL(A.recordings[old].url); A.recordings.splice(old, 1); }
  const url = URL.createObjectURL(blob);
  A.recordings.push({ q: qi, url, duration: Math.round(duration), type: blob.type });
  const res = await analyseVoiceBlob(blob);
  A.voice = A.voice.filter(v => v.q !== qi);
  if (res) A.voice.push({ q: qi, ...res });
  return res;
}
async function analyseVoiceBlob(blob) {
  try {
    const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 16000);
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const ch = buf.getChannelData(0);
    const feats = AMSAVoice.extract(ch, buf.sampleRate);
    if (!feats || feats.markers.speechSec < 1) return null;
    return scoreVoice(feats);
  } catch (e) { console.warn('voice analysis failed', e); return null; }
}
async function analyseAudioFile(input) {
  const f = input.files?.[0]; if (!f) return;
  $('fallbackMsg').textContent = 'Analysing voice clip…';
  const res = await analyseVoiceBlob(f);
  input.value = '';
  A.voice = A.voice.filter(v => v.q !== A.q);
  if (res) { A.voice.push({ q: A.q, ...res }); $('fallbackMsg').textContent = `Voice clip analysed for question ${A.q + 1}: ${res.label}.`; }
  else $('fallbackMsg').textContent = 'Couldn’t find enough speech in that clip.';
}

const NEG_W = { sad: 1, fearful: .9, angry: .7, disgusted: .7, disgust: .7 };
function emotionDistress(p) {
  const neg = Object.entries(NEG_W).reduce((s, [k, w]) => s + (p[k] || 0) * w, 0);
  const pos = (p.happy || 0) + 0.5 * (p.calm || 0);
  return clamp(Math.round(100 * (0.1 + 1.3 * neg - 0.6 * pos + 0.05 * (p.neutral || 0))));
}
// Turns MFCC/prosody features into a 0–100 vocal distress index.
function scoreVoice(feats) {
  const m = feats.markers;
  if (A.voiceModel) {
    const probs = AMSAVoice.predict(A.voiceModel, feats);   // uses the feature vector the model was trained on (v1 or v2)
    const top = Object.entries(probs).sort((a, b) => b[1] - a[1])[0];
    return { index: emotionDistress(probs), label: VOICE_LABELS[top[0]] || cap(top[0]), probs, markers: m, speech: m.speechSec, method: 'model' };
  }
  // Transparent prosody heuristic (markers associated with low mood / tension in speech research)
  const flat = clamp((2.6 - m.pitchVarSemitones) / 2.0, 0, 1);       // monotone pitch
  const pauses = clamp((m.pauseRatio - 0.25) / 0.45, 0, 1);         // long silences
  const quiet = clamp((-22 - m.energyDb) / 18, 0, 1);               // low vocal energy
  const tense = clamp((m.pitchVarSemitones - 5) / 4, 0, 1) * clamp((m.brightness - 1600) / 1400, 0, 1);
  const lowAffect = 0.45 * flat + 0.3 * pauses + 0.25 * quiet;
  const index = clamp(Math.round(100 * Math.max(lowAffect, tense * 0.8)));
  const label = tense > 0.5 && tense * 0.8 > lowAffect ? 'Tense / agitated' : lowAffect > 0.55 ? 'Flat / low energy' : lowAffect > 0.3 ? 'Somewhat subdued' : 'Expressive / engaged';
  return { index, label, markers: m, speech: m.speechSec, method: 'prosody', parts: { flat, pauses, quiet, tense } };
}
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const VOICE_LABELS = { angry: 'Tense / frustrated', disgust: 'Irritated / uneasy', fearful: 'Anxious / fearful', sad: 'Sad / low', happy: 'Positive / upbeat', neutral: 'Neutral / calm', calm: 'Calm', surprised: 'Surprised' };

/* ---------- Navigation through questions ---------- */
async function nextQuestion() {
  if (A.answers[A.q] === undefined) return;
  $('nextButton').disabled = true;
  await stopRecording();
  if (A.q < A.questions.length - 1) { A.q++; renderQuestion(); }
  else {
    $('timer').textContent = 'Analysing your voice and expressions…';
    await Promise.allSettled(A.pending);
    finishAssessment();
  }
}
async function prevQuestion() { if (A.q > 0) { await stopRecording(); A.changes++; A.q--; renderQuestion(); } }
async function stopAssessment() {
  A.running = false;
  if (typeof AMSABehaviour !== 'undefined') AMSABehaviour.finish(null, []); // discard
  await stopRecording();
  stopMedia(); A.running = false;
  A.recordings.forEach(r => URL.revokeObjectURL(r.url)); A.recordings = [];
  toast('Assessment stopped. Nothing was saved.');
  goHome();
}
function restartAssessment() { A.recordings.forEach(r => URL.revokeObjectURL(r.url)); A.recordings = []; showAssessmentIntro(); }

/* ======================= FUSION & RESULTS ======================= */
let LAST_ASSESSMENT_ID = null;
function summariseFace() {
  const s = A.faceSamples; if (!s.length || s.filter(x => !x.photo).length < 5 && !s.some(x => x.photo)) return null;
  const avg = {}; let wsum = 0;
  s.forEach(x => { wsum += x.w; for (const k in x.e) avg[k] = (avg[k] || 0) + x.e[k] * x.w; });
  for (const k in avg) avg[k] /= wsum;
  const top = Object.entries(avg).sort((a, b) => b[1] - a[1])[0][0];
  return { avg, top, index: emotionDistress(avg), samples: s.length };
}
function summariseVoice() {
  const v = A.voice; if (!v.length) return null;
  const total = v.reduce((s, x) => s + x.speech, 0);
  if (total < 2) return null;
  const index = Math.round(v.reduce((s, x) => s + x.index * x.speech, 0) / total);
  const wavg = k => v.reduce((s, x) => s + (x.markers[k] || 0) * x.speech, 0) / total;
  const counts = {}; v.forEach(x => counts[x.label] = (counts[x.label] || 0) + x.speech);
  const label = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  return { index, label, clips: v.length, speech: total, method: v[0].method, pitchVar: wavg('pitchVarSemitones'), pauseRatio: wavg('pauseRatio'), energyDb: wavg('energyDb'), pitchHz: wavg('pitchHz') };
}
const levelOf = i => i < 25 ? { name: 'Low', flag: 'green' } : i < 50 ? { name: 'Mild', flag: 'yellow' } : i < 70 ? { name: 'Elevated', flag: 'yellow' } : { name: 'High', flag: 'red' };
const STATE_NAMES = [[20, 'Balanced & Well'], [35, 'Mostly Steady'], [50, 'Under Some Strain'], [65, 'Notable Distress'], [101, 'High Distress']];
const stateOf = c => STATE_NAMES.find(([m]) => c < m)[1];
function setFlag(el, flag, text) {
  el.className = el.className.replace(/\b(green|yellow|red)-flag\b/g, '').trim() + ' ' + flag + '-flag';
  el.textContent = text || (flag.toUpperCase() + ' FLAG');
}

function summariseBehaviour() {
  if (!A.behaviourOn) return null;
  const live = A.faceSamples.filter(x => !x.photo);
  const smile = live.length >= 5 ? live.filter(x => (x.e.happy || 0) > 0.4).length / live.length : null;
  const prior = History.of('assessment').map(a => a.beh).filter(b => b && b.m);
  // speech fluency, weighted by how much each clip contains speech
  const clips = A.voice.filter(v => v.markers && v.markers.speechSec >= 2), tot = clips.reduce((t, v) => t + v.markers.speechSec, 0);
  const wavg = k => tot ? clips.reduce((t, v) => t + (v.markers[k] || 0) * v.markers.speechSec, 0) / tot : null;
  const shakyClips = clips.filter(v => v.markers.pitchInstability > 0);
  const speech = clips.length >= 3 ? { rate: wavg('articulationRate'), pauses: wavg('longPausesPerMin'), fillers: wavg('fillersPerMin'),
    shaky: shakyClips.length ? shakyClips.reduce((t, v) => t + v.markers.pitchInstability, 0) / shakyClips.length : null } : null;
  const b = AMSABehaviour.finish(smile, prior, { speech, changes: A.changes });
  return b && b.ok ? b : null;
}
const BEH_STATUS = { typical: ['Typical', '#43b581'], watch: ['Worth watching', '#e0a800'], notable: ['Notable change', '#e0464f'], learning: ['Learning your usual', '#9b8fac'], info: ['For information', '#5b7bd5'] };
const BEH_ORDER = ['blink', 'away', 'droop', 'express', 'furrow', 'lip', 'motion', 'touch', 'posture', 'delay', 'rate', 'pauses', 'fillers', 'shaky', 'changes', 'hr', 'rr'];
const fmtBeh = (k, v) => v == null ? '–' : k === 'posture' ? v.toFixed(2) : k === 'shaky' ? v.toFixed(2) + ' st' : ['away', 'droop', 'furrow', 'lip'].includes(k) ? Math.round(v) + '%' : k === 'express' ? Math.round(v) + '/100'
  : k === 'delay' ? v.toFixed(1) + ' s' : k === 'changes' ? String(Math.round(v)) : k === 'hr' ? Math.round(v) + ' bpm' : k === 'rr' ? Math.round(v) + '/min' : v.toFixed(1) + ' ' + AMSABehaviour.MARKERS[k].unit;

function finishAssessment() {
  const beh = summariseBehaviour();
  stopMedia(); A.running = false;
  const qs = A.questions;
  const score = qs.reduce((s, q, i) => s + (q.reverse ? 4 - A.answers[i] : A.answers[i]), 0);
  const band = bandOf(score);
  const safety = qs.some((q, i) => q.safetyItem && A.answers[i] > 0);
  const qIndex = Math.round(score / 40 * 100);
  const face = summariseFace(), voice = summariseVoice();

  // Weighted fusion: questionnaire is the validated anchor (60%); face and voice 20% each when available.
  // With behaviour markers: face 15%, voice 15%, behaviour 10%.
  const hasBeh = beh && beh.index != null;
  const parts = [{ k: 'Questionnaire', v: qIndex, w: 0.6 }];
  if (face) parts.push({ k: 'Facial', v: face.index, w: hasBeh ? 0.15 : 0.2 });
  if (voice) parts.push({ k: 'Vocal', v: voice.index, w: hasBeh ? 0.15 : 0.2 });
  if (hasBeh) parts.push({ k: 'Behaviour', v: beh.index, w: 0.1 });
  const wsum = parts.reduce((s, p) => s + p.w, 0);
  const composite = Math.round(parts.reduce((s, p) => s + p.v * p.w, 0) / wsum);

  let flag = 'green';
  if (safety || score >= 20 || composite >= 65) flag = 'red';
  else if (score >= 11 || composite >= 40) flag = 'yellow';

  // --- render ---
  hideAll(); $('analysis').style.display = 'block'; window.scrollTo({ top: 0 });
  $('analysisDate').textContent = 'Multi-modal analysis · ' + new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  // Safety-first: face/voice can raise the level of concern, never lower it below what was reported.
  const qLevel = score <= 5 ? 0 : score <= 10 ? 1 : score <= 14 ? 2 : score <= 19 ? 3 : 4;
  const cLevel = STATE_NAMES.findIndex(([m]) => composite < m);
  const stateName = safety ? 'Support Recommended Now' : STATE_NAMES[Math.max(qLevel, cLevel)][1];
  $('overallState').textContent = stateName;
  setFlag($('riskFlag'), flag);
  const concord = [];
  if (face && Math.abs(face.index - qIndex) > 35) concord.push(face.index < qIndex ? 'Your facial expressions looked calmer than your answers suggest. That is common: many people keep a neutral or positive face while struggling inside.' : 'Your facial expressions showed more negative emotion than your answers suggest.');
  if (voice && Math.abs(voice.index - qIndex) > 35) concord.push(voice.index < qIndex ? 'Your voice sounded more engaged than your answers suggest.' : 'Your voice sounded flatter or more tense than your answers suggest.');
  if (hasBeh && beh.index - qIndex > 35) concord.push('Your behaviour markers (such as blinking, looking away or answer delay) showed more signs of strain than your answers suggest.');
  $('stateDescription').textContent = `Combined distress index: ${composite}/100, from ${parts.map(p => p.k.toLowerCase()).join(', ')} signals. The questionnaire carries the most weight because it is a validated measure. Face, voice and behaviour markers can raise the level of concern but never lower it below what you reported. ` + concord.join(' ');
  $('fusionBars').innerHTML = [...parts, { k: 'Combined', v: composite }].map(p => `<div class="fusion-row"><span>${p.k}${p.w ? ` (${Math.round(p.w / wsum * 100)}%)` : ''}</span><div class="bar"><i style="width:${p.v}%"></i></div><b>${p.v}</b></div>`).join('');

  $('questionnaireScore').textContent = score;
  $('severityResult').textContent = band.name;
  const isYouth = qs === youthQuestions;
  $('resultAge').textContent = A.group.replace('-', '–');
  $('questionnaireTypeLabel').textContent = isYouth ? 'YP-CORE' : 'CORE-10';
  $('questionnaireTypeSub').textContent = isYouth ? "Young Person's CORE, ages 11–16" : 'Clinical Outcomes in Routine Evaluation';
  $('assessmentStatus').textContent = parts.length + ' of 4';
  $('signalsSub').textContent = [`Questionnaire ✓`, face ? `Face ✓ (${face.samples} frames)` : 'Face –', voice ? `Voice ✓ (${voice.clips} clips)` : 'Voice –', hasBeh ? `Behaviour ✓ (${Math.round(beh.secs / 60 * 10) / 10} min)` : 'Behaviour –'].join(' · ');
  renderBehaviourCard(beh);

  // Voice card
  if (voice) {
    const L = levelOf(voice.index);
    $('vocalAnalysisState').textContent = voice.label;
    setFlag($('vocalAnalysisFlag'), L.flag, L.name.toUpperCase() + ' SIGNAL');
    $('vocalAnalysisScore').textContent = voice.index;
    $('vocalAnalysisSeverity').textContent = L.name;
    $('vocalAnalysisDescription').textContent = (voice.method === 'model' ? 'MFCC emotion classifier (trained on CREMA-D, 7,442 clips from 91 actors) over ' : 'MFCC and prosody analysis of ') +
      `${voice.speech.toFixed(0)}s of speech. Pitch variation ${voice.pitchVar.toFixed(1)} semitones (under ~2 sounds monotone), pauses ${Math.round(voice.pauseRatio * 100)}% of the time, loudness ${voice.energyDb.toFixed(0)} dB. Microphones and speaking styles differ, so treat this as a supporting signal only.`;
  } else {
    $('vocalAnalysisState').textContent = 'Not captured'; setFlag($('vocalAnalysisFlag'), 'yellow', 'NO DATA');
    $('vocalAnalysisScore').textContent = '–'; $('vocalAnalysisSeverity').textContent = '–';
    $('vocalAnalysisDescription').textContent = 'Not enough clear speech was recorded. Next time, read each question and its options out loud. Check that the microphone is allowed and the room is quiet.';
  }
  // Face card
  if (face) {
    const L = levelOf(face.index);
    $('facialAnalysisState').textContent = EXPR_LABELS[face.top];
    setFlag($('facialAnalysisFlag'), L.flag, L.name.toUpperCase() + ' SIGNAL');
    $('facialAnalysisScore').textContent = face.index;
    $('facialAnalysisSeverity').textContent = L.name;
    $('emotionList').innerHTML = Object.entries(face.avg).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="test-bar-row"><div class="test-bar-label"><span>${EXPR_LABELS[k]}</span><span>${Math.round(v * 100)}%</span></div><div class="test-bar"><i style="width:${Math.round(v * 100)}%;background:${EXPR_COLORS[k]}"></i></div></div>`).join('');
    $('facialAnalysisDescription').textContent = `A pre-trained convolutional neural network (face-api.js expression model) read ${face.samples} frames during the questionnaire. Expressions show emotion in the moment, not mental health, and accuracy varies with lighting, camera angle and culture.`;
  } else {
    $('facialAnalysisState').textContent = 'Not captured'; setFlag($('facialAnalysisFlag'), 'yellow', 'NO DATA');
    $('facialAnalysisScore').textContent = '–'; $('facialAnalysisSeverity').textContent = '–'; $('emotionList').innerHTML = '';
    $('facialAnalysisDescription').textContent = 'No face was detected for long enough. Check camera permission and lighting next time.';
  }
  // Questionnaire card
  $('questionnaireAnalysisState').textContent = band.name;
  setFlag($('questionnaireAnalysisFlag'), safety ? 'red' : band.flag);
  $('questionnaireAnalysisScore').textContent = score;
  $('questionnaireAnalysisSeverity').textContent = band.name + (score >= 11 ? ' · above clinical cut-off' : ' · below clinical cut-off');
  $('questionnaireAnalysisDescription').textContent = `${isYouth ? 'YP-CORE' : 'CORE-10'} total, with items ${qs.map((q, i) => q.reverse ? i + 1 : null).filter(Boolean).join(', ')} reverse-scored. This measures general psychological distress over the past week.`;

  $('safetyAlert').classList.toggle('hidden', !safety);
  $('recommendationText').innerHTML = recommendation(score, band, safety, composite);
  renderAmyResult(score, safety, composite, face, voice, hasBeh);

  $('answersSummary').innerHTML = qs.map((q, i) => `<div class="answer-row"><div class="answer-question">${i + 1}. ${esc(q.text)}${q.safetyItem ? ' <span class="pill red">safety item</span>' : ''}</div><div class="answer-response">${responseOptions[A.answers[i]]}</div></div>`).join('');
  $('recordingsList').innerHTML = A.recordings.length ? A.recordings.sort((a, b) => a.q - b.q).map(r => {
    const v = A.voice.find(x => x.q === r.q);
    const ext = (r.type || '').includes('mp4') ? 'm4a' : (r.type || '').includes('ogg') ? 'ogg' : 'webm';
    return `<div class="recording-card"><h3>Q${r.q + 1}. ${esc(qs[r.q].text)}</h3><div class="selected-answer">Answer: ${responseOptions[A.answers[r.q]]}</div>
    <div class="recording-duration">${r.duration}s${v ? ' · ' + esc(v.label) + ' · vocal index ' + v.index : ' · not enough speech to analyse'}</div>
    <audio controls src="${r.url}"></audio><a class="download" href="${r.url}" download="amsa-answer-${r.q + 1}.${ext}">⬇ Download</a></div>`;
  }).join('') : '<p class="empty-note">No spoken answers were recorded.</p>';

  History.add({
    kind: 'assessment', instrument: isYouth ? 'YP-CORE' : 'CORE-10', state: stateName, score, band: band.name, flag, safety,
    composite, qIndex, face: face ? face.index : null, voice: voice ? voice.index : null,
    beh: beh ? { ...AMSABehaviour.compact(beh), c: Object.fromEntries(Object.entries(beh.markers).map(([k, v]) => [k, v.compare])) } : null,
    faceTop: face ? face.top : null, voiceLabel: voice ? voice.label : null,
    // detail kept for the clinician report
    age: A.age, answers: A.answers.slice(), weights: Object.fromEntries(parts.map(p => [p.k, Math.round(p.w / wsum * 100)])),
    faceAvg: face ? Object.fromEntries(Object.entries(face.avg).map(([k, v]) => [k, Math.round(v * 1000) / 1000])) : null, faceFrames: face ? face.samples : 0,
    voiceDetail: voice ? { method: voice.method, clips: voice.clips, speech: Math.round(voice.speech), pitchVar: +voice.pitchVar.toFixed(2), pauseRatio: +voice.pauseRatio.toFixed(2), energyDb: +voice.energyDb.toFixed(1), pitchHz: Math.round(voice.pitchHz),
      perQuestion: A.voice.map(v => ({ q: v.q + 1, label: v.label, index: v.index })).sort((a, b) => a.q - b.q) } : null
  });
  LAST_ASSESSMENT_ID = History.all()[History.all().length - 1].id;
  renderEarlyWarning('resultWarning', 'result');
  toast('Result saved to your dashboard');
}

function renderBehaviourCard(beh) {
  const card = $('behaviourCard'); if (!card) return;
  if (!A.behaviourOn) {
    $('behaviourState').textContent = 'Turned off'; setFlag($('behaviourFlag'), 'yellow', 'OFF');
    $('behaviourScore').textContent = '–'; $('behaviourSeverity').textContent = '–'; $('behaviourList').innerHTML = '';
    $('behaviourDescription').textContent = 'You chose not to track behaviour markers this time. You can switch them on before your next assessment.';
    return;
  }
  if (!beh) {
    $('behaviourState').textContent = 'Not captured'; setFlag($('behaviourFlag'), 'yellow', 'NO DATA');
    $('behaviourScore').textContent = '–'; $('behaviourSeverity').textContent = '–'; $('behaviourList').innerHTML = '';
    const st = AMSABehaviour.status;
    $('behaviourDescription').textContent = st === 'unavailable' ? 'The behaviour models could not run on this device or browser.' : st === 'slow' ? 'This device was too slow to track behaviour markers reliably, so tracking was paused to save battery.' : 'Your face wasn’t visible long enough. Keep your face and shoulders in the frame next time.';
    return;
  }
  const L = beh.index == null ? null : levelOf(beh.index);
  const watch = Object.values(beh.markers).filter(m => m.status === 'watch' || m.status === 'notable').length;
  $('behaviourState').textContent = beh.index == null ? 'Partial reading' : watch === 0 ? 'Mostly typical' : watch === 1 ? 'One change noticed' : watch + ' changes noticed';
  if (L) setFlag($('behaviourFlag'), L.flag, L.name.toUpperCase() + ' SIGNAL'); else setFlag($('behaviourFlag'), 'yellow', 'PARTIAL');
  $('behaviourScore').textContent = beh.index ?? '–';
  $('behaviourSeverity').textContent = L ? L.name : '–';
  $('behaviourList').innerHTML = Object.entries(AMSABehaviour.GROUPS).map(([g, title]) => {
    const rows = BEH_ORDER.filter(k => beh.markers[k] && AMSABehaviour.MARKERS[k].g === g).map(k => {
      const m = beh.markers[k], D = AMSABehaviour.MARKERS[k], [lab, col] = BEH_STATUS[m.status];
      return `<div class="beh-row" title="${esc(D.meaning)}"><div class="beh-name">${D.name}<small>${esc(m.compare)}</small></div><div class="beh-val">${fmtBeh(k, m.value)}</div><span class="beh-pill" style="--c:${col}">${lab}</span></div>`;
    });
    return rows.length ? `<div class="beh-group">${title}</div>` + rows.join('') : '';
  }).join('');
  const base = beh.personal ? `Compared with your own usual level from your last ${Math.min(beh.baselineN, 10)} assessments.` : `Compared with broad typical ranges for now. After ${AMSABehaviour.MIN_BASELINE} assessments (you have ${beh.baselineN}), AMSA compares you with your own usual level, which is fairer and more accurate.`;
  const hrNote = beh.markers.hr ? ' Heart rate is read from tiny colour changes in your skin, so it needs good, even light and a fairly still face.' : '';
  $('behaviourDescription').textContent = `Tracked on this device for ${beh.secs < 90 ? beh.secs + ' seconds' : Math.round(beh.secs / 6) / 10 + ' minutes'} (${beh.fps} analyses per second, ${beh.quality} quality). ${base} These are behavioural observations, not a diagnosis: lighting, tiredness, glasses and reading from a phone can all affect them.${hrNote}` + (beh.notes.length ? ' ' + beh.notes.join(' ') : '');
}
function openBehaviourInfo() { $('behaviourInfo').classList.add('show'); }
function closeBehaviourInfo() { $('behaviourInfo').classList.remove('show'); }

function recommendation(score, band, safety, composite) {
  const lines = [];
  if (safety) lines.push('<b>First and most important:</b> you told us you’ve had thoughts of hurting yourself or ending your life. Please contact one of the support lines above or someone you trust today. You don’t need to be in crisis to call.');
  if (score <= 10) lines.push(`Your answers suggest ${band.name === 'Healthy' ? 'little or no' : 'a low level of'} psychological distress over the past week. Keep doing what helps you: sleep, movement, people you trust. A daily check-in will show you if anything changes.`);
  else if (score <= 14) lines.push('Your answers suggest mild distress, at or just above the level where people often benefit from support. Talk with someone you trust, keep an eye on your sleep and stress in the dashboard, and consider a session with a counsellor if this lasts more than two weeks.');
  else if (score <= 19) lines.push('Your answers suggest moderate distress that may be affecting daily life. Speaking with a counsellor, psychologist or your doctor is a good next step. Tele-MANAS (14416 in India) can help you find support near you.');
  else lines.push('Your answers suggest significant distress. Please arrange to speak with a mental-health professional or your doctor soon. If things feel unmanageable, use “Get help now” to reach someone today.');
  lines.push('<span style="font-size:13px">This result describes the past week. It is not a diagnosis, and only a qualified professional can assess a specific condition.</span>');
  return lines.join('<br><br>');
}
function renderAmyResult(score, safety, composite, face, voice, hasBeh) {
  const sugg = safety || score >= 20
    ? [['📞 Reach out today', 'Call Tele-MANAS (14416) or someone you trust.'], ['🫁 Slow your breathing', 'Ask Amy for a 1-minute breathing exercise.'], ['🤝 Don’t stay alone', 'Be around someone you trust if you can.']]
    : score >= 11
      ? [['🗣 Talk it through', 'Share how you feel with someone you trust this week.'], ['😴 Protect your sleep', 'Keep a regular bedtime and wake time for the next 7 days.'], ['📊 Track daily', 'Daily check-ins will show you how things change.']]
      : [['🌱 Keep your routine', 'What’s working for you is worth protecting.'], ['📖 Daily insight', 'Take one small pause for reflection each day.'], ['📊 Check in tomorrow', 'Build a streak to see your patterns.']];
  $('amyResult').innerHTML = `<div style="display:flex;gap:12px;align-items:center"><div class="amy-girl">${AVATAR_SVG}</div><h3>Amy’s suggestions for you</h3></div>
  <p>${face && voice ? `I looked at your answers, your expressions${hasBeh ? ', your voice and your behaviour markers' : ' and your voice'} together.` : 'I looked at the signals we were able to capture.'} Here are three small steps that fit your result:</p>
  <div class="amy-suggestions">${sugg.map(([t, d]) => `<div class="amy-suggestion"><strong>${t}</strong><span>${d}</span></div>`).join('')}</div>`;
}

/* ======================= SELF-TESTS ======================= */
const LIKERT5 = ['Very inaccurate', 'Moderately inaccurate', 'Neither', 'Moderately accurate', 'Very accurate'];
const FREQ5 = ['Rarely', 'Sometimes', 'Often', 'Very often', 'Almost always'];
const WHO5_OPTS = ['At no time', 'Some of the time', 'Less than half of the time', 'More than half of the time', 'Most of the time', 'All of the time'];
const TESTS = {
  personality: {
    title: '🧩 Personality Snapshot', sub: 'Mini-IPIP · 20 items · describe yourself as you generally are now', badge: 'PUBLIC DOMAIN', meta: ['20 questions', '~4 min', 'Mini-IPIP'],
    desc: 'Explore the Big Five personality dimensions.', opts: LIKERT5,
    items: [['Am the life of the party.', 'E'], ['Sympathize with others’ feelings.', 'A'], ['Get chores done right away.', 'C'], ['Have frequent mood swings.', 'N'], ['Have a vivid imagination.', 'I'],
      ["Don't talk a lot.", 'E', 1], ['Am not interested in other people’s problems.', 'A', 1], ['Often forget to put things back in their proper place.', 'C', 1], ['Am relaxed most of the time.', 'N', 1], ['Am not interested in abstract ideas.', 'I', 1],
      ['Talk to a lot of different people at parties.', 'E'], ['Feel others’ emotions.', 'A'], ['Like order.', 'C'], ['Get upset easily.', 'N'], ['Have difficulty understanding abstract ideas.', 'I', 1],
      ['Keep in the background.', 'E', 1], ['Am not really interested in others.', 'A', 1], ['Make a mess of things.', 'C', 1], ['Seldom feel blue.', 'N', 1], ['Do not have a good imagination.', 'I', 1]],
    score(ans) {
      const T = { E: ['Extraversion', 'You draw energy from people and activity.', 'You recharge with quieter time and smaller groups.'], A: ['Agreeableness', 'You are warm and tuned in to others’ feelings.', 'You are direct and keep some emotional distance.'], C: ['Conscientiousness', 'You like order and getting things done.', 'You’re flexible and spontaneous rather than structured.'], N: ['Emotional reactivity', 'You feel emotions strongly and may get stressed more easily.', 'You tend to stay calm and even-tempered.'], I: ['Imagination / Intellect', 'You enjoy ideas, creativity and abstract thinking.', 'You prefer the concrete and practical.'] };
      const sums = {}; this.items.forEach(([, t, r], i) => sums[t] = (sums[t] || 0) + (r ? 6 - (ans[i] + 1) : ans[i] + 1));
      const bars = Object.entries(sums).map(([t, s]) => ({ label: T[t][0], pct: Math.round((s - 4) / 16 * 100), note: s >= 14 ? T[t][1] : s <= 10 ? T[t][2] : 'You sit in the middle range.' }));
      const top = [...bars].sort((a, b) => Math.abs(b.pct - 50) - Math.abs(a.pct - 50))[0];
      return { headline: 'Your Big Five profile', text: `Your most distinctive trait is ${top.label.toLowerCase()} (${top.pct}%). ${top.note} Personality traits aren’t good or bad. They describe tendencies, not limits.`, bars, value: null };
    }
  },
  wellbeing: {
    title: '🌤️ Wellbeing Check', sub: 'WHO-5 Well-Being Index · over the last two weeks', badge: 'WHO-5', meta: ['5 questions', '~2 min', '0–100 score'],
    desc: 'A brief measure of positive mental wellbeing over the past two weeks.', opts: WHO5_OPTS,
    items: [['I have felt cheerful and in good spirits'], ['I have felt calm and relaxed'], ['I have felt active and vigorous'], ['I woke up feeling fresh and rested'], ['My daily life has been filled with things that interest me']],
    score(ans) {
      const v = ans.reduce((s, a) => s + a, 0) * 4;
      const text = v <= 28 ? 'Your wellbeing score is very low. On WHO-5, scores of 28 or below often go with depression, so please speak with a doctor or mental-health professional. This screen can’t diagnose anything.'
        : v <= 50 ? 'Your wellbeing score is below 50, the level at which WHO-5 suggests a further check-in with a professional. Small daily habits and support from others can help. Track it again in two weeks.'
          : 'Your score suggests good positive wellbeing over the past two weeks. Keep noticing what supports it.';
      return { headline: `WHO-5 score: ${v} / 100`, text, bars: [{ label: 'Wellbeing', pct: v }], value: v, small: 'WHO-5 © World Health Organization. Licensed CC BY-NC-SA 3.0 IGO.' };
    }
  },
  awareness: reflection('🪞 Self-Awareness', 'A non-clinical reflection check about noticing emotions, values and patterns.', 'Self-awareness', [
    ['I can name what I’m feeling while it’s happening'], ['I notice the situations that tend to trigger strong reactions in me'], ['I know which values matter most to me'], ['I react before I understand why I’m upset', 1],
    ['I can tell when I’m tired, hungry or stressed before it affects my mood'], ['I’m surprised by how others describe me', 1], ['I reflect on my day or my choices'], ['I can see patterns in my relationships or habits']]),
  emotional: reflection('🎭 Emotional Balance', 'Reflect on emotional regulation, recovery and flexibility in everyday life.', 'Emotional balance', [
    ['After a bad moment I can calm myself down within a reasonable time'], ['Small problems ruin my whole day', 1], ['I can feel upset without acting on it straight away'], ['I bottle feelings up until they explode', 1],
    ['I have healthy ways to cope with stress'], ['I can see a situation from more than one angle when I’m upset'], ['My mood swings strongly without obvious reason', 1], ['I can still enjoy things during stressful periods']]),
  relationship: reflection('💗 Relationship Health', 'Look at communication, boundaries, trust and mutual support.', 'Relationship health', [
    ['I can say what I need to the people close to me'], ['I feel listened to by the important people in my life'], ['I agree to things I don’t want to avoid conflict', 1], ['I trust the people closest to me'],
    ['Disagreements with people close to me get resolved respectfully'], ['I feel I have to walk on eggshells around someone close to me', 1], ['I have at least one person I could call in a hard moment'], ['My relationships give me energy more often than they drain it']]),
  focus: reflection('🎯 Clarity & Focus', 'Reflect on attention habits, priorities and how easily you return to a task.', 'Clarity & focus', [
    ['I know what my top priority is each day'], ['I get pulled away by my phone or notifications', 1], ['When I’m distracted I can bring my attention back to the task'], ['I start many things but finish few', 1],
    ['I can work on one task for 25 minutes without switching'], ['My mind feels foggy or scattered', 1], ['I plan my day or week ahead'], ['I make time for rest so I can focus better']], 'Not an ADHD test')
};
function reflection(title, desc, name, items, metaExtra) {
  return {
    title, sub: 'AMSA reflection check · original, non-diagnostic', badge: 'REFLECTION', meta: ['8 questions', '~2 min', metaExtra || 'No diagnosis'], desc, opts: FREQ5, items,
    score(ans) {
      const raw = items.reduce((s, [, r], i) => s + (r ? 4 - ans[i] : ans[i]), 0);
      const pct = Math.round(raw / 32 * 100);
      const text = pct >= 70 ? `Your ${name.toLowerCase()} looks like a real strength right now. Notice what helps you keep it.`
        : pct >= 45 ? `You show a solid base of ${name.toLowerCase()} with some room to grow. Pick the question you scored lowest on and focus on that one area this week.`
          : `${name} seems harder for you at the moment, which is common during stressful periods. Small steps help, and talking it through with someone you trust can make a difference.`;
      return { headline: `${name}: ${pct}%`, text, bars: [{ label: name, pct }], value: pct, small: 'This is an original AMSA reflection tool. It is not a validated clinical instrument.' };
    }
  };
}
function renderTestGrid() {
  $('testGrid').innerHTML = Object.entries(TESTS).map(([k, t]) => {
    const last = History.of('selftest', k).pop();
    return `<article class="test-card" onclick="openSelfTest('${k}')"><div class="test-card-top"><div><h3>${t.title}</h3><p>${t.desc}</p></div><span class="badge">${t.badge}</span></div>
    <div class="test-meta">${t.meta.map(m => `<span class="meta">${m}</span>`).join('')}${last ? `<span class="meta">Last: ${fmtDay(last.date)}</span>` : ''}</div></article>`;
  }).join('');
}
const T = { key: null, i: 0, ans: [] };
function openSelfTest(k) { Object.assign(T, { key: k, i: 0, ans: [] }); $('testTitle').textContent = TESTS[k].title; $('testSubtitle').textContent = TESTS[k].sub; $('testModal').classList.add('show'); renderTestQ(); }
function closeSelfTest() { $('testModal').classList.remove('show'); }
function renderTestQ() {
  const t = TESTS[T.key], n = t.items.length;
  $('testProgressBar').style.width = (T.i / n * 100) + '%';
  $('testBody').innerHTML = `<div class="question-number">QUESTION ${T.i + 1} OF ${n}</div><div class="test-question">${esc(t.items[T.i][0])}</div>
    <div class="test-options">${t.opts.map((o, j) => `<button class="test-option ${T.ans[T.i] === j ? 'selected' : ''}" onclick="answerTest(${j})">${o}</button>`).join('')}</div>
    <div class="test-footer"><button class="secondary" onclick="testBack()" ${T.i ? '' : 'disabled'}>← Back</button><span></span></div>`;
}
function answerTest(j) {
  T.ans[T.i] = j;
  if (T.i < TESTS[T.key].items.length - 1) { T.i++; renderTestQ(); }
  else showTestResult();
}
function testBack() { if (T.i) { T.i--; renderTestQ(); } }
function showTestResult() {
  const t = TESTS[T.key], r = t.score(T.ans);
  $('testProgressBar').style.width = '100%';
  $('testBody').innerHTML = `<div class="test-result"><h3>${esc(r.headline)}</h3><p>${esc(r.text)}</p>
    <div class="test-bars">${r.bars.map(b => `<div class="test-bar-row"><div class="test-bar-label"><span>${esc(b.label)}</span><span>${b.pct}%</span></div><div class="test-bar"><i style="width:${b.pct}%"></i></div>${b.note ? `<div style="font-size:12px;color:var(--muted);margin-top:4px">${esc(b.note)}</div>` : ''}</div>`).join('')}</div>
    ${r.small ? `<p class="small-legal">${esc(r.small)}</p>` : ''}</div>
    <div class="test-footer"><button class="secondary" onclick="openSelfTest('${T.key}')">↻ Retake</button><button class="primary" onclick="closeSelfTest();showSection('dashboard')">View dashboard →</button></div>`;
  History.add({ kind: 'selftest', test: T.key, value: r.value, bars: r.bars.map(b => ({ label: b.label, pct: b.pct })) });
  renderTestGrid();
}

/* ======================= DAILY INSIGHTS ======================= */
const INSIGHTS = [
  ['Emotions', 'Feelings are information, not instructions.', 'What is one feeling you had today, and what might it have been trying to tell you?'],
  ['Self-compassion', 'Talk to yourself the way you would talk to a good friend.', 'Think of one thing you criticised yourself for recently. What would a kind friend say about it?'],
  ['Sleep', 'Your mood tomorrow starts with your bedtime tonight.', 'What usually keeps you up later than you intend? What is one small change you could try tonight?'],
  ['Connection', 'One honest conversation can lighten a heavy week.', 'Who is someone you feel safe with? When did you last tell them how you’re really doing?'],
  ['Attention', 'Where attention goes, energy flows.', 'What took most of your attention today? Was that where you wanted it to go?'],
  ['Growth', 'Discomfort is often a sign you’re learning, not failing.', 'Name something that felt hard this month that you handled better than you expected.'],
  ['Boundaries', '“No” to one thing is “yes” to something else.', 'Is there something you agreed to recently that you wish you had declined? What would you protect by saying no?'],
  ['Body', 'Stress lives in the body before the mind notices it.', 'Scan from head to toe. Where are you holding tension right now? Breathe into that spot three times.'],
  ['Gratitude', 'Noticing small good things trains the brain to find more of them.', 'Write down three small things that went okay today, however minor.'],
  ['Values', 'Motivation is easier when actions match what you care about.', 'Which of your values did you act on today? Which one did you neglect?'],
  ['Thoughts', 'A thought is not a fact, even when it feels true.', 'Catch one harsh thought you had today. What evidence is there against it?'],
  ['Rest', 'Rest is part of the work, not a reward for finishing it.', 'When did you last rest without feeling guilty? What would make that easier this week?'],
  ['Movement', 'Even ten minutes of walking can shift your mood.', 'What kind of movement do you actually enjoy? Can you fit five minutes of it in today?'],
  ['Comparison', 'You compare your behind-the-scenes with everyone else’s highlight reel.', 'Whose life do you compare yourself to most? What don’t you see of their struggles?'],
  ['Change', 'Small, repeated actions beat big, rare efforts.', 'What is the tiniest version of a habit you want to build? Could you do it today?'],
  ['Worry', 'Worry pretends to be preparation.', 'Which of today’s worries can you act on? Which can you set aside until tomorrow?'],
  ['Joy', 'Joy is often found in moments of full attention.', 'When did you last lose track of time doing something? What were you doing?'],
  ['Kindness', 'Helping others is one of the most reliable mood boosters.', 'What is one small kind thing you could do for someone in the next 24 hours?'],
  ['Mistakes', 'A mistake is an event, not an identity.', 'Recall a recent mistake. What did it teach you, and how could you forgive yourself for it?'],
  ['Needs', 'Irritability is often an unmet need in disguise.', 'Next time you feel irritated, ask: am I hungry, tired, lonely or overwhelmed?'],
  ['Purpose', 'Meaning is built, not found.', 'What did you do this week that mattered to someone else?'],
  ['Digital', 'Your feed shapes your mood more than you think.', 'How did you feel after your last scroll? Is there one account you could mute?'],
  ['Anxiety', 'Anxiety shrinks when you face it in small steps.', 'What is one thing you’ve been avoiding? What is the smallest first step towards it?'],
  ['Listening', 'People feel cared for when they feel heard, not fixed.', 'In your next conversation, try listening without planning your reply. What do you notice?'],
  ['Identity', 'You are more than your productivity.', 'List three things you like about yourself that have nothing to do with achievement.'],
  ['Nature', 'Time outdoors calms the nervous system.', 'When did you last look at the sky or a tree for a full minute? Try it today.'],
  ['Asking for help', 'Asking for help is a skill, not a weakness.', 'What is one thing you could ask someone to help you with this week?'],
  ['Hope', 'How you feel now is not how you will always feel.', 'Think of a hard time you got through. What helped you get through it?'],
  ['Routine', 'Predictable anchors make unpredictable days easier.', 'What is one anchor in your day, like a walk, a meal or a call, that keeps you steady?'],
  ['Feelings', 'Naming an emotion can make it feel less intense.', 'Instead of “bad”, can you find a more precise word for how you feel right now?']
];
let insightOffset = 0;
function insightIndex() { const d = new Date(); const n = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5); return (n + insightOffset) % INSIGHTS.length; }
function renderInsight() {
  const [cat, text, prompt] = INSIGHTS[insightIndex()];
  $('insightCategory').textContent = (insightOffset ? 'ANOTHER INSIGHT · ' : "TODAY'S INSIGHT · ") + cat.toUpperCase();
  $('insightText').textContent = text; $('insightPrompt').textContent = prompt;
  const days = store.get('reflected', []);
  const streak = streakOf(days);
  $('insightStreak').textContent = (days.includes(dayKey()) ? '✓ You reflected today. ' : '') + (streak ? `🔥 ${streak}-day reflection streak` : 'Reflect today to start a streak.');
}
function newInsight() { insightOffset = (insightOffset + 1) % INSIGHTS.length; renderInsight(); }
function markInsightReflected() { const d = store.get('reflected', []); if (!d.includes(dayKey())) { d.push(dayKey()); store.set('reflected', d); } renderInsight(); toast('Nice. Reflection logged ✓'); if (typeof Rewards !== 'undefined') Rewards.changed(); }
function streakOf(days) {
  const set = new Set(days); let d = new Date(); if (!set.has(dayKey(d))) d = addDays(d, -1);
  let n = 0; while (set.has(dayKey(d))) { n++; d = addDays(d, -1); } return n;
}

/* ======================= CHECK-INS ======================= */
const MOODS = [['😞', 'Very low'], ['🙁', 'Low'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];
function renderMoodRows() {
  const today = History.checkin(dayKey());
  ['homeMoodRow', 'dashMoodRow'].forEach(id => {
    $(id).innerHTML = MOODS.map(([e, l], i) => `<button class="mood-btn ${today?.mood === i + 1 ? 'selected' : ''}" title="${l}" aria-label="${l}" onclick="quickMood(${i + 1}, '${id}')">${e}</button>`).join('');
  });
  if (today) {
    $('homeCheckinTitle').textContent = `Today you're feeling: ${MOODS[today.mood - 1][1].toLowerCase()} ${MOODS[today.mood - 1][0]}`;
    $('homeCheckinSub').textContent = 'Tap to change it, or add sleep, energy and notes in your dashboard.';
    $('checkinStatus').textContent = 'Checked in today ✓. Saving again updates today’s entry.';
    $('energyIn').value = today.energy ?? 3; $('energyVal').textContent = $('energyIn').value;
    $('stressIn').value = today.stress ?? 3; $('stressVal').textContent = $('stressIn').value;
    if (today.sleep != null) $('sleepIn').value = today.sleep;
    if (today.note) $('noteIn').value = today.note;
  }
}
let pendingMood = null;
function quickMood(m, src) {
  pendingMood = m;
  if (src === 'homeMoodRow') { History.upsertCheckin(dayKey(), { mood: m }); toast('Mood logged for today'); afterMood(m); }
  else $('dashMoodRow').querySelectorAll('.mood-btn').forEach((b, i) => b.classList.toggle('selected', i === m - 1));
  renderMoodRows();
  if (src !== 'homeMoodRow') $('dashMoodRow').querySelectorAll('.mood-btn').forEach((b, i) => b.classList.toggle('selected', i === m - 1));
}
function afterMood(m) {
  if (m === 1) setTimeout(() => { openAmy(); amySay('I saw you logged a very low mood today. I’m sorry it’s a hard day. Would a short breathing exercise help, or would you like to see who you can talk to?', ['Breathing exercise', 'I need help now']); }, 500);
}
function saveCheckin() {
  const existing = History.checkin(dayKey());
  const mood = pendingMood || existing?.mood;
  if (!mood) { toast('Pick a mood first'); return; }
  const sleepV = $('sleepIn').value === '' ? null : clamp(parseFloat($('sleepIn').value), 0, 16);
  History.upsertCheckin(dayKey(), { mood, energy: +$('energyIn').value, stress: +$('stressIn').value, sleep: sleepV, note: $('noteIn').value.trim().slice(0, 1000) });
  pendingMood = null; toast('Check-in saved ✓'); afterMood(mood); renderDashboard();
}

/* ======================= DASHBOARD ======================= */
const charts = {};
const PAL = { purple: '#7c5cff', pink: '#ff6fae', cyan: '#2bb3c4', orange: '#f28a4b', ink: '#172554', grid: 'rgba(23,37,84,.07)' };
function makeChart(id, cfg) {
  if (typeof Chart === 'undefined') return;
  charts[id]?.destroy();
  cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
    plugins: { legend: { labels: { boxWidth: 12, usePointStyle: true, color: '#55536b' } } },
    scales: { x: { grid: { display: false }, ticks: { color: '#77718a', maxRotation: 0, autoSkipPadding: 12 } }, y: { grid: { color: PAL.grid }, ticks: { color: '#77718a' } } } }, cfg.options || {});
  charts[id] = new Chart($(id), cfg);
}
function emptyChart(id, msg) {
  charts[id]?.destroy(); delete charts[id];
  const box = $(id).parentElement; box.querySelector('.empty-note')?.remove();
  $(id).style.display = 'none';
  box.insertAdjacentHTML('beforeend', `<div class="empty-note">${msg}</div>`);
}
function showCanvas(id) { const box = $(id).parentElement; box.querySelector('.empty-note')?.remove(); $(id).style.display = ''; }
const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
// Age-tailored guidance shown on each user's dashboard
function guideFor(age) {
  if (age == null) return { icon: '🌱', label: 'Everyone', intro: 'Small habits that support mental wellbeing at any age.', rhythm: 'daily mood check-in, an AMSA assessment once a week',
    tips: [['😴 Protect sleep', 'Keep the same wake-up time every day.'], ['🚶 Move daily', 'A 10-minute walk lifts mood within the hour.'], ['🤝 Stay connected', 'Have one real conversation each day.']] };
  if (age <= 16) return { icon: '🎒', label: 'Teens (11–16)', intro: 'School, friendships and growing up can be a lot. These help most.', rhythm: 'daily mood check-in, an AMSA assessment once a week',
    tips: [['😴 9 hours of sleep', 'Teens need more sleep than adults. Phones out of the bedroom helps a lot.'], ['🗣 Tell a trusted adult', 'A parent, teacher or school counsellor. You don’t have to handle things alone.'], ['📵 Screen breaks', 'Notice how social media leaves you feeling. Mute what makes you feel worse.']],
    extra: '💬 Childline 1098 is free, 24×7, for anyone under 18 in India' };
  if (age <= 25) return { icon: '🎓', label: 'Young adults (17–25)', intro: 'Studies, careers, relationships and independence all at once. Look after the basics.', rhythm: 'daily mood check-in, an AMSA assessment once a week',
    tips: [['📚 Study in sprints', '25 minutes of focus, 5 minutes of rest. Sleep before exams beats cramming.'], ['💸 Name the pressure', 'Career and money worries feel smaller when you write them down and plan one step.'], ['🤝 Keep your people close', 'Loneliness peaks in this age group. Make one plan with a friend this week.']] };
  if (age <= 60) return { icon: '💼', label: 'Adults (26–60)', intro: 'Work, family and responsibilities can crowd out your own wellbeing.', rhythm: 'daily mood check-in, an AMSA assessment every 1–2 weeks',
    tips: [['🔌 End-of-work ritual', 'Close the laptop and take a short walk to switch off.'], ['🔥 Spot burnout early', 'Watch for constant tiredness, cynicism and dreading work. Act on it before it builds.'], ['🧘 Ten minutes for you', 'Every day, do something that is only for you.']] };
  return { icon: '🌿', label: 'Older adults (61+)', intro: 'Connection, movement and routine are the strongest protectors of wellbeing later in life.', rhythm: 'daily mood check-in, an AMSA assessment every 2 weeks',
    tips: [['☎️ Daily contact', 'Call or meet someone every day. Loneliness affects health as much as smoking.'], ['🚶 Gentle movement', 'Walking, yoga or gardening helps both mood and sleep.'], ['🩺 Mention mood to your doctor', 'Low mood is not a normal part of ageing, and it is treatable.']] };
}

/* ---------- Early warnings ---------- */
function earlyWarningHtml(w, where) {
  const act = w.level === 'act';
  const head = act ? 'Some things have been changing for a while' : 'Something may be changing';
  const intro = act ? 'Over the last few weeks AMSA has noticed several changes. This isn’t a diagnosis, but it is a good moment to reach out.'
    : 'AMSA noticed a change that has lasted more than a day or two. It may be nothing, but it’s worth paying attention to.';
  return `<h3>${act ? '🧡' : '💛'} ${head}</h3><p>${intro}</p><ul>${w.items.map(i => `<li>${esc(i.text)}</li>`).join('')}</ul>
    <div class="ew-actions">${act ? '<button class="primary" onclick="openHelp()">Get help now</button>' : ''}
      <button class="secondary" onclick="showSection('support')">🩺 Talk to a professional</button>
      <button class="secondary" onclick="toggleAmy()">💬 Talk to Amy</button>
      ${where === 'dash' ? '<button class="secondary" onclick="showAssessmentIntro()">🧠 Take an assessment</button><button class="linkish" onclick="dismissWarning()">Hide until something changes</button>' : ''}</div>
    <small>Early warnings compare your recent weeks with your own earlier results. A single bad day never triggers one.</small>`;
}
function currentWarning() { try { return AMSATrends.analyse(History.all()); } catch (e) { console.warn(e); return { level: 'none', items: [] }; } }
function renderEarlyWarning(id, where) {
  const el = $(id); if (!el || typeof AMSATrends === 'undefined') return;
  const w = currentWarning();
  const hidden = w.level === 'none' || (where === 'dash' && store.get('ewDismissed') === w.signature && !w.items.some(i => i.kind === 'safety'));
  el.hidden = hidden; if (hidden) return;
  el.className = 'early-warning' + (w.level === 'act' ? ' act' : '');
  el.innerHTML = earlyWarningHtml(w, where);
}
function dismissWarning() { store.set('ewDismissed', currentWarning().signature); $('earlyWarning').hidden = true; toast('Hidden. It will come back if anything else changes.'); }

function renderDashboard() {
  renderMoodRows();
  renderEarlyWarning('earlyWarning', 'dash');
  const all = History.all(), checks = History.checkins();
  const today = new Date();
  const streak = streakOf(checks.map(c => c.date));
  const inRange = (e, from, to) => { const d = parseDay(e.date); return d >= from && d <= to; };
  const d0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const wk = checks.filter(c => inRange(c, addDays(d0, -6), d0)), prevWk = checks.filter(c => inRange(c, addDays(d0, -13), addDays(d0, -7)));
  const moodNow = avg(wk.map(c => c.mood)), moodPrev = avg(prevWk.map(c => c.mood));
  const lastA = History.of('assessment').pop(), lastW = History.of('selftest', 'wellbeing').pop();
  const prevA = History.of('assessment').slice(-2, -1)[0];

  const hr = today.getHours();
  const whoName = Auth.user ? ', ' + firstName() : '';
  $('dashTitle').textContent = (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + whoName + '.' + (History.checkin(dayKey()) ? ' You’ve checked in today.' : ' How are you today?');
  const age = Auth.user ? ageFromDob(Auth.user.dob) : null;
  const guide = guideFor(age);
  $('dashSubtitle').innerHTML = Auth.user
    ? `☁️ Synced to your account${Sync.queue.length ? ' (' + Sync.queue.length + ' waiting to upload)' : ''} · Age ${age} · ${age <= 16 ? 'YP-CORE' : 'CORE-10'} · ${esc(guide.label)} dashboard`
    : (Auth.server ? '📱 Guest mode: stored only in this browser. <a href="#" onclick="showAuth(\'signup\');return false">Create a free account</a> to keep your history safe and use it on any device.' : 'Everything here is stored only in this browser.');
  renderReminders();
  $('noteIn').placeholder = Auth.user ? 'Anything on your mind? (optional, private to your account)' : 'Anything on your mind? (optional, stays on this device)';
  const ge = Auth.user ? guestEntries().length : 0;
  $('importBanner').hidden = !ge;
  if (ge) $('importBanner').innerHTML = `📥 This device has <b>${ge}</b> entries from before you signed in. <button class="secondary" onclick="importGuestData()">Add them to my account</button>`;
  $('forYou').innerHTML = `<h3>${guide.icon} For you: ${esc(guide.label)}</h3><div class="sub">${esc(guide.intro)}</div>
    <div class="amy-suggestions">${guide.tips.map(([t, d]) => `<div class="amy-suggestion"><strong>${t}</strong><span>${d}</span></div>`).join('')}</div>
    <div class="foryou-foot"><span>📅 Suggested rhythm: ${guide.rhythm}</span>${guide.extra ? `<span>${guide.extra}</span>` : ''}</div>`;

  const kpi = (label, value, sub) => `<div class="kpi"><small>${label}</small><strong>${value}</strong><em>${sub}</em></div>`;
  $('kpiGrid').innerHTML = [
    kpi('Check-in streak', streak ? `${streak} 🔥` : '0', streak ? (streak === 1 ? 'day, keep it going' : 'days in a row') : 'Check in today to start'),
    kpi('Avg mood (7 days)', moodNow ? moodNow.toFixed(1) + ' / 5' : '–', moodNow && moodPrev ? `${moodNow >= moodPrev ? '▲' : '▼'} ${Math.abs(moodNow - moodPrev).toFixed(1)} vs previous week` : `${wk.length} check-in${wk.length === 1 ? '' : 's'} this week`),
    kpi('Latest WHO-5', lastW ? lastW.value : '–', lastW ? `wellbeing, ${fmtDay(lastW.date)}` : 'Take the Wellbeing Check'),
    kpi('Latest AMSA index', lastA ? `${lastA.composite}` : '–', lastA ? `<span class="pill ${lastA.flag}">${lastA.band}</span>${prevA ? ` ${lastA.composite <= prevA.composite ? '▼' : '▲'} ${Math.abs(lastA.composite - prevA.composite)} vs last` : ''}` : 'No assessment yet')
  ].join('');

  // Mood chart (30 days)
  const days = [...Array(30)].map((_, i) => dayKey(addDays(d0, i - 29)));
  const byDay = Object.fromEntries(checks.map(c => [c.date, c]));
  if (checks.length) {
    showCanvas('moodChart');
    makeChart('moodChart', { type: 'line', data: { labels: days.map(fmtDay), datasets: [
      { label: 'Mood', data: days.map(d => byDay[d]?.mood ?? null), borderColor: PAL.purple, backgroundColor: 'rgba(124,92,255,.12)', fill: true, tension: .35, spanGaps: true, pointRadius: 3 },
      { label: 'Energy', data: days.map(d => byDay[d]?.energy ?? null), borderColor: PAL.cyan, tension: .35, spanGaps: true, pointRadius: 2 },
      { label: 'Stress', data: days.map(d => byDay[d]?.stress ?? null), borderColor: PAL.orange, borderDash: [4, 4], tension: .35, spanGaps: true, pointRadius: 2 }] },
      options: { scales: { x: { grid: { display: false }, ticks: { color: '#77718a', maxRotation: 0, autoSkipPadding: 14 } }, y: { min: 1, max: 5, ticks: { stepSize: 1, color: '#77718a' }, grid: { color: PAL.grid } } } } });
  } else emptyChart('moodChart', 'Your first check-in will appear here. Pick a mood on the right ➜');

  const asr = History.of('assessment').slice(-20);
  if (asr.length) {
    showCanvas('assessChart');
    makeChart('assessChart', { type: 'line', data: { labels: asr.map(a => fmtDay(a.date)), datasets: [
      { label: 'Combined', data: asr.map(a => a.composite), borderColor: PAL.purple, borderWidth: 3, tension: .3, pointRadius: 4 },
      { label: 'Questionnaire', data: asr.map(a => a.qIndex), borderColor: PAL.ink, borderDash: [5, 4], tension: .3, pointRadius: 2 },
      { label: 'Face', data: asr.map(a => a.face), borderColor: PAL.pink, tension: .3, pointRadius: 2, spanGaps: true },
      { label: 'Voice', data: asr.map(a => a.voice), borderColor: PAL.cyan, tension: .3, pointRadius: 2, spanGaps: true }] },
      options: { scales: { x: { grid: { display: false }, ticks: { color: '#77718a' } }, y: { min: 0, max: 100, grid: { color: PAL.grid }, ticks: { color: '#77718a' } } } } });
  } else emptyChart('assessChart', 'Complete an AMSA assessment to see your trend.');

  const who = History.of('selftest', 'wellbeing').slice(-20);
  if (who.length) {
    showCanvas('whoChart');
    makeChart('whoChart', { type: 'bar', data: { labels: who.map(w => fmtDay(w.date)), datasets: [{ label: 'WHO-5', data: who.map(w => w.value), backgroundColor: who.map(w => w.value <= 28 ? '#ff9fa8' : w.value <= 50 ? '#ffd27a' : '#9b87ff'), borderRadius: 8, maxBarThickness: 36 }] },
      options: { plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: '#77718a' } }, y: { min: 0, max: 100, grid: { color: PAL.grid }, ticks: { color: '#77718a' } } } } });
  } else emptyChart('whoChart', 'Take the WHO-5 Wellbeing Check to track this.');

  // Weekly summary
  const sleepAvg = avg(wk.filter(c => c.sleep != null).map(c => c.sleep));
  const parts = [];
  if (wk.length) {
    parts.push(`<b>This week:</b> ${wk.length} check-in${wk.length > 1 ? 's' : ''}, average mood <b>${moodNow.toFixed(1)}/5</b>${moodPrev ? ` (${moodNow > moodPrev ? 'up' : moodNow < moodPrev ? 'down' : 'flat'} from ${moodPrev.toFixed(1)} last week)` : ''}${sleepAvg != null ? `, average sleep <b>${sleepAvg.toFixed(1)}h</b>` : ''}.`);
    const lowDays = wk.filter(c => c.mood <= 2).length;
    const withSleep = checks.filter(c => c.sleep != null);
    if (withSleep.length >= 5) {
      const good = avg(withSleep.filter(c => c.sleep >= 7).map(c => c.mood)), poor = avg(withSleep.filter(c => c.sleep < 7).map(c => c.mood));
      if (good != null && poor != null && Math.abs(good - poor) >= 0.4) parts.push(`Pattern: your mood averages <b>${good.toFixed(1)}</b> after 7+ hours of sleep vs <b>${poor.toFixed(1)}</b> after less.`);
    }
    if (lowDays >= 4) parts.push(`You've had ${lowDays} low days this week. That's a lot to carry. Talking to someone could help. <a href="#" onclick="openHelp();return false">See support options</a>.`);
  } else parts.push('<b>Start your streak:</b> a daily check-in takes 20 seconds. After a week you’ll see your mood patterns here.');
  if (lastA) parts.push(`Last AMSA assessment (${fmtDay(lastA.date)}): <b>${lastA.band}</b>, ${lastA.instrument} score ${lastA.score}/40.${lastA.safety ? ' <b>You told us about thoughts of self-harm.</b> Please keep reaching out.' : ''}`);
  if (!lastA || (Date.now() - lastA.ts) / 864e5 >= 7) parts.push('<a href="#" onclick="showAssessmentIntro();return false">Take a weekly AMSA assessment →</a>');
  $('weeklySummary').innerHTML = parts.join(' ');

  // History table
  const rows = [...all].sort((a, b) => b.ts - a.ts).slice(0, 25);
  $('historyTable').innerHTML = rows.length ? `<thead><tr><th>Date</th><th>Type</th><th>Result</th></tr></thead><tbody>` + rows.map(e => {
    let type = '', res = '';
    if (e.kind === 'checkin') { type = 'Check-in'; res = `${MOODS[e.mood - 1]?.[0] || ''} ${MOODS[e.mood - 1]?.[1] || ''}${e.energy ? ` · energy ${e.energy}/5` : ''}${e.stress ? ` · stress ${e.stress}/5` : ''}${e.sleep != null ? ` · ${e.sleep}h sleep` : ''}${e.note ? `<div style="color:var(--muted);margin-top:3px">“${esc(e.note.slice(0, 120))}”</div>` : ''}`; }
    else if (e.kind === 'assessment') { type = 'AMSA ' + e.instrument; res = `<span class="pill ${e.flag}">${esc(e.band)}</span> score ${e.score}/40 · combined ${e.composite}${e.face != null ? ` · face ${e.face}` : ''}${e.voice != null ? ` · voice ${e.voice}` : ''}<button class="mini" onclick="downloadAssessmentReport('${esc(e.id)}')">📄 PDF</button>`; }
    else { type = TESTS[e.test]?.title.replace(/^\S+\s/, '') || e.test; res = e.value != null ? `${e.value}${e.test === 'wellbeing' ? '/100' : '%'}` : e.bars.map(b => `${b.label.split(' ')[0]} ${b.pct}%`).join(' · '); }
    return `<tr><td style="white-space:nowrap">${fmtDay(e.date)}</td><td>${esc(type)}</td><td>${res}</td></tr>`;
  }).join('') + '</tbody>' : '<tr><td class="empty-note">No entries yet.</td></tr>';
}
function exportData() {
  const profile = Auth.user ? { name: Auth.user.name, email: Auth.user.email, dob: Auth.user.dob } : null;
  const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), profile, history: History.all(), reflected: store.get('reflected', []) }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `amsa-data-${dayKey()}.json`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function copyData() {
  try { await navigator.clipboard.writeText(JSON.stringify({ history: History.all(), reflected: store.get('reflected', []) }, null, 2)); toast('Copied to clipboard'); }
  catch (e) { toast('Copy isn’t allowed here. Use Export instead.'); }
}
let clearArmed = 0;
function clearData() {
  if (Date.now() - clearArmed > 4000) { clearArmed = Date.now(); toast('Tap “Delete all my data” again to confirm'); return; }
  History.clear(); store.set('reflected', []); clearArmed = 0; toast('All AMSA data deleted from this device'); renderDashboard(); renderTestGrid();
}

/* ======================= AMY: see js/amy.js ======================= */

/* ======================= PWA ======================= */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('installBtn').style.display = ''; });
async function installApp() { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; $('installBtn').style.display = 'none'; }
try { if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }

/* ======================= INIT (called by auth.js once the user is known) ======================= */
let appStarted = false;
function startApp() {
  document.body.classList.remove('auth-mode');
  $('authSection').style.display = 'none';
  renderAvatars(); renderResources(); renderTestGrid(); renderMoodRows(); renderInsight();
  hideAll();
  const h = location.hash.slice(1);
  $(SECTIONS[h] || SECTIONS.home).style.display = 'block';
  if (h === 'dashboard') renderDashboard();
  if (h === 'support') renderSupport();
  if (h === 'org') renderOrg();
  renderFeature(h);
  if (typeof Rewards !== 'undefined') Rewards.resync();
  personaliseHome();
  if (typeof applyLang === 'function') applyLang();
  if (!store.get('onboarded')) $('onboardModal').classList.add('show');
  if (appStarted) return; appStarted = true;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeHelp(); closeLegal(); closeSelfTest(); closeDrawer(); closeProfile?.(); $('amyPanel').classList.remove('open'); if ($('calmModal').classList.contains('show')) Calm.close(); if ($('gameModal').classList.contains('show')) Games.close(); } });
  window.addEventListener('pagehide', () => stopMedia());
}
function personaliseHome() {
  const n = Auth.user ? firstName() : '';
  const hr = new Date().getHours();
  const hi = typeof LANG !== 'undefined' && LANG === 'hi';
  $('homeGreeting').textContent = n ? (hi ? `${hr < 12 ? 'सुप्रभात' : hr < 17 ? 'नमस्ते' : 'शुभ संध्या'}, ${n} 👋` : `Good ${hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening'}, ${n} 👋`) : (hi ? 'AMSA • आपकी निजी जगह' : 'AMSA • YOUR PERSONAL INSIGHT SPACE');
}

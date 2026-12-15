/* AMSA Behaviour Markers
 * On-device tracking of non-verbal behaviour during the assessment: blink rate, looking away, head movement,
 * facial expressiveness, hand-to-face touching, posture (when the shoulders are visible) and answer delay.
 *
 * Models: Human (MIT, @vladmandic/human) with BlazeFace + FaceMesh (468 points) + Iris, HandTrack and MoveNet Lightning,
 * run in the browser with TensorFlow.js by js/vision-engine.js, normally on a background thread (js/vision.js).
 * Only numeric summaries leave this file; no frames are stored.
 *
 * These are research-informed behavioural observations, NOT validated clinical markers. Reference ranges are broad
 * heuristics until a person has 3 assessments; after that each marker is compared with the person's own usual level.
 */
'use strict';
(function (root) {
  const MIN_BASELINE = 3;          // assessments needed before personal comparison
  const PULSE_GOOD = 0.6, PULSE_FAIR = 0.5;   // share of windows that must agree; calibrated in tests/rppg_unit.js
  const SLOW_STOP_MS = 1500;       // stop if the device can only manage < ~0.7 fps
  const GROUPS = { face: 'Eyes & face', body: 'Head & body', speech: 'Speech & answering', heart: 'Heart & breathing' };
  const MARKERS = {
    blink:   { g: 'face', name: 'Blink rate', unit: '/min', w: 1, dir: 'high', ref: [8, 24], floor: 3, meaning: 'Blinking much more than usual is linked with stress, anxiety and tiredness.' },
    away:    { g: 'face', name: 'Looking away', unit: '%', w: 1, dir: 'high', ref: [0, 20], floor: 6, meaning: 'Often looking away from the screen can reflect avoidance, discomfort or low mood.' },
    droop:   { g: 'face', name: 'Eyelid droop', unit: '%', w: 0.7, dir: 'high', ref: [0, 15], floor: 6, meaning: 'Eyes that stay partly closed for much of the time are a sign of tiredness or low energy.' },
    express: { g: 'face', name: 'Facial expressiveness', unit: '/100', w: 1, dir: 'low', ref: [35, 100], floor: 8, meaning: 'A face that moves and smiles less than usual can be a sign of flat or low mood.' },
    furrow:  { g: 'face', name: 'Brow furrowing', unit: '%', w: 0.7, dir: 'high', ref: [0, 20], floor: 8, meaning: 'Drawing the eyebrows together often goes with worry, effort or distress.' },
    lip:     { g: 'face', name: 'Lip pressing / jaw tension', unit: '%', w: 0.6, dir: 'high', ref: [0, 20], floor: 8, meaning: 'Pressing the lips together while silent is a common sign of tension or holding back.' },
    motion:  { g: 'body', name: 'Head movement', unit: '°/s', w: 1, dir: 'both', ref: [1.5, 10], floor: 1.2, meaning: 'Unusual stillness can go with slowed energy; constant movement can go with restlessness.' },
    touch:   { g: 'body', name: 'Hand-to-face touching', unit: '/min', w: 0.7, dir: 'high', ref: [0, 1.5], floor: 0.6, meaning: 'Frequent face touching or fidgeting is a common sign of nervousness.' },
    posture: { g: 'body', name: 'Head and shoulder posture', unit: '', w: 0.7, dir: 'low', ref: null, floor: 0.06, meaning: 'A head that sits lower than usual relative to the shoulders can reflect slumping or low energy.' },
    delay:   { g: 'speech', name: 'Answer start delay', unit: 's', w: 1, dir: 'high', ref: [0, 3.5], floor: 0.6, meaning: 'Taking longer to start speaking can reflect slowed thinking, low energy or hesitation.' },
    rate:    { g: 'speech', name: 'Speaking rate', unit: 'syll/s', w: 0.9, dir: 'both', ref: [3.5, 6.5], floor: 0.5, meaning: 'Speaking much slower than usual can go with low mood; much faster can go with anxiety.' },
    pauses:  { g: 'speech', name: 'Long pauses', unit: '/min', w: 0.8, dir: 'high', ref: [0, 10], floor: 3, meaning: 'More long silences in the middle of speaking can reflect slowed thinking or difficulty concentrating.' },
    fillers: { g: 'speech', name: 'Hesitation sounds', unit: '/min', w: 0.6, dir: 'high', ref: [0, 3], floor: 1.5, meaning: 'More “umm” and “uhh” sounds than usual can reflect hesitation or nervousness (estimated).' },
    shaky:   { g: 'speech', name: 'Voice steadiness', unit: 'st', w: 0.7, dir: 'high', ref: [0, 0.45], floor: 0.1, meaning: 'Small rapid wobbles in pitch (higher number = shakier voice) can go with nervousness or strain.' },
    changes: { g: 'speech', name: 'Answer changes', unit: '', w: 0.6, dir: 'high', ref: [0, 2], floor: 1.5, meaning: 'Changing answers or going back often can reflect indecision or second-guessing.' },
    hr:      { g: 'heart', name: 'Heart rate (camera)', unit: 'bpm', w: 0.9, dir: 'high', ref: [55, 100], floor: 6, meaning: 'A pulse higher than usual while sitting can reflect stress or anxiety, but also caffeine, heat or recent activity.' },
    rr:      { g: 'heart', name: 'Breathing rate (approx.)', unit: '/min', w: 0, dir: 'high', ref: [10, 22], floor: 3, meaning: 'Shown for information only: reading aloud changes how you breathe, so it is not scored.' }
  };
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const pct = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const sd = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1)); };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const DEG = 180 / Math.PI;

  /* ---------------- per-frame feature extraction (pure) ---------------- */
  const L_EYE = [33, 160, 158, 133, 153, 144], R_EYE = [362, 385, 387, 263, 373, 380];
  function ear(m, e) { const [p1, p2, p3, p4, p5, p6] = e.map(i => m[i]); return (dist(p2, p6) + dist(p3, p5)) / (2 * dist(p1, p4) + 1e-6); }
  function frameFeatures(res, now) {
    const f = res.face && res.face[0];
    const out = { t: now, face: false };
    if (!f || !f.mesh || f.mesh.length < 468 || (f.score ?? 1) < 0.5) return out;
    const m = f.mesh, iod = dist(m[33], m[263]) || 1;
    out.face = true;
    out.ear = (ear(m, L_EYE) + ear(m, R_EYE)) / 2;
    if (f.rotation && f.rotation.angle) {
      out.yaw = f.rotation.angle.yaw * DEG; out.pitch = f.rotation.angle.pitch * DEG; out.roll = f.rotation.angle.roll * DEG;
      const g = f.rotation.gaze || { bearing: 0, strength: 0 };
      out.gx = g.strength * Math.cos(g.bearing); out.gy = g.strength * Math.sin(g.bearing);
    }
    // brow height above the upper eyelid, and mouth-corner width, both relative to eye distance (scale-free)
    out.brow = ((m[105][1] < m[159][1] ? m[159][1] - m[105][1] : 0) + (m[334][1] < m[386][1] ? m[386][1] - m[334][1] : 0)) / 2 / iod;
    out.mouthW = dist(m[61], m[291]) / iod;
    out.furrow = dist(m[55], m[285]) / iod;                               // inner-brow gap
    out.lip = (dist(m[0], m[13]) + dist(m[14], m[17])) / iod;             // visible lip thickness
    // skin regions for heart rate: forehead and both cheeks (video pixel coordinates)
    const browY = Math.min(m[105][1], m[334][1]), top = m[10][1], fx0 = m[109][0], fx1 = m[338][0], cs = 0.22 * iod;
    out.roi = [[fx0 + 0.15 * (fx1 - fx0), top + 0.3 * (browY - top), 0.7 * (fx1 - fx0), 0.45 * (browY - top), 2],
               [m[50][0] - cs / 2, m[50][1] - cs / 2, cs, cs, 1], [m[280][0] - cs / 2, m[280][1] - cs / 2, cs, cs, 1]];
    // hand overlapping an enlarged face box
    if (Array.isArray(res.hand)) {
      const [x, y, w, h] = f.box, X = x - 0.25 * w, Y = y - 0.25 * h, W2 = w * 1.5, H2 = h * 1.6;
      out.hand = res.hand.some(hd => hd.score > 0.5 && hd.box[0] < X + W2 && hd.box[0] + hd.box[2] > X && hd.box[1] < Y + H2 && hd.box[1] + hd.box[3] > Y);
    }
    // posture: how far the nose sits above the shoulder line, relative to shoulder width
    const b = res.body && res.body[0];
    if (b && b.keypoints) {
      const k = n => b.keypoints.find(p => p.part === n && p.score > 0.35);
      const ls = k('leftShoulder'), rs = k('rightShoulder'), no = k('nose');
      if (ls && rs && no) { const sw = dist(ls.position, rs.position); if (sw > 20) { out.post = ((ls.position[1] + rs.position[1]) / 2 - no.position[1]) / sw; out.shY = (ls.position[1] + rs.position[1]) / 2 / sw; } }
    }
    return out;
  }

  /* ---------------- heart rate from the camera (POS, Wang et al. 2017) and breathing ---------------- */
  function resampleUniform(t, v, fs) {   // t in ms (sorted), v numbers -> evenly spaced at fs Hz
    const out = [], n = Math.floor((t[t.length - 1] - t[0]) / 1000 * fs);
    let j = 0;
    for (let i = 0; i <= n; i++) {
      const tt = t[0] + i * 1000 / fs;
      while (j < t.length - 2 && t[j + 1] < tt) j++;
      const f = (tt - t[j]) / Math.max(1e-6, t[j + 1] - t[j]);
      out.push(v[j] + (v[j + 1] - v[j]) * Math.max(0, Math.min(1, f)));
    }
    return out;
  }
  function segments(samples, maxGapMs, minSecs) {
    const segs = []; let cur = [];
    for (const s of samples) { if (cur.length && s[0] - cur[cur.length - 1][0] > maxGapMs) { segs.push(cur); cur = []; } cur.push(s); }
    if (cur.length) segs.push(cur);
    return segs.filter(g => (g[g.length - 1][0] - g[0][0]) / 1000 >= minSecs);
  }
  // Dominant frequency of x (Hz) in [f0, f1] with an SNR in dB (power near the peak and its harmonic vs the rest of the band)
  function spectralPeak(x, fs, f0, f1, harmonic) {
    const n = x.length, m = mean(x), w = x.map((v, i) => (v - m) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1))));
    const step = (f1 - f0) / 240, P = [];
    for (let k = 0; k <= 240; k++) {
      const f = f0 + k * step; let re = 0, im = 0;
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * f * i / fs; re += w[i] * Math.cos(a); im -= w[i] * Math.sin(a); }
      P.push([f, re * re + im * im]);
    }
    let best = P[0]; for (const p of P) if (p[1] > best[1]) best = p;
    const near = f => P.filter(p => Math.abs(p[0] - f) <= (harmonic ? 0.2 : 0.04)).reduce((s, p) => s + p[1], 0);
    let h2 = 0;
    if (harmonic) {   // harmonic power, computed directly even when it lies above the search band
      for (let df = -0.2; df <= 0.2001; df += step) { const f = 2 * best[0] + df; if (f >= fs / 2) continue; let re = 0, im = 0; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * f * i / fs; re += w[i] * Math.cos(a); im -= w[i] * Math.sin(a); } h2 += re * re + im * im; }
    }
    const inBandH2 = harmonic && 2 * best[0] <= f1 ? near(2 * best[0]) : 0;
    const sig = near(best[0]) + h2;
    const tot = P.reduce((s, p) => s + p[1], 0) - inBandH2 + h2;
    return { f: best[0], snr: 10 * Math.log10(sig / Math.max(1e-12, tot - sig)) };
  }
  // samples: [[t_ms, r, g, b], ...] skin colour means. Returns heart rate with a quality grade.
  function pulse(samples, debug) {
    const fs = 20, L = Math.round(1.6 * fs), win = 12 * fs, stepW = 4 * fs, est = [];
    let windows = 0;
    for (const seg of segments(samples, 500, 12)) {
      const t = seg.map(s => s[0]), R = resampleUniform(t, seg.map(s => s[1]), fs), G = resampleUniform(t, seg.map(s => s[2]), fs), B = resampleUniform(t, seg.map(s => s[3]), fs);
      const n = R.length, H = new Array(n).fill(0);
      for (let k = 0; k + L <= n; k++) {
        const r = R.slice(k, k + L), g = G.slice(k, k + L), b = B.slice(k, k + L), mr = mean(r), mg = mean(g), mb = mean(b);
        if (!(mr > 0 && mg > 0 && mb > 0)) continue;
        const s1 = [], s2 = [];
        for (let i = 0; i < L; i++) { const rn = r[i] / mr, gn = g[i] / mg, bn = b[i] / mb; s1.push(gn - bn); s2.push(gn + bn - 2 * rn); }
        const al = sd(s1) / (sd(s2) || 1e-9), h = s1.map((v, i) => v + al * s2[i]), mh = mean(h);
        for (let i = 0; i < L; i++) H[k + i] += h[i] - mh;
      }
      // zero-phase first-order high-pass at 0.6 Hz removes lighting drift and slow movement before the spectrum
      const hp = x => { const a = 1 / (1 + 2 * Math.PI * 0.6 / fs), y = new Array(x.length).fill(0); for (let i = 1; i < x.length; i++) y[i] = a * (y[i - 1] + x[i] - x[i - 1]); return y; };
      const Hf = hp(hp(H).reverse()).reverse();
      for (let k = 0; k + win <= n; k += stepW) {
        windows++;
        const pk = spectralPeak(Hf.slice(k, k + win), fs, 0.65, 3.1, true);
        if (debug) debug.push({ bpm: pk.f * 60, snr: pk.snr });
        // A peak sitting on the edge of the search band is leakage from drift or noise, not a heartbeat: reject it.
        if (pk.f < 0.75 || pk.f > 3.0) continue;
        est.push({ bpm: pk.f * 60, snr: pk.snr });
      }
    }
    if (!windows) return { bpm: null, quality: 'none', windows: 0, accepted: 0 };
    if (!est.length) return { bpm: null, quality: 'low', windows, accepted: 0, agreement: 0 };
    // A real heartbeat gives the same answer window after window; noise jumps around the 42-180 bpm band.
    // Find the 10-bpm range holding the most window estimates and measure how many agree with it.
    let bestC = 0, bestLo = 0;
    for (let lo = 40; lo <= 175; lo += 1) { const c = est.filter(e => e.bpm >= lo && e.bpm < lo + 10).length; if (c > bestC) { bestC = c; bestLo = lo; } }
    const agree = est.filter(e => e.bpm >= bestLo && e.bpm < bestLo + 10), frac = agree.length / windows;
    const bpm = median(agree.map(e => e.bpm));
    const quality = windows >= 6 && frac >= PULSE_GOOD ? 'good' : windows >= 4 && frac >= PULSE_FAIR ? 'fair' : 'low';
    return { bpm: quality === 'low' ? null : bpm, quality, windows, accepted: agree.length, agreement: Math.round(frac * 100) / 100 };
  }
  // breathing from slow shoulder movement: [[t_ms, y], ...]
  function breathing(series) {
    const fs = 4, win = 30 * fs, stepW = 5 * fs, est = []; let windows = 0;
    for (const seg of segments(series, 2500, 30)) {
      const y = resampleUniform(seg.map(s => s[0]), seg.map(s => s[1]), fs);
      for (let k = 0; k + win <= y.length; k += stepW) { windows++; const pk = spectralPeak(y.slice(k, k + win), fs, 0.12, 0.6, false); if (pk.snr > 0) est.push(pk.f * 60); }
    }
    if (!windows) return { rpm: null, quality: 'none' };
    return { rpm: est.length ? median(est) : null, quality: est.length >= 3 && est.length / windows >= 0.5 ? 'fair' : 'low' };
  }

  /* ---------------- session summary (pure, testable in Node) ---------------- */
  // frames: [{t(ms), q, face, ear, yaw, pitch, roll, gx, gy, brow, mouthW, hand, post}]
  // delays: [{q, s}], smileFrac: share of face-api frames that were "happy" (0–1) or null
  function summarise(frames, delays, smileFrac, history, extra) {
    extra = extra || {};
    const fr = frames.filter(f => f.face);
    if (fr.length < 10) return { ok: false, reason: 'not-enough-face', secs: 0 };
    const t0 = frames[0].t, t1 = frames[frames.length - 1].t;
    // only count time where tracking was continuous (gaps over 1.5 s are excluded)
    let tracked = 0; for (let i = 1; i < fr.length; i++) { const dt = fr[i].t - fr[i - 1].t; if (dt < 1500) tracked += dt; }
    const secs = tracked / 1000, mins = secs / 60;
    const fps = fr.length / Math.max(1, (t1 - t0) / 1000);
    const m = {}, notes = [];

    // Blink rate: adaptive threshold relative to this person's open-eye level; needs >= 6 fps to catch short blinks
    const ears = fr.map(f => f.ear).filter(x => x != null);
    if (fps >= 6 && ears.length > 20 && secs >= 20) {
      const open = pct(ears, 0.8), thr = open * 0.72;
      let blinks = 0, closed = false, lastBlink = -1e9;
      for (const f of fr) {
        if (f.ear == null) continue;
        if (!closed && f.ear < thr) { closed = true; if (f.t - lastBlink > 180) { blinks++; lastBlink = f.t; } }
        else if (closed && f.ear > thr * 1.08) closed = false;
      }
      m.blink = blinks / mins;
    } else notes.push('Blink rate needs a faster camera rate than this device managed.');

    // Looking away: head or gaze deviating from where this person usually looks at the screen
    const ang = fr.filter(f => f.yaw != null);
    if (ang.length > 10) {
      const my = median(ang.map(f => f.yaw)), mp = median(ang.map(f => f.pitch)), mgx = median(ang.map(f => f.gx)), mgy = median(ang.map(f => f.gy));
      const isAway = f => Math.abs(f.yaw - my) > 20 || Math.abs(f.pitch - mp) > 18 || Math.hypot(f.gx - mgx, f.gy - mgy) > 0.45;
      const flags = ang.map(isAway);
      m.away = 100 * flags.filter(Boolean).length / ang.length;
      // Head movement while engaged: smooth the angles (3-frame average) to remove landmark jitter, skip look-away
      // moments (counted above), measure over ~0.5 s steps and take a trimmed mean in degrees per second.
      const sm = ang.map((f, i) => {
        const w = [ang[i - 1], f, ang[i + 1]].filter((g, j) => g && !flags[i - 1 + j] && Math.abs(g.t - f.t) < 1200);
        return { t: f.t, y: mean(w.map(g => g.yaw)), p: mean(w.map(g => g.pitch)), r: mean(w.map(g => g.roll)) };
      });
      const step = Math.max(1, Math.round(fps * 0.5)), sp = [];
      for (let i = step; i < sm.length; i++) {
        const j = i - step; if (flags.slice(j, i + 1).some(Boolean)) continue;
        const dt = (sm[i].t - sm[j].t) / 1000; if (dt <= 0 || dt > 1.5) continue;
        sp.push(Math.hypot(sm[i].y - sm[j].y, sm[i].p - sm[j].p, sm[i].r - sm[j].r) / dt);
      }
      if (sp.length > 8) { const s2 = sp.slice().sort((x, y) => x - y).slice(0, Math.ceil(sp.length * 0.9)); m.motion = mean(s2); }
    }

    // Expressiveness: brow movement range + mouth-corner (smile) range + smile frames from the expression model
    const brows = fr.map(f => f.brow).filter(x => x != null), mw = fr.map(f => f.mouthW).filter(x => x != null);
    if (brows.length > 10) {
      const browR = pct(brows, 0.9) - pct(brows, 0.1), mouthR = pct(mw, 0.9) - pct(mw, 0.1);
      const s = 0.4 * clamp01(browR / 0.08) + 0.3 * clamp01(mouthR / 0.12) + 0.3 * (smileFrac == null ? clamp01(mouthR / 0.12) : clamp01(smileFrac / 0.2));
      m.express = 100 * s;
    }

    // Hand-to-face touches per minute (count separate episodes)
    const hf = fr.filter(f => f.hand != null);
    if (hf.length > 10) {
      let eps = 0, on = false, lastOff = -1e9;
      for (const f of hf) { if (f.hand && !on) { if (f.t - lastOff > 1000) eps++; on = true; } else if (!f.hand && on) { on = false; lastOff = f.t; } }
      m.touch = eps / Math.max(mins, 0.25);
    }

    // Eyelid droop: share of non-blink frames with the eyes partly closed (works at any frame rate)
    if (ears.length > 20) {
      const open = pct(ears, 0.8), droop = ears.filter(e => e >= open * 0.72 && e < open * 0.86).length;
      m.droop = 100 * droop / ears.filter(e => e >= open * 0.72).length;
    }
    // Brow furrowing: inner brows drawn together compared with this session's relaxed gap
    const fur = fr.map(f => f.furrow).filter(x => x != null);
    if (fur.length > 20) { const relaxed = pct(fur, 0.85); m.furrow = 100 * fur.filter(x => x < relaxed * 0.93).length / fur.length; }
    // Lip pressing while silent (speaking frames excluded)
    const lips = fr.filter(f => f.lip != null && !f.sp).map(f => f.lip);
    if (lips.length > 20) { const relaxed = pct(lips, 0.75); m.lip = 100 * lips.filter(x => x < relaxed * 0.8).length / lips.length; }

    // Speech, answering and physiology measured elsewhere
    const sp = extra.speech || {};
    if (sp.rate > 0) m.rate = sp.rate;
    if (sp.pauses != null) m.pauses = sp.pauses;
    if (sp.fillers != null) m.fillers = sp.fillers;
    if (sp.shaky > 0) m.shaky = sp.shaky;
    if (extra.changes != null) m.changes = extra.changes;
    if (extra.hr && extra.hr.bpm && extra.hr.quality !== 'low') m.hr = extra.hr.bpm;
    else if (extra.hr && extra.hr.windows) notes.push('Heart rate could not be read reliably (try brighter, even light on your face and keeping still).');
    else if (extra.hr) notes.push('Heart rate needs at least 12 seconds of smooth, steady camera tracking, which this device did not manage.');
    if (extra.rr && extra.rr.rpm && extra.rr.quality !== 'low') m.rr = extra.rr.rpm;

    // Posture (only meaningful against the person's own usual position)
    const posts = fr.map(f => f.post).filter(x => x != null);
    if (posts.length >= 5) m.posture = median(posts);

    // Answer delay: median time from a question appearing to the person starting to speak
    const ds = (delays || []).map(d => d.s).filter(s => s > 0.15 && s < 60);
    if (ds.length >= 3) m.delay = median(ds);

    // ----- compare: personal baseline (>= 3 previous sessions) or broad reference ranges -----
    const prev = (history || []).filter(h => h && h.m).slice(-10);
    const personal = prev.length >= MIN_BASELINE;
    const result = {};
    let wsum = 0, csum = 0;
    for (const [k, v] of Object.entries(m)) {
      const D = MARKERS[k]; if (!D || v == null || !isFinite(v)) continue;
      let concern = null, compare = '', usual = null;
      const past = prev.map(h => h.m[k]).filter(x => x != null && isFinite(x));
      if (personal && past.length >= MIN_BASELINE) {
        usual = mean(past);
        const floor = D.floor;
        const z = (v - usual) / Math.max(sd(past), floor);
        const zz = D.dir === 'high' ? z : D.dir === 'low' ? -z : Math.abs(z);
        concern = clamp01((zz - 1) / 2);
        const diff = v - usual;
        if (Math.abs(diff) < floor * 0.5) compare = 'about your usual';
        else if (Math.abs(usual) >= floor * 2 && !['away', 'express', 'droop', 'furrow', 'lip'].includes(k)) {
          const rel = Math.round(100 * diff / Math.abs(usual));
          compare = `${rel > 0 ? '+' : ''}${rel}% vs your usual`;
        } else {   // small or percentage-like values: show the actual difference, not a misleading percentage
          const unit = ['away', 'express', 'droop', 'furrow', 'lip'].includes(k) ? ' points' : k === 'posture' || k === 'changes' ? '' : ' ' + D.unit;
          const amt = k === 'posture' ? Math.abs(diff).toFixed(2) : Math.abs(diff) >= 10 ? Math.round(Math.abs(diff)) : Math.abs(diff).toFixed(1);
          compare = `${amt}${unit} ${diff > 0 ? 'above' : 'below'} your usual`;
        }
      } else if (D.ref) {
        const [lo, hi] = D.ref;
        if (k === 'blink') concern = clamp01((v - 26) / 16);
        else if (k === 'away') concern = clamp01((v - 15) / 35);
        else if (k === 'motion') concern = Math.max(0.7 * clamp01((1.5 - v) / 1.5), clamp01((v - 10) / 10));
        else if (k === 'express') concern = clamp01((35 - v) / 35);
        else if (k === 'touch') concern = clamp01((v - 1) / 4);
        else if (k === 'delay') concern = clamp01((v - 3) / 5);
        else if (k === 'droop') concern = clamp01((v - 15) / 30);
        else if (k === 'furrow' || k === 'lip') concern = clamp01((v - 20) / 40);
        else if (k === 'rate') concern = Math.max(clamp01((3.5 - v) / 1.5), 0.6 * clamp01((v - 6.5) / 1.5));
        else if (k === 'pauses') concern = clamp01((v - 10) / 15);
        else if (k === 'fillers') concern = clamp01((v - 3) / 6);
        else if (k === 'shaky') concern = clamp01((v - 0.45) / 0.4);
        else if (k === 'changes') concern = clamp01((v - 2) / 4);
        else if (k === 'hr') concern = clamp01((v - 100) / 30);
        compare = `typical ${lo}–${hi}${D.unit === '%' ? '%' : ' ' + D.unit}`;
      } else compare = `learning your usual (${prev.length}/${MIN_BASELINE})`;
      if (D.w === 0) concern = null;   // shown for information only
      const status = D.w === 0 ? 'info' : concern == null ? 'learning' : concern < 0.34 ? 'typical' : concern < 0.67 ? 'watch' : 'notable';
      result[k] = { value: v, concern, status, compare, usual };
      if (concern != null) { wsum += D.w; csum += D.w * concern; }
    }
    const scored = Object.values(result).filter(r => r.concern != null).length;
    const index = scored >= 3 && secs >= 45 ? Math.round(100 * csum / wsum) : null;
    if (index == null) notes.push(secs < 45 ? 'Tracked for less than 45 seconds, so no behaviour index was calculated.' : 'Too few markers could be measured for an index.');
    const quality = fps >= 6 && secs >= 90 ? 'good' : secs >= 45 ? 'limited' : 'poor';
    return { ok: true, index, markers: result, raw: m, secs: Math.round(secs), fps: Math.round(fps * 10) / 10, quality, personal, baselineN: prev.length, notes,
      hrQuality: extra.hr ? extra.hr.quality : null, rrQuality: extra.rr ? extra.rr.quality : null };
  }

  // Compact form saved with the assessment (kept small for sync)
  function compact(s) {
    if (!s || !s.ok) return null;
    const r = (x, d = 1) => x == null ? null : Math.round(x * 10 ** d) / 10 ** d;
    return { i: s.index, s: s.secs, f: s.fps, q: s.quality, p: s.personal ? 1 : 0, n: s.baselineN, hq: s.hrQuality || undefined,
      m: Object.fromEntries(Object.entries(s.raw).map(([k, v]) => [k, r(v, k === 'posture' ? 3 : k === 'shaky' ? 2 : 1)])),
      st: Object.fromEntries(Object.entries(s.markers).map(([k, v]) => [k, v.status[0]])) };
  }

  /* ---------------- browser runtime ---------------- */
  const isBrowser = typeof window !== 'undefined';
  const S = { running: false, frames: [], delays: [], qShown: {}, currentQ: 0, onset: {}, loud: 0, noise: -55, detectMs: [], status: 'idle', video: null, timer: null, n: 0,
    roi: null, roiT: 0, rgb: [], sampler: null, canvas: null, speakingUntil: 0 };
  // Heart-rate sampling: once per camera frame, stamped with the frame's capture time (requestVideoFrameCallback),
  // so no frame is sampled twice or skipped and timing jitter doesn't blur the pulse. A timer takes over only if the
  // browser stops delivering frame callbacks (older browsers, or the preview scrolled out of view).
  function startSampler() {
    clearInterval(S.sampler); S.lastVfc = 0;
    const v = S.video;
    if (v && typeof v.requestVideoFrameCallback === 'function') {
      const step = (now, meta) => {
        if (!S.running || S.video !== v) return;
        S.lastVfc = Date.now();
        const cap = meta && meta.captureTime > 0 ? meta.captureTime : meta && meta.expectedDisplayTime > 0 ? meta.expectedDisplayTime : now;
        sampleSkin(Date.now() - Math.max(0, performance.now() - cap));
        S.vfc = v.requestVideoFrameCallback(step);
      };
      S.vfc = v.requestVideoFrameCallback(step);
    }
    // fallback at the old 30 samples/s whenever frame callbacks have stalled for 120 ms
    S.sampler = setInterval(() => { if (Date.now() - S.lastVfc > 120) sampleSkin(); }, 33);
  }
  function stopSampler() {
    clearInterval(S.sampler); S.sampler = null;
    try { if (S.vfc != null && S.video && S.video.cancelVideoFrameCallback) S.video.cancelVideoFrameCallback(S.vfc); } catch (e) { }
    S.vfc = null;
  }
  function sampleSkin(t) {
    const v = S.video;
    if (!S.running || !S.roi || Date.now() - S.roiT > 600 || !v || !v.videoWidth || (root.document && document.hidden)) return;
    t = t || Date.now();
    try {
      if (!S.canvas) { S.canvas = document.createElement('canvas'); S.canvas.width = 16; S.canvas.height = 16; S.ctx = S.canvas.getContext('2d', { willReadFrequently: true }); }
      let R = 0, G = 0, B = 0, W = 0;
      for (const [x, y, w, h, wt] of S.roi) {
        if (!(w > 3 && h > 3) || x < 0 || y < 0 || x + w > v.videoWidth || y + h > v.videoHeight) continue;
        S.ctx.drawImage(v, x, y, w, h, 0, 0, 16, 16);
        const d = S.ctx.getImageData(0, 0, 16, 16).data;
        let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4; R += wt * r / n; G += wt * g / n; B += wt * b / n; W += wt;
      }
      if (W && (!S.rgb.length || t > S.rgb[S.rgb.length - 1][0])) { S.rgb.push([t, R / W, G / W, B / W]); if (S.rgb.length > 60000) S.rgb.splice(0, 10000); }
    } catch (e) { /* cross-origin or decode issues: skip */ }
  }

  function setStatus(s, text) { S.status = s; if (isBrowser && root.document) { const el = document.getElementById('behaviourModelStatus'); if (el && text) el.textContent = text; } }

  // The models run in js/vision-engine.js (normally on a background thread, see js/vision.js); frames arrive via addFrame().
  function start(video) {
    stop();
    Object.assign(S, { running: true, frames: [], delays: [], qShown: {}, onset: {}, loud: 0, noise: -55, detectMs: [], video, n: 0, roi: null, rgb: [] });
    setStatus('loading', 'Loading…');
    questionShown(S.currentQ);
    startSampler();   // one skin-colour sample per camera frame for heart rate
    return true;
  }
  // what the person was doing when a frame was captured (the result arrives a moment later)
  function capture() { return { q: S.currentQ, sp: Date.now() < S.speakingUntil }; }
  function wantsFrames() { return S.running; }
  function addFrame(f, tag, ms) {
    if (!S.running) return;
    if (S.status !== 'tracking') setStatus('tracking', 'Tracking (on device)');
    S.n++;
    f.q = tag ? tag.q : S.currentQ; f.sp = tag ? tag.sp : Date.now() < S.speakingUntil;
    if (f.roi) { S.roi = f.roi; S.roiT = Date.now(); delete f.roi; }
    S.frames.push(f);
    if (S.frames.length > 20000) S.frames.splice(0, 5000);
    if (ms != null && S.n > 3) { S.detectMs.push(ms); if (S.detectMs.length > 20) S.detectMs.shift(); }
    if (S.detectMs.length >= 8 && median(S.detectMs) > SLOW_STOP_MS) {
      S.running = false; stopSampler(); setStatus('slow', 'Paused: this device is too slow');
    }
  }
  function unavailable() { S.running = false; stopSampler(); setStatus('unavailable', 'Unavailable on this device'); }
  function stop() { S.running = false; clearTimeout(S.timer); S.timer = null; stopSampler(); }

  // Answer delay hooks
  function questionShown(q) {
    S.currentQ = q;
    if (S.qShown[q] == null) { S.qShown[q] = Date.now(); S.loud = 0; }
  }
  function audioLevel(db) {
    if (!S.running && S.status !== 'tracking') return;
    const q = S.currentQ;
    if (db < S.noise + 6) S.noise = S.noise * 0.98 + db * 0.02;   // slowly learn the room's noise floor
    const speaking = db > Math.max(-45, S.noise + 14);
    S.loud = speaking ? S.loud + 1 : 0;
    if (speaking) S.speakingUntil = Date.now() + 400;
    if (S.loud >= 8 && S.qShown[q] != null && S.onset[q] == null) {   // ~130 ms of speech at 60 fps
      S.onset[q] = Date.now();
      S.delays.push({ q, s: (S.onset[q] - S.qShown[q]) / 1000 - 0.13 });
    }
  }
  function finish(smileFrac, history, extra) {
    stop();
    if (S.status === 'unavailable' || S.status === 'idle') return null;
    extra = Object.assign({}, extra, { hr: pulse(S.rgb), rr: breathing(S.frames.filter(f => f.shY != null).map(f => [f.t, f.shY])) });
    const s = summarise(S.frames, S.delays, smileFrac, history, extra);
    s.device = S.status;
    S.frames = []; S.rgb = []; // drop raw signals straight away
    return s;
  }

  // test hook: lets the browser test drive the skin-colour sampler with a known video, without the landmark models
  function _testSampler(video, roi, ms, legacy) { Object.assign(S, { video, roi, roiT: Date.now(), rgb: [], running: true }); const keep = setInterval(() => { S.roiT = Date.now(); }, 200);
    if (legacy) { clearInterval(S.sampler); S.sampler = setInterval(sampleSkin, 33); } else startSampler();
    return new Promise(res => setTimeout(() => { clearInterval(keep); stop(); res({ n: S.rgb.length, hr: pulse(S.rgb) }); }, ms)); }
  const api = { _testSampler, start, stop, addFrame, capture, wantsFrames, unavailable, finish, questionShown, audioLevel, summarise, compact, frameFeatures, pulse, breathing, MARKERS, GROUPS, MIN_BASELINE, get status() { return S.status; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AMSABehaviour = api;
})(typeof window !== 'undefined' ? window : globalThis);

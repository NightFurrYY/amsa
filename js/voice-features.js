/*
 * AMSA voice features — shared by the browser app and the Node training script,
 * so a trained model always sees exactly the features it was trained on.
 *
 * Pipeline: mono PCM -> resample to 16 kHz -> 512-sample frames (32 ms, hop 256)
 *   -> Meyda MFCC(13), RMS, spectral centroid, spectral flatness, ZCR
 *   -> autocorrelation pitch (70–400 Hz) on voiced frames
 *   -> summary vectors + human-readable prosody markers.
 * vector  (35 numbers, v1): MFCC means/SDs, energy, brightness, flatness, ZCR, pitch level/variability, voicing, pauses
 * vector2 (89 numbers, v2): v1 + MFCC dynamics (delta SDs), 24 Bark-band loudness levels, spectral shape (roll-off,
 *   spread, slope, crest, variability), pitch range/slope/movement, loudness range/movement/shimmer, speaking rate and
 *   voicing rhythm. A model declares which one it was trained on by its input size.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(globalThis.Meyda || require('meyda'));
  else root.AMSAVoice = factory(root.Meyda);
})(typeof self !== 'undefined' ? self : this, function (Meyda) {
  'use strict';
  const SR = 16000, N = 512, HOP = 256, N_MFCC = 13;

  // Resample to 16 kHz. Browsers record at 44.1/48 kHz, so sound above 8 kHz (hiss, "s" sounds) must be removed
  // first or it folds back into the speech band and distorts the spectral features (the training clips are 16 kHz
  // recordings that never contain it). A 64-tap windowed-sinc low-pass at 7.2 kHz is applied only at the positions
  // needed for the output samples, so it stays cheap.
  function resample(data, from) {
    if (from === SR) return Float32Array.from(data);
    const ratio = from / SR, len = Math.floor(data.length / ratio), out = new Float32Array(len);
    if (ratio < 1) {   // upsampling: plain linear interpolation
      for (let i = 0; i < len; i++) { const x = i * ratio, i0 = Math.floor(x), f = x - i0; out[i] = (data[i0] || 0) * (1 - f) + (data[i0 + 1] || 0) * f; }
      return out;
    }
    const taps = 64, half = taps / 2, fc = 0.45 * SR / from, h = new Float32Array(taps);
    let sum = 0;
    for (let k = 0; k < taps; k++) {
      const n = k - (taps - 1) / 2, w = 0.42 - 0.5 * Math.cos(2 * Math.PI * k / (taps - 1)) + 0.08 * Math.cos(4 * Math.PI * k / (taps - 1));
      h[k] = (n === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * n) / (Math.PI * n)) * w; sum += h[k];
    }
    for (let k = 0; k < taps; k++) h[k] /= sum;
    const N = data.length, at = j => { let v = 0; const s0 = j - half + 1; for (let k = 0; k < taps; k++) { const t = s0 + k; if (t >= 0 && t < N) v += data[t] * h[k]; } return v; };
    for (let i = 0; i < len; i++) {
      const x = i * ratio, i0 = Math.floor(x), f = x - i0;
      out[i] = f < 1e-6 ? at(i0) : at(i0) * (1 - f) + at(i0 + 1) * f;
    }
    return out;
  }

  // Autocorrelation pitch estimate, returns Hz or 0 if unvoiced
  function pitchOf(frame) {
    const minLag = Math.floor(SR / 400), maxLag = Math.floor(SR / 70);
    let energy = 0;
    for (let i = 0; i < frame.length; i++) energy += frame[i] * frame[i];
    if (energy < 1e-4) return 0;
    let best = 0, bestLag = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let s = 0;
      for (let i = 0; i < frame.length - lag; i++) s += frame[i] * frame[i + lag];
      if (s > best) { best = s; bestLag = lag; }
    }
    return best / energy > 0.45 && bestLag ? SR / bestLag : 0;
  }

  const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
  const std = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };

  function extract(samples, sampleRate) {
    const x = resample(samples, sampleRate);
    // peak-normalise so microphone gain matters less
    let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    if (peak > 0) for (let i = 0; i < x.length; i++) x[i] /= peak;

    Meyda.bufferSize = N; Meyda.sampleRate = SR; Meyda.numberOfMFCCCoefficients = N_MFCC;
    Meyda.windowingFunction = 'hanning';
    const frames = [];
    for (let s = 0; s + N <= x.length; s += HOP) {
      const fr = x.slice(s, s + N);
      const f = Meyda.extract(['mfcc', 'rms', 'spectralCentroid', 'spectralFlatness', 'zcr', 'loudness', 'spectralRolloff', 'spectralSpread', 'spectralSlope', 'spectralCrest'], fr);
      if (!f || !f.mfcc || f.mfcc.some(v => !isFinite(v))) continue;
      f.t = s / SR;
      f.pitch = pitchOf(fr);
      frames.push(f);
    }
    if (frames.length < 10) return null;

    const rms = frames.map(f => f.rms);
    const sorted = [...rms].sort((a, b) => a - b);
    const noise = sorted[Math.floor(sorted.length * 0.1)] || 0;
    const loud = sorted[Math.floor(sorted.length * 0.9)] || 0;
    const thr = noise + (loud - noise) * 0.2;
    const speech = frames.filter(f => f.rms > thr);
    const voiced = speech.filter(f => f.pitch > 0);
    const use = speech.length >= 10 ? speech : frames;

    const mfccMean = [], mfccStd = [];
    for (let k = 0; k < N_MFCC; k++) {
      const col = use.map(f => f.mfcc[k]);
      mfccMean.push(mean(col)); mfccStd.push(std(col));
    }
    const semis = voiced.map(f => 12 * Math.log2(f.pitch / 100));
    const durationSec = x.length / SR;
    const pauseRatio = 1 - speech.length / frames.length;
    const rmsDb = 20 * Math.log10(mean(use.map(f => f.rms)) + 1e-9);

    const markers = {
      durationSec,
      speechSec: speech.length * HOP / SR,
      pauseRatio,
      voicedRatio: speech.length ? voiced.length / speech.length : 0,
      pitchHz: voiced.length ? mean(voiced.map(f => f.pitch)) : 0,
      pitchVarSemitones: std(semis),
      energyDb: rmsDb,
      energyVar: std(use.map(f => f.rms)) / (mean(use.map(f => f.rms)) + 1e-9),
      brightness: mean(use.map(f => f.spectralCentroid)) * SR / N, // Hz
      flatness: mean(use.map(f => f.spectralFlatness)),
      zcr: mean(use.map(f => f.zcr)) / N
    };
    Object.assign(markers, fluency(frames, thr));
    const vector = [
      ...mfccMean, ...mfccStd,
      markers.energyDb, markers.energyVar, markers.brightness / 1000, markers.flatness, markers.zcr,
      semis.length ? mean(semis) : 0, markers.pitchVarSemitones, markers.voicedRatio, markers.pauseRatio
    ];
    return { vector, vector2: vector.concat(extraFeatures(frames, use, voiced, markers)), markers, frames: frames.length };
  }

  // The 54 extra numbers of vector2 (see header). Every value is finite: missing pitch etc. gives 0.
  function extraFeatures(frames, use, voiced, markers) {
    const fin = v => (isFinite(v) ? v : 0);
    const pctl = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.round(p * (s.length - 1)))]; };
    const idx = new Map(frames.map((f, i) => [f, i]));
    // MFCC dynamics: SD of the centred first difference, on speech frames that have neighbours
    const dStd = [];
    for (let k = 0; k < N_MFCC; k++) {
      const d = [];
      for (const f of use) { const i = idx.get(f); if (i > 0 && i < frames.length - 1) d.push((frames[i + 1].mfcc[k] - frames[i - 1].mfcc[k]) / 2); }
      dStd.push(std(d));
    }
    // perceptual spectral envelope: mean log specific loudness in 24 Bark bands
    const bark = [];
    for (let b = 0; b < 24; b++) bark.push(mean(use.map(f => Math.log10((f.loudness && f.loudness.specific ? f.loudness.specific[b] : 0) + 1e-4))));
    const spec = [
      mean(use.map(f => f.spectralRolloff)) / 1000, std(use.map(f => f.spectralRolloff)) / 1000, mean(use.map(f => f.spectralSpread)),
      mean(use.map(f => f.spectralSlope)) * 1e4, mean(use.map(f => f.spectralCrest)), std(use.map(f => f.spectralCentroid)) * SR / N / 1000, std(use.map(f => f.spectralFlatness))
    ];
    // pitch: range, slope over time (semitones/s), frame-to-frame movement
    const st = voiced.map(f => 12 * Math.log2(f.pitch / 100)), tt = voiced.map(f => f.t);
    let slope = 0;
    if (st.length > 4) { const mt = mean(tt), ms = mean(st); let num = 0, den = 0; for (let i = 0; i < st.length; i++) { num += (tt[i] - mt) * (st[i] - ms); den += (tt[i] - mt) ** 2; } slope = den > 0 ? num / den : 0; }
    const mv = []; for (let i = 1; i < frames.length; i++) { const a = frames[i - 1].pitch, b = frames[i].pitch; if (a > 0 && b > 0) { const d = Math.abs(12 * Math.log2(b / a)); if (d < 6) mv.push(d); } }
    const pitch = [pctl(st, 0.9) - pctl(st, 0.1), Math.max(-20, Math.min(20, slope)), mean(mv)];
    // loudness: range, movement, shimmer-like second difference on voiced frames
    const db = use.map(f => 20 * Math.log10(f.rms + 1e-9)), all = frames.map(f => 20 * Math.log10(f.rms + 1e-9));
    const ddb = []; for (let i = 1; i < all.length; i++) ddb.push(Math.abs(all[i] - all[i - 1]));
    const sh = []; for (let i = 1; i < frames.length - 1; i++) if (frames[i - 1].pitch > 0 && frames[i].pitch > 0 && frames[i + 1].pitch > 0) sh.push(Math.abs(all[i - 1] - 2 * all[i] + all[i + 1]));
    sh.sort((x, y) => x - y);
    const loud = [pctl(db, 0.9) - pctl(db, 0.1), mean(ddb), sh.length ? sh[sh.length >> 1] : 0];
    // rhythm: speaking rate, articulation rate, voice steadiness, mean voiced-run length (s)
    const runs = []; let r = 0; for (const f of frames) { if (f.pitch > 0) r++; else if (r) { runs.push(r); r = 0; } } if (r) runs.push(r);
    const rhythm = [markers.speechRate || 0, markers.articulationRate || 0, markers.pitchInstability || 0, runs.length ? mean(runs) * HOP / SR : 0];
    return [...dStd, ...bark, ...spec, ...pitch, ...loud, ...rhythm].map(fin);
  }

  /* Speech fluency markers (not part of the model vector, so the trained voice model is unaffected).
   * - syllable nuclei: peaks in the smoothed loudness envelope on voiced frames, at least 2 dB above the dips on both
   *   sides and 100 ms apart (after de Jong & Wempe, 2009) -> articulation rate (syllables per second of speaking)
   * - long pauses: silences over 0.6 s between the first and last speech
   * - hesitation sounds: steady voiced stretches of 0.25-1.5 s with flat pitch and little spectral change ("umm", "uhh")
   * - pitch instability: median absolute second difference of pitch within voiced runs (semitones), a jitter-like
   *   measure of voice shakiness that ignores normal rising and falling intonation */
  function fluency(frames, thr) {
    const dt = HOP / SR, n = frames.length;
    const db = frames.map(f => 20 * Math.log10(f.rms + 1e-9));
    const sm = db.map((v, i) => (db[Math.max(0, i - 1)] + v + db[Math.min(n - 1, i + 1)]) / 3);
    const isSp = frames.map(f => f.rms > thr);
    const first = isSp.indexOf(true), last = isSp.lastIndexOf(true);
    if (first < 0 || last - first < 10) return { syllables: 0, articulationRate: 0, speechRate: 0, longPausesPerMin: 0, fillersPerMin: 0, pitchInstability: 0 };
    // syllable nuclei
    const peaks = [];
    for (let i = first + 1; i < last; i++) {
      if (!isSp[i] || !(frames[i].pitch > 0) || sm[i] < sm[i - 1] || sm[i] < sm[i + 1]) continue;
      let l = i, r = i, minL = sm[i], minR = sm[i];
      while (l > first && i - l < 20) { l--; minL = Math.min(minL, sm[l]); if (sm[l] > sm[i]) break; }
      while (r < last && r - i < 20) { r++; minR = Math.min(minR, sm[r]); if (sm[r] > sm[i]) break; }
      if (sm[i] - minL < 2 || sm[i] - minR < 2) continue;
      if (peaks.length && (i - peaks[peaks.length - 1]) * dt < 0.1) { if (sm[i] > sm[peaks[peaks.length - 1]]) peaks[peaks.length - 1] = i; continue; }
      peaks.push(i);
    }
    const speakSec = isSp.filter(Boolean).length * dt, spanSec = (last - first + 1) * dt;
    // long pauses
    let pauses = 0, run = 0;
    for (let i = first; i <= last; i++) { if (!isSp[i]) run++; else { if (run * dt >= 0.6) pauses++; run = 0; } }
    // hesitation sounds (filled pauses)
    let fillers = 0, i = first;
    while (i <= last) {
      if (!(isSp[i] && frames[i].pitch > 0)) { i++; continue; }
      let j = i; while (j <= last && isSp[j] && frames[j].pitch > 0) j++;
      const len = (j - i) * dt;
      if (len >= 0.25 && len <= 1.5) {
        const seg = frames.slice(i, j), st = seg.map(f => 12 * Math.log2(f.pitch / 100));
        const flux = mean([1, 2, 3].map(k => std(seg.map(f => f.mfcc[k]))));
        const sylInside = peaks.filter(p => p >= i && p < j).length;
        if (std(st) < 0.8 && flux < 9 && sylInside <= 1) fillers++;
      }
      i = j;
    }
    // pitch instability within voiced runs
    const d2 = [];
    for (let k = 1; k < n - 1; k++) {
      const a = frames[k - 1].pitch, b = frames[k].pitch, c = frames[k + 1].pitch;
      if (a > 0 && b > 0 && c > 0) {
        const sa = 12 * Math.log2(a / 100), sb = 12 * Math.log2(b / 100), sc = 12 * Math.log2(c / 100);
        const v = Math.abs(sa - 2 * sb + sc); if (v < 6) d2.push(v);   // ignore octave jumps from pitch-tracking errors
      }
    }
    d2.sort((x, y) => x - y);
    return {
      syllables: peaks.length,
      articulationRate: speakSec > 0.5 ? peaks.length / speakSec : 0,
      speechRate: spanSec > 0.5 ? peaks.length / spanSec : 0,
      longPausesPerMin: pauses / (spanSec / 60),
      fillersPerMin: fillers / (spanSec / 60),
      pitchInstability: d2.length > 10 ? d2[d2.length >> 1] : 0
    };
  }

  // MLP forward pass for a model exported by training/train-voice-model.mjs. A model may be one network ("layers")
  // or an ensemble ("members": several networks whose probabilities are averaged). The input is whichever feature
  // vector the model was trained on (35 = v1, 89 = v2); pass the whole result of extract() or a plain vector.
  function vectorFor(model, feats) {
    if (Array.isArray(feats)) return feats;
    const n = model.scaler.mean.length;
    return n === FEATURE_COUNT2 ? feats.vector2 : feats.vector;
  }
  // float16 weights (base64) are decoded once into a flat Float32Array [in × out]
  function half(h) { const e = (h >> 10) & 31, f = h & 1023, s = h & 32768 ? -1 : 1; return e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15); }
  function weights(L) {
    if (L._W) return L._W;
    const [nin, nout] = L.shape, bin = typeof atob === 'function' ? atob(L.w16) : Buffer.from(L.w16, 'base64').toString('binary');
    const W = new Float32Array(nin * nout);
    for (let i = 0; i < W.length; i++) W[i] = half(bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8));
    Object.defineProperty(L, '_W', { value: W, enumerable: false });
    return W;
  }
  function forward(layers, h) {
    layers.forEach((L, li) => {
      const out = L.b.slice();
      if (L.w16) { const W = weights(L), n = out.length; for (let i = 0; i < h.length; i++) { const hv = h[i]; if (hv === 0) continue; const r = i * n; for (let j = 0; j < n; j++) out[j] += hv * W[r + j]; } }
      else for (let j = 0; j < out.length; j++) for (let i = 0; i < h.length; i++) out[j] += h[i] * L.W[i][j];
      h = li < layers.length - 1 ? out.map(v => Math.max(0, v)) : out;
    });
    const m = Math.max(...h), e = h.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0);
    return e.map(v => v / s);
  }
  function predict(model, feats) {
    const x = vectorFor(model, feats);
    const h = x.map((v, i) => (v - model.scaler.mean[i]) / (model.scaler.std[i] || 1));
    const nets = model.members || [{ layers: model.layers }];
    const p = model.classes.map(() => 0);
    nets.forEach(n => forward(n.layers, h.slice()).forEach((v, i) => { p[i] += v / nets.length; }));
    const probs = {}; model.classes.forEach((c, i) => probs[c] = p[i]);
    return probs;
  }
  const FEATURE_COUNT = 2 * N_MFCC + 9, FEATURE_COUNT2 = FEATURE_COUNT + N_MFCC + 24 + 7 + 3 + 3 + 4;
  const supports = model => !!model && !!model.scaler && (model.layers || model.members) && [FEATURE_COUNT, FEATURE_COUNT2].includes(model.scaler.mean.length);

  return { extract, predict, supports, vectorFor, SR, FEATURE_COUNT, FEATURE_COUNT2 };
});

// Synthetic speech-like signals with known syllable rate and pauses, then real CREMA-D clips by emotion.
const V = require('../js/voice-features.js');
const fs = require('fs'), path = require('path');
const SR = 16000;
function synth({ rate = 4.5, secs = 6, pauses = [], f0 = 140, jitter = 0, filler = 0, seed = 1 }) {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const x = new Float32Array(secs * SR); let ph = 0, jv = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    if (pauses.some(([a, b]) => t >= a && t < b)) { x[i] = (r() - .5) * 0.002; continue; }
    const inFill = filler && pauses.length === 0 && false;
    const env = Math.sin(Math.PI * rate * t) ** 2;            // one loudness peak per syllable
    if (i % 400 === 0) jv = jitter * (r() - .5) * 2;
    const f = f0 * (1 + 0.08 * Math.sin(2 * Math.PI * 0.7 * t)) * (1 + jv);
    ph += 2 * Math.PI * f / SR;
    let v = 0; for (let h = 1; h <= 8; h++) v += Math.sin(h * ph) / h;
    x[i] = 0.3 * (0.08 + env) * v + (r() - .5) * 0.002;
  }
  return x;
}
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
let m = V.extract(synth({ rate: 4.5 }), SR).markers;
console.log('4.5/s:', m.articulationRate.toFixed(2), 'pauses', m.longPausesPerMin.toFixed(1), 'instab', m.pitchInstability.toFixed(3));
ok(Math.abs(m.speechRate - 4.5) < 0.6 && m.articulationRate >= m.speechRate, 'speech rate ~4.5 syllables/s (' + m.speechRate.toFixed(2) + ')');
let slow = V.extract(synth({ rate: 2.5 }), SR).markers; console.log('2.5/s:', slow.articulationRate.toFixed(2));
ok(Math.abs(slow.speechRate - 2.5) < 0.5, 'slow speech ~2.5 syllables/s (' + slow.speechRate.toFixed(2) + ')');
let p = V.extract(synth({ rate: 4.5, secs: 10, pauses: [[2, 3], [5, 6.2], [8, 8.8]] }), SR).markers;
console.log('pauses/min:', p.longPausesPerMin.toFixed(1));
ok(Math.abs(p.longPausesPerMin - 3 / (8.8 - 0) * 60 / (1)) < 25 && p.longPausesPerMin > 12, '3 long pauses detected');
let shaky = V.extract(synth({ rate: 4.5, jitter: 0.06 }), SR).markers;
console.log('instability steady', m.pitchInstability.toFixed(3), 'shaky', shaky.pitchInstability.toFixed(3));
ok(shaky.pitchInstability > m.pitchInstability * 1.5, 'shaky voice has higher pitch instability');
// Real speech: CREMA-D, compare emotions (sad speech is typically slower)
function readWav(f) { const b = fs.readFileSync(f); let o = 12; let fmt, data;
  while (o < b.length) { const id = b.toString('ascii', o, o + 4), sz = b.readUInt32LE(o + 4); if (id === 'fmt ') fmt = { ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) }; if (id === 'data') data = b.slice(o + 8, o + 8 + sz); o += 8 + sz + (sz % 2); }
  const n = data.length / 2 / fmt.ch, out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = data.readInt16LE(i * 2 * fmt.ch) / 32768; return { x: out, sr: fmt.sr }; }
const dir = require('path').join(__dirname, '../../data/cremad'), files = fs.readdirSync(dir);
const res = {};
for (const emo of ['NEU', 'SAD', 'ANG', 'HAP', 'FEA']) {
  const fl = files.filter(f => f.includes(`_${emo}_`)).slice(0, 150), rates = [], inst = [];
  for (const f of fl) { const w = readWav(path.join(dir, f)); const e = V.extract(w.x, w.sr); if (e && e.markers.articulationRate > 0) { rates.push(e.markers.articulationRate); inst.push(e.markers.pitchInstability); } }
  const med = a => a.sort((x, y) => x - y)[a.length >> 1];
  res[emo] = { rate: med(rates), inst: med(inst), n: rates.length };
}
console.log('CREMA-D medians:', JSON.stringify(res));
ok(res.SAD.rate < res.NEU.rate && res.SAD.rate < res.ANG.rate && res.SAD.rate < res.HAP.rate, 'sad speech is slower than neutral, angry and happy');
ok(res.NEU.rate > 2.5 && res.NEU.rate < 7, 'neutral speech rate is in a plausible range');

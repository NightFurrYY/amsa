// Browser recordings arrive at 48 kHz. With the anti-aliasing filter, features of a 48 kHz recording (speech plus
// microphone hiss above 8 kHz) should match the 16 kHz original much more closely than plain linear resampling.
globalThis.Meyda = require(process.env.NODE_PATH ? 'meyda' : '../training/node_modules/meyda');
const V = require('../js/voice-features.js'), fs = require('fs');
const dir = process.argv[2] || '/home/claude/data/cremad';
function wav(f) { const b = fs.readFileSync(f), n = (b.length - 44) >> 1, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(44 + 2 * i) / 32768; return x; }
function up3(x) {   // 16 kHz -> 48 kHz (band-limited interpolation) + hiss between 8 and 20 kHz, as a real mic adds
  const y = new Float32Array(x.length * 3); for (let i = 0; i < y.length; i++) { let v = 0; for (let k = -24; k <= 24; k++) { const t = i / 3 - k, j = Math.round(t); if (Math.abs(t - j) > 1e-9) continue; } y[i] = 0; }
  for (let i = 0; i < y.length; i++) { const t = i / 3; let v = 0; for (let j = Math.floor(t) - 16; j <= Math.floor(t) + 16; j++) { if (j < 0 || j >= x.length) continue; const d = t - j; v += x[j] * (d === 0 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d)) * (0.5 + 0.5 * Math.cos(Math.PI * d / 17)); } y[i] = v; }
  let seed = 5, prev = 0; for (let i = 0; i < y.length; i++) { seed = (seed * 16807) % 2147483647; const w = seed / 2147483647 - 0.5; const hp = w - prev; prev = w; y[i] += 0.02 * hp; }
  return y;
}
const files = fs.readdirSync(dir).filter(f => /\.wav$/.test(f)).filter((_, i) => i % 400 === 0).slice(0, 12);
const legacy = (data, from) => { const r = from / 16000, len = Math.floor(data.length / r), o = new Float32Array(len); for (let i = 0; i < len; i++) { const x = i * r, i0 = Math.floor(x), f = x - i0; o[i] = (data[i0] || 0) * (1 - f) + (data[i0 + 1] || 0) * f; } return o; };
let dNew = 0, dOld = 0, n = 0;
for (const f of files) {
  const x = wav(dir + '/' + f), ref = V.extract(x, 16000).vector2, y = up3(x);
  const a = V.extract(y, 48000).vector2, b = V.extract(legacy(y, 48000), 16000).vector2;
  const scale = ref.map(v => Math.abs(v) + 1e-3);
  dNew += ref.reduce((s, v, i) => s + Math.abs(a[i] - v) / scale[i], 0) / ref.length; dOld += ref.reduce((s, v, i) => s + Math.abs(b[i] - v) / scale[i], 0) / ref.length; n++;
}
console.log(`feature mismatch vs the 16 kHz original (mean relative difference, ${n} clips): linear resampling ${(100 * dOld / n).toFixed(1)}%, with anti-aliasing ${(100 * dNew / n).toFixed(1)}%`);
process.exit(dNew < dOld ? 0 : 1);

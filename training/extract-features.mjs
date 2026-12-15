#!/usr/bin/env node
/*
 * Extract AMSA voice features (js/voice-features.js, the same code the browser runs) for every clip, twice:
 *   clean     the recording as it is
 *   augmented the same clip with room noise (white / pink / brown, 10-30 dB SNR) and a random microphone tone
 *             (gentle high- or low-pass), so the model also learns from imperfect home recordings.
 * Usage: node extract-features.mjs <wav-folder> <out.jsonl> [shard] [shards]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.Meyda = require('meyda');
const V = require('../js/voice-features.js');
const [, , dir, out, shard = '0', shards = '1'] = process.argv;

function readWav(file) {   // 16-bit PCM / float WAV -> mono Float32
  const b = fs.readFileSync(file);
  let off = 12, fmt = null;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4), size = b.readUInt32LE(off + 4), body = off + 8;
    if (id === 'fmt ') fmt = { format: b.readUInt16LE(body), ch: b.readUInt16LE(body + 2), sr: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) };
    if (id === 'data' && fmt) {
      const bps = fmt.bits / 8, n = Math.floor(Math.min(size, b.length - body) / (bps * fmt.ch)), x = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < fmt.ch; c++) { const p = body + (i * fmt.ch + c) * bps; s += fmt.format === 3 ? b.readFloatLE(p) : b.readInt16LE(p) / 32768; } x[i] = s / fmt.ch; }
      return { x, sr: fmt.sr };
    }
    off = body + size + (size % 2);
  }
  throw new Error('no data');
}
function augment(x, sr, seed) {
  let s = seed >>> 0; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const y = Float32Array.from(x);
  // microphone tone: one-pole low-pass (dull mic) or high-pass (thin mic), or none
  const kind = rnd();
  if (kind < 0.35) { const fc = 2500 + rnd() * 3500, a = Math.exp(-2 * Math.PI * fc / sr); let p = 0; for (let i = 0; i < y.length; i++) { p = (1 - a) * y[i] + a * p; y[i] = p; } }
  else if (kind < 0.7) { const fc = 120 + rnd() * 250, a = Math.exp(-2 * Math.PI * fc / sr); let px = 0, py = 0; for (let i = 0; i < y.length; i++) { const v = a * (py + y[i] - px); px = y[i]; py = v; y[i] = v; } }
  // noise at a random SNR measured against the speech power
  let pow = 0; for (const v of y) pow += v * v; pow /= y.length;
  const snr = 10 + rnd() * 20, target = pow / 10 ** (snr / 10), colour = rnd();
  const n = new Float32Array(y.length); let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < n.length; i++) {
    const w = gauss();
    if (colour < 0.33) n[i] = w;
    else if (colour < 0.66) { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; n[i] = b0 + b1 + b2 + w * 0.1848; }
    else { br = 0.98 * br + w * 0.2; n[i] = br; }
  }
  let np = 0; for (const v of n) np += v * v; np /= n.length;
  const g = Math.sqrt(target / (np || 1));
  for (let i = 0; i < y.length; i++) y[i] += g * n[i];
  return y;
}
const walk = d => fs.readdirSync(d).filter(f => /\.wav$/i.test(f)).sort();
const files = walk(dir), mine = files.filter((_, i) => i % +shards === +shard);
const CREMA = { ANG: 'angry', DIS: 'disgust', FEA: 'fearful', HAP: 'happy', NEU: 'neutral', SAD: 'sad' };
const fd = fs.openSync(out, 'w'); let done = 0;
for (const f of mine) {
  const m = f.match(/^(\d{4})_([A-Z]{3})_([A-Z]{3})_/); if (!m) continue;
  try {
    const { x, sr } = readWav(path.join(dir, f));
    const c = V.extract(x, sr), seed = [...f].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261);
    const a = V.extract(augment(x, sr, seed), sr);
    if (c && a) fs.writeSync(fd, JSON.stringify({ f, spk: m[1], sent: m[2], y: CREMA[m[3]], c: c.vector2.map(v => +v.toFixed(5)), a: a.vector2.map(v => +v.toFixed(5)) }) + '\n');
  } catch (e) { console.warn('skip', f, e.message); }
  if (++done % 500 === 0) console.log(`shard ${shard}: ${done}/${mine.length}`);
}
fs.closeSync(fd); console.log(`shard ${shard} done: ${done}`);

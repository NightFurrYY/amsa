#!/usr/bin/env node
/*
 * Train AMSA's MFCC voice-emotion model.
 *
 *   cd training && npm install && node train-voice-model.mjs /path/to/RAVDESS [../models/voice/voice-model.json]
 *
 * Input: a folder of .wav files (searched recursively). Labels come from
 *   - CREMA-D file names (1001_DFA_ANG_XX.wav), ODbL licence, commercial use allowed
 *   - RAVDESS file names (03-01-EE-...-AA.wav, EE = emotion code), CC BY-NC-SA, or
 *   - the parent folder name (e.g. data/sad/clip1.wav) for any other dataset.
 * Evaluation is speaker-independent: actors are split 70/15/15 into train/validation/test,
 * so the reported accuracy is on voices the model never heard.
 * Features: js/voice-features.js, the same code the browser runs, so there's no train/serve mismatch.
 * Model: MLP (35 -> 64 -> 32 -> classes), ReLU, softmax, Adam, L2, early stopping on a validation split.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.Meyda = require('meyda'); // resolved from training/node_modules
const AMSAVoice = require('../js/voice-features.js');

const RAVDESS = { '01': 'neutral', '02': 'calm', '03': 'happy', '04': 'sad', '05': 'angry', '06': 'fearful', '07': 'disgust', '08': 'surprised' };
const [, , dataDir, outPath = path.join(path.dirname(new URL(import.meta.url).pathname), '../models/voice/voice-model.json')] = process.argv;
if (!dataDir) { console.error('Usage: node train-voice-model.mjs <wav-folder> [output.json]'); process.exit(1); }

function readWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV');
  let off = 12, fmt = null;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4), size = b.readUInt32LE(off + 4), body = off + 8;
    if (id === 'fmt ') fmt = { format: b.readUInt16LE(body), ch: b.readUInt16LE(body + 2), sr: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) };
    if (id === 'data' && fmt) {
      const bps = fmt.bits / 8, n = Math.floor(Math.min(size, b.length - body) / (bps * fmt.ch)), out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let c = 0; c < fmt.ch; c++) {
          const p = body + (i * fmt.ch + c) * bps;
          s += fmt.format === 3 ? b.readFloatLE(p) : fmt.bits === 16 ? b.readInt16LE(p) / 32768 : fmt.bits === 24 ? b.readIntLE(p, 3) / 8388608 : fmt.bits === 32 ? b.readInt32LE(p) / 2147483648 : (b[p] - 128) / 128;
        }
        out[i] = s / fmt.ch;
      }
      return { samples: out, sr: fmt.sr };
    }
    off = body + size + (size % 2);
  }
  throw new Error('no data chunk');
}
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.wav$/i.test(e.name) ? [path.join(d, e.name)] : []);
const CREMA = { ANG: 'angry', DIS: 'disgust', FEA: 'fearful', HAP: 'happy', NEU: 'neutral', SAD: 'sad' };
function labelOf(f) {
  const b = path.basename(f);
  let m = b.match(/^\d{4}_[A-Z]{3}_([A-Z]{3})_/); if (m) return CREMA[m[1]];
  m = b.match(/^\d{2}-\d{2}-(\d{2})-/); if (m) return RAVDESS[m[1]];
  return path.basename(path.dirname(f)).toLowerCase();
}
function speakerOf(f) {
  const b = path.basename(f);
  let m = b.match(/^(\d{4})_/); if (m) return 'c' + m[1];
  m = b.match(/^\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-(\d{2})/); if (m) return 'r' + m[1];
  return null;
}

// ---------- feature extraction (cached) ----------
const files = walk(dataDir);
console.log(`Found ${files.length} wav files`);
const cachePath = path.join(path.resolve(dataDir), '.amsa-features.json');
const cache = fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {};
const X = [], Y = [], S = [], labels = [];
let fresh = 0;
files.forEach((f, i) => {
  const key = path.relative(dataDir, f);
  let vec = cache[key];
  if (vec === undefined) {
    try { const { samples, sr } = readWav(f); const feats = AMSAVoice.extract(samples, sr); vec = feats ? feats.vector : null; }
    catch (e) { console.warn('skip', f, e.message); vec = null; }
    cache[key] = vec; fresh++;
  }
  const lab = labelOf(f);
  if (vec && lab && vec.every(Number.isFinite)) { if (!labels.includes(lab)) labels.push(lab); X.push(vec); Y.push(lab); S.push(speakerOf(f) ?? 'f' + i); }
  if ((i + 1) % 500 === 0) console.log(`  features ${i + 1}/${files.length}`);
});
if (fresh) fs.writeFileSync(cachePath, JSON.stringify(cache));
labels.sort();
if (labels.length < 2) { console.error('Need at least 2 labels.'); process.exit(1); }
const yIdx = Y.map(l => labels.indexOf(l));
const D = X[0].length;

// ---------- standardise & split ----------
const mean = Array(D).fill(0), std = Array(D).fill(0);
X.forEach(x => x.forEach((v, j) => mean[j] += v / X.length));
X.forEach(x => x.forEach((v, j) => std[j] += (v - mean[j]) ** 2 / X.length));
for (let j = 0; j < D; j++) std[j] = Math.sqrt(std[j]) || 1;
const Xs = X.map(x => x.map((v, j) => (v - mean[j]) / std[j]));
let seed = 42; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const speakers = [...new Set(S)].sort().sort(() => rnd() - 0.5);
const nS = speakers.length, valSp = new Set(speakers.slice(0, Math.round(nS * 0.15))), testSp = new Set(speakers.slice(Math.round(nS * 0.15), Math.round(nS * 0.3)));
const all = [...Xs.keys()];
const val = all.filter(i => valSp.has(S[i])), test = all.filter(i => testSp.has(S[i])), tr = all.filter(i => !valSp.has(S[i]) && !testSp.has(S[i]));
console.log(`clips: train ${tr.length}, validation ${val.length}, test ${test.length} (speakers ${nS - valSp.size - testSp.size}/${valSp.size}/${testSp.size})`);
// ---------- MLP ----------
const HID = (process.env.HIDDEN || '96,48').split(',').map(Number);
const sizes = [D, ...HID, labels.length];
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
let layers = sizes.slice(1).map((n, l) => ({ W: [...Array(sizes[l])].map(() => [...Array(n)].map(() => gauss() * Math.sqrt(2 / sizes[l]))), b: Array(n).fill(0) }));
const adam = layers.map(L => ({ mW: L.W.map(r => r.map(() => 0)), vW: L.W.map(r => r.map(() => 0)), mb: L.b.map(() => 0), vb: L.b.map(() => 0) }));
function forward(x) {
  const acts = [x];
  layers.forEach((L, li) => {
    const h = acts[acts.length - 1], o = L.b.slice();
    for (let j = 0; j < o.length; j++) for (let i = 0; i < h.length; i++) o[j] += h[i] * L.W[i][j];
    acts.push(li < layers.length - 1 ? o.map(v => Math.max(0, v)) : o);
  });
  const z = acts[acts.length - 1], m = Math.max(...z), e = z.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0);
  return { acts, p: e.map(v => v / s) };
}
const acc = set => set.filter(i => { const p = forward(Xs[i]).p; return p.indexOf(Math.max(...p)) === yIdx[i]; }).length / set.length;
const LR = +(process.env.LR || 0.002), L2 = +(process.env.L2 || 1e-3), NOISE = +(process.env.NOISE || 0.5), B1 = 0.9, B2 = 0.999, EPOCHS = 200, BATCH = 64, PATIENCE = 20;
let best = { acc: -1, layers: null, epoch: 0 }, t = 0;
for (let ep = 1; ep <= EPOCHS; ep++) {
  tr.sort(() => rnd() - 0.5);
  for (let s = 0; s < tr.length; s += BATCH) {
    const batch = tr.slice(s, s + BATCH);
    const gW = layers.map(L => L.W.map(r => r.map(() => 0))), gb = layers.map(L => L.b.map(() => 0));
    for (const i of batch) {
      const { acts, p } = forward(NOISE ? Xs[i].map(v => v + NOISE * gauss()) : Xs[i]);
      let delta = p.map((v, k) => v - (k === yIdx[i] ? 1 : 0));
      for (let l = layers.length - 1; l >= 0; l--) {
        const h = acts[l];
        for (let a = 0; a < h.length; a++) for (let k = 0; k < delta.length; k++) gW[l][a][k] += h[a] * delta[k];
        delta.forEach((d, k) => gb[l][k] += d);
        if (l > 0) delta = h.map((hv, a) => hv > 0 ? delta.reduce((s2, d, k) => s2 + d * layers[l].W[a][k], 0) : 0);
      }
    }
    t++;
    layers.forEach((L, l) => {
      const A = adam[l], c1 = 1 - B1 ** t, c2 = 1 - B2 ** t;
      L.W.forEach((r, a) => r.forEach((w, k) => {
        const g = gW[l][a][k] / batch.length + L2 * w;
        A.mW[a][k] = B1 * A.mW[a][k] + (1 - B1) * g; A.vW[a][k] = B2 * A.vW[a][k] + (1 - B2) * g * g;
        r[k] -= LR * (A.mW[a][k] / c1) / (Math.sqrt(A.vW[a][k] / c2) + 1e-8);
      }));
      L.b.forEach((bv, k) => {
        const g = gb[l][k] / batch.length;
        A.mb[k] = B1 * A.mb[k] + (1 - B1) * g; A.vb[k] = B2 * A.vb[k] + (1 - B2) * g * g;
        L.b[k] -= LR * (A.mb[k] / c1) / (Math.sqrt(A.vb[k] / c2) + 1e-8);
      });
    });
  }
  const va = acc(val);
  if (va > best.acc) best = { acc: va, layers: JSON.parse(JSON.stringify(layers)), epoch: ep };
  if (ep % 10 === 0) console.log(`epoch ${ep}  train ${(acc(tr) * 100).toFixed(1)}%  val ${(va * 100).toFixed(1)}%`);
  if (ep - best.epoch > PATIENCE) { console.log(`early stop at epoch ${ep}`); break; }
}
layers = best.layers;
// ---------- held-out test report ----------
const conf = labels.map(() => labels.map(() => 0));
test.forEach(i => { const p = forward(Xs[i]).p; conf[yIdx[i]][p.indexOf(Math.max(...p))]++; });
const testAcc = test.length ? conf.reduce((s2, r, k) => s2 + r[k], 0) / test.length : 0;
console.log(`\nTEST accuracy (unseen speakers): ${(testAcc * 100).toFixed(1)}%   chance: ${(100 / labels.length).toFixed(1)}%`);
console.log('confusion (rows = true, cols = predicted):\n' + ''.padEnd(10) + labels.map(l => l.slice(0, 7).padStart(8)).join(''));
const NEG = new Set(['sad', 'fearful', 'angry', 'disgust']);
let bin = 0; conf.forEach((r, k) => r.forEach((v, j) => { if (NEG.has(labels[k]) === NEG.has(labels[j])) bin += v; }));
const binAcc = test.length ? bin / test.length : 0;
console.log(`TEST negative-vs-other accuracy (what AMSA uses): ${(binAcc * 100).toFixed(1)}%`);
conf.forEach((r, k) => console.log(labels[k].padEnd(10) + r.map(v => String(v).padStart(8)).join('') + `   recall ${(r[k] / (r.reduce((a, b) => a + b, 0) || 1) * 100).toFixed(0)}%`));
const round = v => Math.round(v * 1e5) / 1e5;
const model = {
  name: 'AMSA MFCC voice-emotion MLP', created: new Date().toISOString(), classes: labels,
  trainedOn: { files: X.length, speakers: nS, dataset: path.basename(path.resolve(dataDir)) }, valAccuracy: Math.round(best.acc * 1000) / 1000, testAccuracy: Math.round(testAcc * 1000) / 1000, testNegativeVsOtherAccuracy: Math.round(binAcc * 1000) / 1000, evaluation: 'speaker-independent held-out test set',
  scaler: { mean: mean.map(round), std: std.map(round) },
  layers: layers.map(L => ({ W: L.W.map(r => r.map(round)), b: L.b.map(round) }))
};
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(model));
console.log(`\nSaved ${outPath}\nclasses: ${labels.join(', ')}\nbest validation accuracy: ${(best.acc * 100).toFixed(1)}% (epoch ${best.epoch}), test accuracy: ${(testAcc * 100).toFixed(1)}%`);

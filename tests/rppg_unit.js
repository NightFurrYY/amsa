// Heart rate and breathing from synthetic camera signals, plus the new face/speech markers.
const B = require('../js/behaviour.js');
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }
// skin colour with a blood-volume pulse (stronger in green), sensor noise, slow lighting drift and small motion bumps
function skin({ bpm = 72, secs = 60, fps = 28, amp = 0.6, noise = 0.8, seed = 1, motion = 0, pulseOn = true, jitterMs = 8 }) {
  const r = rng(seed), out = []; let t = 0;
  while (t < secs * 1000) {
    const ph = 2 * Math.PI * bpm / 60 * t / 1000, p = pulseOn ? Math.sin(ph) + 0.35 * Math.sin(2 * ph + 1) : 0;
    const drift = 4 * Math.sin(2 * Math.PI * t / 1000 / 40), mv = motion * Math.sin(2 * Math.PI * t / 1000 * 0.3) * (r() < 0.02 ? 6 : 1);
    const L = 1 + drift / 120;   // lighting changes scale all three colours
    out.push([t, 170 * L + mv - 0.33 * amp * p + noise * gauss(r), 120 * L + mv - 0.77 * amp * p + noise * gauss(r), 100 * L + mv - 0.53 * amp * p + noise * gauss(r)]);
    t += 1000 / fps + (r() - 0.5) * 2 * jitterMs;
  }
  return out;
}
for (const bpm of [58, 72, 95, 118]) {
  const p = B.pulse(skin({ bpm, seed: bpm, secs: 120, amp: 0.8 }));
  ok(p.bpm != null && Math.abs(p.bpm - bpm) < 4 && p.quality !== 'low', `pulse ${bpm} bpm read as ${p.bpm && p.bpm.toFixed(1)} (${p.quality}, ${p.accepted}/${p.windows} windows)`);
}
const lowfps = B.pulse(skin({ bpm: 80, fps: 10, seed: 4 }));
ok(lowfps.quality === 'low' || Math.abs(lowfps.bpm - 80) < 5, `at 10 samples/s: either correct or marked unreliable (${lowfps.bpm && lowfps.bpm.toFixed(1)}, ${lowfps.quality})`);
const addDrift = B.pulse(skin({ bpm: 80, fps: 10, seed: 4 }).map(([t, r, g, b]) => [t, r + 4 * Math.sin(t / 6400), g + 4 * Math.sin(t / 6400), b + 4 * Math.sin(t / 6400)]));
ok(addDrift.quality === 'low' || Math.abs(addDrift.bpm - 80) < 5, `even with unrealistic additive drift, never confidently wrong (${addDrift.bpm && addDrift.bpm.toFixed(1)}, ${addDrift.quality})`);
const weak = B.pulse(skin({ bpm: 76, amp: 0.25, noise: 0.8, motion: 1.5, seed: 7 }));
console.log('weak+motion:', weak);
let falseReads = 0; for (let sd = 1; sd <= 40; sd++) if (B.pulse(skin({ pulseOn: false, seed: sd * 11, secs: 120 })).bpm != null) falseReads++;
ok(falseReads === 0, `no pulse present: 0 of 40 trials gave a reading (${falseReads})`);
const none = B.pulse(skin({ pulseOn: false, seed: 9 }));
ok(none.quality === 'low' && none.bpm == null, `no pulse present -> reported as unreliable (${none.quality}, ${none.accepted}/${none.windows})`);
const short = B.pulse(skin({ secs: 8 }));
ok(short.quality === 'none', 'under 12 s of face: no reading');
// breathing from shoulder height
const sh = []; { const r = rng(3); for (let t = 0; t < 120000; t += 330) sh.push([t, 1.4 + 0.004 * Math.sin(2 * Math.PI * 15 / 60 * t / 1000) + 0.001 * gauss(r)]); }
const br = B.breathing(sh); ok(br.rpm && Math.abs(br.rpm - 15) < 2, `breathing 15/min read as ${br.rpm && br.rpm.toFixed(1)} (${br.quality})`);
// summary uses the extras: heart rate scored, breathing informational, speech and answer-changes included
const frames = []; for (let i = 0; i < 1200; i++) frames.push({ t: i * 100, q: i / 120 | 0, face: true, ear: i % 40 < 2 ? 0.12 : (i % 300 < 90 ? 0.24 : 0.3), yaw: Math.sin(i / 9) * 4, pitch: Math.cos(i / 11) * 3, roll: 0, gx: 0, gy: 0, brow: .3 + .03 * Math.sin(i / 8), mouthW: 1.4 + .05 * Math.sin(i / 13), furrow: i % 200 < 70 ? 0.7 : 0.85, lip: i % 100 < 10 ? 0.2 : 0.3, sp: i % 3 === 0, hand: false });
const s = B.summarise(frames, [{ s: 1.2 }, { s: 1.5 }, { s: 1.4 }], 0.1, [], { hr: { bpm: 118, quality: 'good', windows: 10 }, rr: { rpm: 16, quality: 'fair' }, speech: { rate: 2.6, pauses: 18, fillers: 5, shaky: 0.7 }, changes: 5 });
const st = Object.fromEntries(Object.entries(s.markers).map(([k, v]) => [k, v.status]));
console.log(JSON.stringify(st), 'index', s.index);
ok(['watch', 'notable'].includes(st.hr) && st.rr === 'info', 'high heart rate flagged; breathing shown for information only');
ok(['watch', 'notable'].includes(st.rate) && ['watch', 'notable'].includes(st.pauses) && st.changes !== 'typical' && st.shaky !== 'typical', 'slow speech, long pauses, shaky voice and many answer changes flagged');
ok(s.raw.droop > 20 && st.droop !== 'typical', 'eyelid droop measured (' + s.raw.droop.toFixed(0) + '%)');
ok(s.raw.furrow > 25 && s.raw.lip > 5, 'brow furrow (' + s.raw.furrow.toFixed(0) + '%) and lip pressing (' + s.raw.lip.toFixed(0) + '%) measured');
const lowHr = B.summarise(frames, [], 0.1, [], { hr: { bpm: 80, quality: 'low', windows: 10 } });
ok(lowHr.raw.hr == null && lowHr.notes.some(n => /Heart rate/.test(n)), 'unreliable heart rate is left out with a note');
ok(JSON.stringify(B.compact(s)).length < 700, 'compact record stays small (' + JSON.stringify(B.compact(s)).length + ')');
// regression: a still image with slowly wandering colour (random walk) must never produce a heart rate
let walkFalse = 0;
for (let sd = 1; sd <= 40; sd++) { const r = rng(sd * 7 + 1); let w = 0; const arr = []; for (let t = 0; t < 70000; t += 34) { w += gauss(r) * 0.05; arr.push([t, 160 + w + 0.3 * gauss(r), 110 + w * 0.9 + 0.3 * gauss(r), 95 + w * 0.8 + 0.3 * gauss(r)]); } if (B.pulse(arr).bpm != null) walkFalse++; }
ok(walkFalse === 0, `still face with wandering colour: 0 of 40 gave a heart rate (${walkFalse})`);

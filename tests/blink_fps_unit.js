// Does a higher camera-analysis rate catch more real blinks? Simulates eye-aspect-ratio series with realistic
// blinks (100-400 ms, ~15/min) and runs AMSA's blink counter at 10 and 15 analyses per second.
const B = require('../js/behaviour.js');
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
function session(fps, secs) {
  const blinks = []; let t = 1 + rnd() * 3;
  while (t < secs - 1) { const dur = Math.exp(Math.log(0.2) + 0.35 * gauss()); blinks.push([t, Math.min(0.45, Math.max(0.08, dur))]); t += 1.5 + rnd() * 5; }
  const frames = []; let ft = rnd() / fps;
  while (ft < secs) {
    let ear = 0.3 + 0.008 * gauss();
    for (const [b0, d] of blinks) { const x = (ft - b0) / d; if (x >= 0 && x <= 1) ear = Math.min(ear, 0.3 - 0.24 * (1 - Math.abs(2 * x - 1)) + 0.008 * gauss()); }
    frames.push({ t: ft * 1000, face: true, ear, yaw: gauss(), pitch: gauss(), roll: 0, gx: 0, gy: 0, brow: 0.3, mouthW: 0.8 });
    ft += (1 / fps) * (0.85 + 0.3 * rnd());   // real frame timing wobbles
  }
  const s = B.summarise(frames, [], null, [], {});
  return { truth: blinks.length / (secs / 60), est: s.raw.blink };
}
for (const fps of [10, 15]) {
  const rows = []; for (let i = 0; i < 60; i++) rows.push(session(fps, 120));
  const recall = rows.reduce((s, r) => s + r.est / r.truth, 0) / rows.length;
  const mae = rows.reduce((s, r) => s + Math.abs(r.est - r.truth), 0) / rows.length;
  console.log(`${fps} fps: blinks counted / true = ${(recall * 100).toFixed(1)}%   mean error ${mae.toFixed(2)} blinks/min`);
}

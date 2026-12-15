const B = require('../js/behaviour.js');
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function session({ secs = 180, fps = 10, blinkPerMin = 15, awayFrac = 0.08, motion = 16, browAmp = 0.06, touchPerMin = 0.5, delay = 1.5, post = 1.1, seed = 1 }) {
  const r = rng(seed), frames = [], dtMs = 1000 / fps, n = secs * fps;
  const blinkEvery = 60000 / blinkPerMin, touchEvery = touchPerMin ? 60000 / touchPerMin : 1e12;
  let yaw = 0, pitch = 0;
  for (let i = 0; i < n; i++) {
    const t = 1e6 + i * dtMs;
    const inBlink = (t % blinkEvery) < 140;
    const away = r() < awayFrac;
    yaw += (r() - 0.5) * motion * 2 / fps; pitch += (r() - 0.5) * motion * 2 / fps; yaw *= 0.97; pitch *= 0.97;
    const inTouch = (t % touchEvery) < 2500;
    frames.push({ t, q: Math.floor(i / (n / 10)), face: true, ear: inBlink ? 0.12 : 0.3 + (r() - 0.5) * 0.02,
      yaw: yaw + (away ? 35 : 0), pitch, roll: 0, gx: 0.05, gy: 0.05, brow: 0.3 + browAmp * Math.sin(i / 15) + (r() - .5) * .005,
      mouthW: 1.4 + browAmp * 1.5 * Math.sin(i / 23), hand: i % 2 === 0 ? inTouch : undefined, post: i % 5 === 0 ? post : undefined });
  }
  const delays = Array.from({ length: 10 }, (_, q) => ({ q, s: delay + (r() - 0.5) * 0.4 }));
  return { frames, delays };
}
// 1. calm session, reference mode
let c = session({});
let s = B.summarise(c.frames, c.delays, 0.15, []);
console.log('calm', JSON.stringify(s.raw), 'index', s.index, s.quality);
assert(s.ok && Math.abs(s.raw.blink - 15) < 2.5, 'blink rate ~15/min detected');
assert(Math.abs(s.raw.away - 8) < 4, 'looking away ~8%');
assert(s.raw.touch > 0.2 && s.raw.touch < 1, 'touch episodes ~0.5/min');
assert(Math.abs(s.raw.delay - 1.5) < 0.3, 'answer delay ~1.5 s');
assert(s.index != null && s.index < 25, 'calm session has a low behaviour index');
assert(s.markers.posture.status === 'learning', 'posture waits for a personal baseline');

// 2. strained session, reference mode
let x = session({ blinkPerMin: 38, awayFrac: 0.4, motion: 0.3, browAmp: 0.005, touchPerMin: 4, delay: 6, seed: 3 });
let s2 = B.summarise(x.frames, x.delays, 0.0, []);
console.log('strained', JSON.stringify(s2.raw), 'index', s2.index);
assert(s2.index > 55, 'strained session scores clearly higher');
assert(['watch', 'notable'].includes(s2.markers.blink.status) && s2.markers.away.status === 'notable', 'blink and looking-away flagged');

// 3. personal baseline: three calm sessions, then the same person with a moderate change
const hist = [1, 2, 3].map(sd => { const x = session({ seed: sd + 10, blinkPerMin: 14 + sd }); return B.compact(B.summarise(x.frames, x.delays, 0.15, [])); });
assert(hist.every(h => h && h.m && h.m.blink), 'compact records keep marker values');
let p = session({ blinkPerMin: 26, awayFrac: 0.25, post: 0.8, seed: 9 });
let s3 = B.summarise(p.frames, p.delays, 0.15, hist);
console.log('personal', s3.personal, s3.baselineN, JSON.stringify(Object.fromEntries(Object.entries(s3.markers).map(([k, v]) => [k, v.status + ' ' + v.compare]))), 'index', s3.index);
assert(s3.personal && s3.baselineN === 3, 'switches to personal comparison after 3 sessions');
assert(s3.markers.posture.status !== 'learning' && s3.markers.posture.concern > 0.3, 'lower head position flagged against own usual');
assert(/vs your usual/.test(s3.markers.blink.compare), 'shows change versus usual');
let same = B.summarise(session({ seed: 12, blinkPerMin: 15 }).frames, session({ seed: 12 }).delays, 0.15, hist);
assert(same.index < 20, 'a session like the usual ones stays low in personal mode (' + same.index + ')');

// 4. low frame rate: blink skipped, still works otherwise
let slow = session({ fps: 2 });
let s4 = B.summarise(slow.frames, slow.delays, 0.1, []);
assert(s4.raw.blink == null && s4.notes.some(n => /Blink/.test(n)), 'blink skipped below 6 fps with a note');
// 5. too little data
let short = session({ secs: 30 });
let s5 = B.summarise(short.frames, short.delays, 0.1, []);
assert(s5.index == null, 'no index under 45 s of tracking');
const size = JSON.stringify(B.compact(s3)).length; assert(size < 400, 'compact record is small (' + size + ' chars)');

// 6. head movement in a sensible range, restlessness detected
assert(s.raw.motion > 1.5 && s.raw.motion < 10, 'calm head movement in typical range (' + s.raw.motion.toFixed(1) + ' deg/s)');
assert(s2.markers.motion.status !== 'typical', 'very still head flagged in strained session (' + s2.raw.motion.toFixed(2) + ')');
let rest = session({ motion: 90, seed: 5 }); let s6 = B.summarise(rest.frames, rest.delays, 0.15, []);
assert(s6.raw.motion > 10 && s6.markers.motion.status !== 'typical', 'restless head flagged (' + s6.raw.motion.toFixed(1) + ')');

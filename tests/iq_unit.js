// Reasoning test: every generated puzzle must have exactly one right answer, options must be distinct and balanced,
// and the adaptive scoring must recover a simulated person's true ability.
const Q = require('../js/iq.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const same = (a, b) => a.shape === b.shape && a.count === b.count && a.size === b.size && a.fill === b.fill;
let nM = 0, nS = 0, nR = 0;
for (let s = 1; s <= 600; s++) {
  const t = -2.5 + (s % 11) * 0.5;
  const m = Q.makeMatrix(t, s);
  ok(m.options.length === 8 && m.answer >= 0, 'matrix answer present ' + s);
  ok(m.options.filter((p, i) => m.options.findIndex(q => same(p, q)) === i).length === 8, 'matrix options distinct ' + s);
  for (const a of ['shape', 'count', 'size', 'fill']) { const cnt = {}; m.options.forEach(p => cnt[p[a]] = (cnt[p[a]] || 0) + 1); ok(Object.values(cnt).every(c => c === 4 || c === 8), `matrix ${a} balanced ${s} ${JSON.stringify(cnt)}`); }
  ok(m.options.every(p => p.count >= 1 && p.count <= 6), 'count in range'); nM++;
  const q = Q.makeSeries(t, s);
  ok(new Set(q.options).size === q.options.length && q.options.length >= 4 && q.answer >= 0, 'series options ' + s + ' ' + q.options);
  ok(q.terms.every(Number.isFinite), 'series finite'); nS++;
  const r = Q.makeRotation(t, s);
  const rotKeys = new Set(Q.rots(r.shape).map(Q.key));
  ok(r.options.filter(o => rotKeys.has(Q.key(o))).length === 1 && rotKeys.has(Q.key(r.options[r.answer])), 'rotation exactly one rotated match ' + s);
  ok(new Set(r.options.map(Q.key)).size === r.options.length && r.options.length === 4, 'rotation options distinct ' + s); nR++;
}
// adaptive scoring: simulate people answering according to the item model
let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = [];
for (const theta of [-2, -1, 0, 1, 2]) {
  const ests = [];
  for (let rep = 0; rep < 40; rep++) {
    const resp = [];
    for (let i = 0; i < Q.PLAN.length; i++) {
      const it = Q.nextItem(resp, i, rep * 1000 + i + Math.round(theta * 7) * 100000);
      const c = 1 / it.k, p = c + (1 - c) / (1 + Math.exp(-1.3 * (theta - it.b)));
      resp.push({ b: it.b, k: it.k, ok: rnd() < p });
    }
    ests.push(Q.estimate(resp, Q.FINAL_PRIOR));
  }
  const m = ests.reduce((s, e) => s + e.theta, 0) / ests.length, rmse = Math.sqrt(ests.reduce((s, e) => s + (e.theta - theta) ** 2, 0) / ests.length), se = ests.reduce((s, e) => s + e.se, 0) / ests.length;
  const cover = ests.filter(e => { const r = Q.iqFrom(e), t = 100 + 15 * theta; return t >= r.lo - 0.5 && t <= r.hi + 0.5; }).length / ests.length;
  out.push(`true IQ ${100 + 15 * theta}: mean estimate ${Math.round(100 + 15 * m)}, typical error ${Math.round(rmse * 15)} IQ points, range contains the true value ${Math.round(cover * 100)}% of the time`);
  ok(Math.abs(m - theta) < 0.35, 'recovers ability ' + theta); ok(cover >= 0.8, 'range coverage ' + theta);
}
console.log(out.join('\n'));
console.log(`${nM} matrices, ${nS} series, ${nR} rotation puzzles checked; ${fails ? fails + ' FAILURES' : 'all ok'}`);
process.exit(fails ? 1 : 0);

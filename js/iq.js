/* AMSA reasoning test with an IQ estimate
 * Three kinds of original puzzles, generated fresh each time (so they can't be memorised or looked up):
 *   M  pattern matrices (3×3 grid, find the missing panel; rules on shape, number, size and shading)
 *   S  number series (find the next number)
 *   R  mental rotation (which shape is the same one, only turned?)
 * The test is adaptive: each answer updates an ability estimate (3-parameter item response model, EAP with a normal
 * prior) and the next puzzle is generated at the difficulty that tells us most. 18 puzzles, about 12–15 minutes.
 *
 * Honest limits: difficulty levels come from the design of each puzzle (more rules = harder) and have not yet been
 * calibrated against a large representative sample, so the IQ number is an estimate with a range, for ages 16+.
 * Item-level answers are saved so the difficulty model can be calibrated with real data (research consent only).
 * Pure generators and scoring are exported for Node tests (tests/iq_unit.js).
 */
'use strict';
(function (root) {
  /* ---------------- seeded random ---------------- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const shuffle = (r, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const clampB = b => Math.max(-2.6, Math.min(2.8, b));

  /* ---------------- M: pattern matrices ---------------- */
  // panel = { shape 0-4, count 1-6, size 0-2, fill 0-2 }
  const ATTR = { shape: [0, 4], count: [1, 6], size: [0, 2], fill: [0, 2] };
  const RULE_W = { const: 0, prog: 0.7, dist3: 1.0, arith: 1.4 };
  function rowValues(r, attr, rule) {
    const [lo, hi] = ATTR[attr], rows = [];
    if (rule === 'const') { const vals = shuffle(r, range(lo, hi)).slice(0, 3); for (let i = 0; i < 3; i++) rows.push([vals[i], vals[i], vals[i]]); }
    else if (rule === 'prog') {
      const d = r() < 0.5 ? 1 : -1;
      for (let i = 0; i < 3; i++) { const starts = range(lo, hi).filter(s => s + 2 * d >= lo && s + 2 * d <= hi); const s = pick(r, starts); rows.push([s, s + d, s + 2 * d]); }
    } else if (rule === 'dist3') {
      const vals = shuffle(r, range(lo, hi)).slice(0, 3), shift = r() < 0.5 ? 1 : 2;
      for (let i = 0; i < 3; i++) rows.push([0, 1, 2].map(c => vals[(c + i * shift) % 3]));
    } else if (rule === 'arith') {   // count only: third = first + second, or first − second
      const plus = r() < 0.6;
      for (let i = 0; i < 3; i++) {
        if (plus) { const a = 1 + Math.floor(r() * 3), b = 1 + Math.floor(r() * Math.min(3, 6 - a)); rows.push([a, b, a + b]); }
        else { const a = 3 + Math.floor(r() * 4), b = 1 + Math.floor(r() * (a - 1)); rows.push([a, b, a - b]); }
      }
    }
    return rows;
  }
  function range(a, b) { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; }
  function matrixDifficulty(rules) {
    const active = Object.values(rules).filter(x => x !== 'const').length;
    return clampB(-2.2 + Object.values(rules).reduce((s, x) => s + RULE_W[x], 0) + (active >= 2 ? 0.3 : 0) + (active >= 3 ? 0.4 : 0));
  }
  function randomRules(r) {
    const rules = {};
    for (const a of ['shape', 'count', 'size', 'fill']) {
      const opts = a === 'shape' ? ['const', 'const', 'dist3'] : a === 'count' ? ['const', 'prog', 'dist3', 'arith'] : ['const', 'const', 'prog', 'dist3'];
      rules[a] = pick(r, opts);
    }
    if (Object.values(rules).every(x => x === 'const') && r() < 0.7) rules[pick(r, ['count', 'size', 'fill'])] = 'prog';
    return rules;
  }
  const same = (a, b) => a.shape === b.shape && a.count === b.count && a.size === b.size && a.fill === b.fill;
  function makeMatrix(target, seed) {
    const r = rng(seed); let best = null;
    for (let k = 0; k < 40; k++) { const rules = randomRules(r), b = matrixDifficulty(rules); if (!best || Math.abs(b - target) < Math.abs(best.b - target)) best = { rules, b }; }
    const vals = {}; for (const a of Object.keys(ATTR)) vals[a] = rowValues(r, a, best.rules[a]);
    const grid = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) grid.push({ shape: vals.shape[i][j], count: vals.count[i][j], size: vals.size[i][j], fill: vals.fill[i][j] });
    const answer = grid[8];
    // 8 options = every combination of the right value and one plausible wrong value for 3 attributes, so each value
    // appears in exactly half the options and the answer can't be spotted from the options alone.
    const order = Object.keys(ATTR).sort((a, b) => (best.rules[b] !== 'const') - (best.rules[a] !== 'const') || r() - 0.5);
    const attrs = order.slice(0, 3), alt = {};
    for (const a of attrs) {
      const [lo, hi] = ATTR[a], seen = [...new Set(grid.slice(0, 8).map(p => p[a]))].filter(v => v !== answer[a]);
      const near = [answer[a] - 1, answer[a] + 1].filter(v => v >= lo && v <= hi);
      const cands = seen.length ? seen : near.length ? near : range(lo, hi).filter(v => v !== answer[a]);
      alt[a] = pick(r, cands);
    }
    const opts = [];
    for (let m = 0; m < 8; m++) { const p = Object.assign({}, answer); attrs.forEach((a, i) => { if (m & (1 << i)) p[a] = alt[a]; }); opts.push(p); }
    const options = shuffle(r, opts);
    return { type: 'M', b: best.b, rules: best.rules, grid: grid.slice(0, 8), options, answer: options.findIndex(p => same(p, answer)), k: 8 };
  }

  /* ---------------- S: number series ---------------- */
  const SERIES = [
    { b: -2.1, f: r => { const a = 2 + Math.floor(r() * 9), d = 2 + Math.floor(r() * 7); return { seq: n => a + d * n, why: `add ${d} each time` }; } },
    { b: -1.6, f: r => { const a = 60 + Math.floor(r() * 40), d = 3 + Math.floor(r() * 7); return { seq: n => a - d * n, why: `subtract ${d} each time` }; } },
    { b: -1.1, f: r => { const a = 1 + Math.floor(r() * 3), m = pick(r, [2, 3]); return { seq: n => a * m ** n, why: `multiply by ${m} each time` }; } },
    { b: -0.6, f: r => { const a = 1 + Math.floor(r() * 10), d = 1 + Math.floor(r() * 3), s = pick(r, [1, 2]); return { seq: n => a + d * n + s * n * (n - 1) / 2, why: `the gap grows by ${s} each time` }; } },
    { b: -0.2, f: r => { const k = Math.floor(r() * 4); return { seq: n => (n + 1 + k) ** 2, why: 'square numbers' }; } },
    { b: 0.2, f: r => { const a = 1 + Math.floor(r() * 5), x = 20 + Math.floor(r() * 20), d1 = 2 + Math.floor(r() * 4), d2 = 2 + Math.floor(r() * 4); return { seq: n => n % 2 ? x - d2 * ((n - 1) / 2) : a + d1 * (n / 2), why: 'two series take turns' }; } },
    { b: 0.4, f: r => { const a = 1 + Math.floor(r() * 4), b2 = 2 + Math.floor(r() * 4); return { seq: n => { let x = a, y = b2; for (let i = 0; i < n; i++) [x, y] = [y, x + y]; return x; }, why: 'each number is the sum of the two before it' }; } },
    { b: 0.8, f: r => { const a = 1 + Math.floor(r() * 4), k = 1 + Math.floor(r() * 4); return { seq: n => { let x = a; for (let i = 0; i < n; i++) x = i % 2 ? x + k : x * 2; return x; }, why: `×2, then +${k}, repeating` }; } },
    { b: 1.0, f: r => { const a = 1 + Math.floor(r() * 6), d = 1 + Math.floor(r() * 3); return { seq: n => a + d * (2 ** n - 1), why: 'the gap doubles each time' }; } },
    { b: 1.4, f: r => { const a = 1 + Math.floor(r() * 3); return { seq: n => { let x = a; for (let i = 1; i <= n; i++) x *= i + 1; return x; }, why: '×2, ×3, ×4, ×5…' }; } },
    { b: 1.7, f: r => { const k = 1 + Math.floor(r() * 3), a = k + 2 + Math.floor(r() * 4); return { seq: n => { let x = a; for (let i = 0; i < n; i++) x = 2 * x - k; return x; }, why: `double, then subtract ${k}` }; } },
    { b: 2.1, f: r => { const a = 2 + Math.floor(r() * 4); return { seq: n => { let x = a; for (let i = 0; i < n; i++) x = x * 2 + (i % 2 ? -1 : 1) * (i + 1); return x; }, why: '×2 then +1, ×2 then −2, ×2 then +3…' }; } }
  ];
  function makeSeries(target, seed) {
    const r = rng(seed), cands = SERIES.slice().sort((a, b) => Math.abs(a.b - target) - Math.abs(b.b - target)).slice(0, 2), g = pick(r, cands);
    const { seq, why } = g.f(r), shown = 5 + (g.b > 0.5 ? 1 : 0), terms = range(0, shown - 1).map(seq), ans = seq(shown);
    const last = terms[shown - 1], d = last - terms[shown - 2];
    const wrong = new Set([last + d, ans + 1, ans - 1, ans + (d || 2), ans - (d || 2), last + 2 * d, ans * 2, ans + 10, ans - 10, ans + 2].filter(v => v !== ans && v >= 0 && Number.isInteger(v)));
    const distract = shuffle(r, [...wrong]).slice(0, 5);
    const options = shuffle(r, [ans, ...distract]);
    return { type: 'S', b: g.b, terms, options, answer: options.indexOf(ans), k: options.length, why };
  }

  /* ---------------- R: mental rotation ---------------- */
  const norm = cells => { const mx = Math.min(...cells.map(c => c[0])), my = Math.min(...cells.map(c => c[1])); return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
  const key = cells => norm(cells).map(c => c.join(',')).join(';');
  const rot = cells => cells.map(([x, y]) => [-y, x]);
  const mirror = cells => cells.map(([x, y]) => [-x, y]);
  const rots = cells => { const o = [cells]; for (let i = 0; i < 3; i++) o.push(rot(o[o.length - 1])); return o; };
  function polyomino(r, k) {
    for (let tries = 0; tries < 200; tries++) {
      const cells = [[0, 0]], has = new Set(['0,0']);
      while (cells.length < k) { const [x, y] = pick(r, cells), [dx, dy] = pick(r, [[1, 0], [-1, 0], [0, 1], [0, -1]]), c = [x + dx, y + dy]; if (!has.has(c.join(',')) && Math.abs(c[0]) < 3 && Math.abs(c[1]) < 3) { has.add(c.join(',')); cells.push(c); } }
      const keys = new Set(rots(cells).map(key)), mk = rots(mirror(cells)).map(key);
      if (keys.size === 4 && !mk.some(m => keys.has(m))) return cells;   // chiral and with no rotational symmetry
    }
    return null;
  }
  function makeRotation(target, seed) {
    const r = rng(seed);
    let best = null;
    for (let t = 0; t < 30; t++) {
      const k = pick(r, [5, 6, 7]), mirrors = r() < 0.6, turn = pick(r, [1, 2, 3]);
      const b = clampB(-1.5 + 0.35 * (k - 5) + (mirrors ? 0.8 : 0) + (turn === 2 ? 0.1 : 0.35) + 0.25 * r());
      if (!best || Math.abs(b - target) < Math.abs(best.b - target)) best = { k, mirrors, turn, b };
    }
    const shape = polyomino(r, best.k);
    const correct = rots(shape)[best.turn];
    const others = [];
    const allRot = new Set(rots(shape).map(key));
    if (best.mirrors) [0, 1, 2, 3].forEach(i => others.push(rots(mirror(shape))[i]));
    else { for (let t = 0; t < 50 && others.length < 6; t++) { const o = polyomino(r, best.k); if (o && !allRot.has(key(o)) && !rots(mirror(shape)).some(m => key(m) === key(o))) others.push(rots(o)[Math.floor(r() * 4)]); } [0, 2].forEach(i => others.push(rots(mirror(shape))[i])); }
    const uniq = []; for (const o of shuffle(r, others)) if (!uniq.some(u => key(u) === key(o)) && !allRot.has(key(o))) uniq.push(o);
    const options = shuffle(r, [correct, ...uniq.slice(0, 3)]);
    return { type: 'R', b: best.b, shape: norm(shape), options: options.map(norm), answer: options.indexOf(correct), k: 4, mirrors: best.mirrors };
  }

  /* ---------------- adaptive scoring (3PL, EAP) ---------------- */
  const A_DISC = 1.3, GRID = range(-80, 80).map(i => i / 20);
  let PRIOR_SD = 1;
  const p3 = (th, b, c) => c + (1 - c) / (1 + Math.exp(-A_DISC * (th - b)));
  function estimate(resp, priorSd = PRIOR_SD) {   // resp: [{ b, k, ok }]
    const post = GRID.map(th => Math.exp(-th * th / (2 * priorSd * priorSd)) * resp.reduce((s, x) => s * (x.ok ? p3(th, x.b, 1 / x.k) : 1 - p3(th, x.b, 1 / x.k)), 1));
    const z = post.reduce((s, v) => s + v, 0) || 1;
    const mean = GRID.reduce((s, th, i) => s + th * post[i], 0) / z;
    const sd = Math.sqrt(GRID.reduce((s, th, i) => s + (th - mean) ** 2 * post[i], 0) / z);
    return { theta: mean, se: sd };
  }
  // Final estimate: wider prior (SD 1.5) so very high or low scorers aren't pulled towards 100 (bias at ±2 SD falls from
  // ~0.45 to ~0.2 in simulation); range = ±1.75 SE, which held the true value for ~90% of simulated test-takers.
  const FINAL_PRIOR = 1.5;
  function iqFrom(est) { const iq = Math.round(100 + 15 * est.theta), half = Math.round(1.75 * 15 * est.se); return { iq, lo: iq - half, hi: iq + half }; }
  const PLAN = ['M', 'S', 'R', 'M', 'S', 'R', 'M', 'S', 'R', 'M', 'M', 'S', 'R', 'M', 'S', 'R', 'M', 'M'];
  const LIMIT = { M: 90, S: 60, R: 45 };
  function nextItem(resp, i, seed) {
    const e = estimate(resp), target = e.theta + 0.15 + (rng(seed)() - 0.5) * 0.4;
    const t = PLAN[i];
    return t === 'M' ? makeMatrix(target, seed) : t === 'S' ? makeSeries(target, seed) : makeRotation(target, seed);
  }
  const pure = { FINAL_PRIOR, rng, makeMatrix, makeSeries, makeRotation, estimate, iqFrom, nextItem, PLAN, LIMIT, matrixDifficulty, key, rots, mirror };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* ---------------- drawing ---------------- */
  const INK = '#2b2160', FILLS = ['#ffffff', '#b9b0d6', INK];
  const LAYOUT = { 1: [[0, 0]], 2: [[-1, 0], [1, 0]], 3: [[0, -1], [-1, 0.8], [1, 0.8]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1.1], [1, -1.1], [-1, 0], [1, 0], [-1, 1.1], [1, 1.1]] };
  function shapeSvg(s, x, y, r, fill) {
    const st = `fill="${FILLS[fill]}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"`;
    if (s === 0) return `<circle cx="${x}" cy="${y}" r="${r}" ${st}/>`;
    if (s === 1) return `<rect x="${x - r * 0.88}" y="${y - r * 0.88}" width="${r * 1.76}" height="${r * 1.76}" ${st}/>`;
    if (s === 2) return `<path d="M${x} ${y - r} L${x + r * 0.95} ${y + r * 0.75} L${x - r * 0.95} ${y + r * 0.75} Z" ${st}/>`;
    if (s === 3) return `<path d="M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z" ${st}/>`;
    let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (x + rr * Math.cos(a)).toFixed(1) + ' ' + (y + rr * Math.sin(a)).toFixed(1); }
    return `<path d="${d}Z" ${st}/>`;
  }
  function panelSvg(p, size = 96) {
    const n = p.count, spread = n === 1 ? 0 : n <= 2 ? 22 : 20, r = [7, 10, 13][p.size] * (n === 1 ? 1.6 : n <= 2 ? 1.15 : 1);
    return LAYOUT[n].map(([dx, dy]) => shapeSvg(p.shape, size / 2 + dx * spread, size / 2 + dy * spread, r, p.fill)).join('');
  }
  function matrixSvg(item) {
    const S = 96, cells = item.grid.map((p, i) => `<g transform="translate(${(i % 3) * S} ${Math.floor(i / 3) * S})"><rect width="${S}" height="${S}" fill="#fff" stroke="#d9d0f5" stroke-width="2"/>${panelSvg(p, S)}</g>`).join('');
    return `<svg viewBox="-2 -2 ${3 * S + 4} ${3 * S + 4}" class="iq-matrix" role="img" aria-label="3 by 3 pattern with the last panel missing">${cells}<g transform="translate(${2 * S} ${2 * S})"><rect width="${S}" height="${S}" fill="#f3efff" stroke="#9b87ff" stroke-width="2.5" stroke-dasharray="6 5"/><text x="${S / 2}" y="${S / 2 + 12}" text-anchor="middle" font-size="34" font-weight="800" fill="#9b87ff">?</text></g></svg>`;
  }
  function polySvg(cells, size = 120, flip) {
    const C = 22, w = Math.max(...cells.map(c => c[0])) + 1, h = Math.max(...cells.map(c => c[1])) + 1, ox = (size - w * C) / 2, oy = (size - h * C) / 2;
    return `<svg viewBox="0 0 ${size} ${size}" class="iq-poly" aria-hidden="true">${cells.map(([x, y]) => `<rect x="${ox + x * C}" y="${oy + y * C}" width="${C}" height="${C}" rx="3" fill="${flip ? '#ffd1e6' : '#c7b8ff'}" stroke="${INK}" stroke-width="2"/>`).join('')}</svg>`;
  }

  /* ---------------- UI ---------------- */
  const hi = () => typeof LANG !== 'undefined' && LANG === 'hi';
  const tr = (en, h) => (hi() && h ? h : en);
  const el = id => document.getElementById(id);
  const T = { resp: [], i: 0, item: null, t0: 0, timer: null, seed: 0, practice: false, adult: true, log: [] };
  function age() { const u = root.Auth && Auth.user; return u && u.dob && typeof ageFromDob === 'function' ? ageFromDob(u.dob) : (store.get('iqAge', null)); }
  function render() {
    if (!el('iqPanel')) return;
    const past = History.of('selftest', 'reasoning');
    const last = past[past.length - 1];
    el('iqPanel').innerHTML = `<div class="iq-intro"><div class="iq-steps">
        <div><span>🔷</span><b>${tr('Pattern puzzles', 'पैटर्न पहेलियाँ')}</b><small>${tr('Find the missing panel in a 3×3 grid', '3×3 ग्रिड में गायब हिस्सा खोजें')}</small></div>
        <div><span>🔢</span><b>${tr('Number series', 'संख्या शृंखला')}</b><small>${tr('Work out the next number', 'अगली संख्या पता करें')}</small></div>
        <div><span>🔄</span><b>${tr('Shape rotation', 'आकृति घुमाना')}</b><small>${tr('Spot the same shape, turned', 'घूमी हुई वही आकृति पहचानें')}</small></div></div>
      <p>${tr('18 puzzles that adapt to you: get one right and the next is a little harder; miss one and it gets easier. About 12–15 minutes. Find a quiet spot; no calculator, paper is fine.', '18 पहेलियाँ जो आपके हिसाब से बदलती हैं: सही जवाब पर अगली थोड़ी कठिन, गलत पर थोड़ी आसान। लगभग 12–15 मिनट। शांत जगह चुनें; कैलकुलेटर नहीं, कागज़ चल सकता है।')}</p>
      <div class="iq-age"><label>${tr('Your age', 'आपकी उम्र')} <input type="number" id="iqAge" min="8" max="100" value="${age() ?? ''}" ${root.Auth && Auth.user ? 'readonly' : ''}></label></div>
      <div class="test-footer"><span></span><button class="primary" onclick="IQ.start()">${tr('Start the test', 'टेस्ट शुरू करें')}</button></div></div>
      ${past.length ? `<div class="iq-history"><h3>${tr('Your results', 'आपके नतीजे')}</h3>${past.slice(-5).reverse().map(p => `<div><span>${fmtDay(p.date)}</span><b>${p.value != null ? `${p.value} <small>(${p.lo}–${p.hi})</small>` : tr(`${p.correct} of ${p.n} correct`, `${p.n} में से ${p.correct} सही`)}</b>${p.retest ? `<small>${tr('retest', 'दोबारा')}</small>` : ''}</div>`).join('')}</div>` : ''}
      ${last && Date.now() - last.ts < 30 * 864e5 ? `<p class="calm-caution">${tr('You took this test in the last 30 days. A retest this soon usually scores higher because the puzzle types feel familiar, so it will be marked as a retest.', 'आपने पिछले 30 दिनों में यह टेस्ट दिया है। इतनी जल्दी दोबारा देने पर स्कोर अक्सर ज़्यादा आता है क्योंकि पहेलियाँ जानी-पहचानी लगती हैं, इसलिए इसे “दोबारा” के रूप में दिखाया जाएगा।')}</p>` : ''}`;
  }
  function start() {
    const a = +el('iqAge').value;
    if (!a || a < 8 || a > 100) { toast(tr('Please enter your age first.', 'पहले अपनी उम्र लिखें।')); return; }
    if (!(root.Auth && Auth.user)) store.setLocal('iqAge', a);
    Object.assign(T, { resp: [], i: 0, log: [], adult: a >= 16, seed: (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0 });
    el('iqModal').classList.add('show');
    practice(0);
  }
  function close() { clearInterval(T.timer); el('iqModal').classList.remove('show'); render(); }
  function body(h) { el('iqBody').innerHTML = h; }
  function itemHtml(item, label) {
    let q = '', opts = '';
    if (item.type === 'M') { q = `<p class="iq-q">${tr('Which panel completes the pattern?', 'कौन-सा हिस्सा पैटर्न पूरा करता है?')}</p>${matrixSvg(item)}`; opts = item.options.map((p, i) => `<button class="iq-opt" data-i="${i}"><svg viewBox="0 0 96 96">${panelSvg(p)}</svg><small>${String.fromCharCode(65 + i)}</small></button>`).join(''); }
    if (item.type === 'S') { q = `<p class="iq-q">${tr('What comes next?', 'आगे क्या आएगा?')}</p><div class="iq-series">${item.terms.map(t => `<span>${t}</span>`).join('')}<span class="q">?</span></div>`; opts = item.options.map((v, i) => `<button class="iq-opt num" data-i="${i}">${v}</button>`).join(''); }
    if (item.type === 'R') { q = `<p class="iq-q">${tr('Which shape is the same as this one, only turned? (Not flipped over.)', 'कौन-सी आकृति इसी जैसी है, बस घुमाई गई है? (पलटी नहीं गई।)')}</p><div class="iq-target">${polySvg(item.shape, 130)}</div>`; opts = item.options.map((c, i) => `<button class="iq-opt" data-i="${i}">${polySvg(c)}<small>${String.fromCharCode(65 + i)}</small></button>`).join(''); }
    return `<div class="iq-head"><span>${label}</span><span id="iqClock"></span></div><div class="iq-timebar"><i id="iqTime"></i></div>${q}<div class="iq-opts ${item.type}">${opts}</div>`;
  }
  // two worked examples first, so nobody is marked down for not knowing the format
  function practice(n) {
    const item = n === 0 ? makeMatrix(-2.2, T.seed + 11) : makeRotation(-1.4, T.seed + 12);
    body(`<div class="iq-practice-tag">${tr(`Practice ${n + 1} of 2 · not scored`, `अभ्यास ${n + 1} / 2 · इसका स्कोर नहीं गिना जाएगा`)}</div>${itemHtml(item, '')}<div class="iq-feedback" id="iqFb"></div>`);
    el('iqClock').textContent = '';
    el('iqBody').querySelectorAll('.iq-opt').forEach(b => b.onclick = () => {
      const ok = +b.dataset.i === item.answer;
      el('iqBody').querySelectorAll('.iq-opt').forEach((x, i) => { x.disabled = true; x.classList.toggle('right', i === item.answer); x.classList.toggle('wrong', i === +b.dataset.i && !ok); });
      const why = item.type === 'M' ? explainMatrix(item) : tr('The correct shape is the same one turned around. The others are mirror images, which no amount of turning can match.', 'सही आकृति वही है, बस घुमाई गई है। बाकी उसकी दर्पण छवियाँ हैं, जिन्हें घुमाकर नहीं मिलाया जा सकता।');
      el('iqFb').innerHTML = `<b>${ok ? tr('Correct!', 'सही!') : tr('Not quite.', 'पूरी तरह नहीं।')}</b> ${why}<div class="test-footer"><span></span><button class="primary" onclick="IQ.${n === 0 ? 'practice(1)' : 'begin()'}">${n === 0 ? tr('Next example', 'अगला उदाहरण') : tr('Start the real test', 'असली टेस्ट शुरू करें')}</button></div>`;
    });
  }
  function explainMatrix(item) {
    const names = { shape: tr('the shape', 'आकृति'), count: tr('the number of shapes', 'आकृतियों की संख्या'), size: tr('the size', 'आकार'), fill: tr('the shading', 'रंग') };
    const rule = { const: tr('stays the same along each row', 'हर पंक्ति में एक जैसा रहता है'), prog: tr('changes by one step along each row', 'हर पंक्ति में एक-एक कदम बदलता है'), dist3: tr('each row uses the same three options in a new order', 'हर पंक्ति में वही तीन विकल्प नए क्रम में'), arith: tr('the third panel is the first two added together (or one taken from the other)', 'तीसरा हिस्सा पहले दो का जोड़ (या अंतर) है') };
    const parts = Object.entries(item.rules).filter(([, r]) => r !== 'const').map(([a, r]) => `${names[a]}: ${rule[r]}`);
    return (parts.length ? parts.join('; ') + '. ' : tr('Everything stays the same along each row. ', 'हर पंक्ति में सब कुछ एक जैसा रहता है। ')) + tr('Read each row from left to right.', 'हर पंक्ति को बाएँ से दाएँ पढ़ें।');
  }
  function begin() { T.i = 0; T.resp = []; T.log = []; ask(); }
  function ask() {
    clearInterval(T.timer);
    if (T.i >= PLAN.length) return finish();
    const item = nextItem(T.resp, T.i, (T.seed + T.i * 7919) >>> 0);
    T.item = item; T.t0 = Date.now();
    body(itemHtml(item, tr(`Puzzle ${T.i + 1} of ${PLAN.length}`, `पहेली ${T.i + 1} / ${PLAN.length}`)));
    const lim = LIMIT[item.type] * 1000;
    T.timer = setInterval(() => {
      const left = Math.max(0, lim - (Date.now() - T.t0));
      const bar = el('iqTime'); if (bar) bar.style.width = (100 * left / lim) + '%';
      const c = el('iqClock'); if (c) c.textContent = Math.ceil(left / 1000) + 's';
      if (left <= 0) answer(-1);
    }, 200);
    el('iqBody').querySelectorAll('.iq-opt').forEach(b => b.onclick = () => answer(+b.dataset.i));
  }
  function answer(i) {
    clearInterval(T.timer);
    const it = T.item, ok = i === it.answer, secs = Math.round((Date.now() - T.t0) / 100) / 10;
    T.resp.push({ b: it.b, k: it.k, ok });
    T.log.push([it.type, Math.round(it.b * 100) / 100, ok ? 1 : 0, secs, i < 0 ? 1 : 0]);
    T.i++;
    el('iqBody').querySelectorAll('.iq-opt').forEach(b => b.disabled = true);
    setTimeout(ask, 250);
  }
  function bell(lo, hi, iq) {
    const W = 320, H = 120, x = v => (v - 55) / 90 * W, y = v => H - 12 - 92 * Math.exp(-((v - 100) ** 2) / (2 * 225));
    let d = ''; for (let v = 55; v <= 145; v += 1) d += (v === 55 ? 'M' : 'L') + x(v).toFixed(1) + ' ' + y(v).toFixed(1);
    let band = `M${x(Math.max(55, lo))} ${H - 12}`; for (let v = Math.max(55, lo); v <= Math.min(145, hi); v += 1) band += `L${x(v).toFixed(1)} ${y(v).toFixed(1)}`; band += `L${x(Math.min(145, hi))} ${H - 12}Z`;
    return `<svg viewBox="0 0 ${W} ${H + 8}" class="iq-bell" role="img" aria-label="Estimated range on the population curve"><path d="${band}" fill="#c7b8ff"/><path d="${d}" fill="none" stroke="#6b4fe0" stroke-width="2.5"/>
      <line x1="${x(iq)}" y1="${y(iq) - 6}" x2="${x(iq)}" y2="${H - 12}" stroke="#2b2160" stroke-width="2.5"/>${[70, 85, 100, 115, 130].map(v => `<text x="${x(v)}" y="${H + 4}" text-anchor="middle" font-size="10" fill="#77718a">${v}</text>`).join('')}</svg>`;
  }
  function finish() {
    const e = estimate(T.resp, FINAL_PRIOR), r = iqFrom(e), correct = T.resp.filter(x => x.ok).length;
    const parts = {}; T.log.forEach(([t, , ok]) => { parts[t] = parts[t] || [0, 0]; parts[t][0] += ok; parts[t][1]++; });
    const prev = History.of('selftest', 'reasoning').pop(), retest = !!prev && Date.now() - prev.ts < 30 * 864e5;
    const quickN = T.log.filter(x => x[3] < 4 && !x[4]).length, outN = T.log.filter(x => x[4]).length;
    const entry = { kind: 'selftest', test: 'reasoning', correct, n: T.resp.length, unreliable: quickN > 0.4 * T.log.length || outN >= 5, theta: Math.round(e.theta * 1000) / 1000, se: Math.round(e.se * 1000) / 1000, parts, items: T.log, retest, model: 'amsa-reasoning-v1' };
    if (T.adult) Object.assign(entry, { value: r.iq, lo: r.lo, hi: r.hi });
    History.add(entry);
    if (root.Rewards) Rewards.log('iq');
    const nm = { M: tr('Pattern puzzles', 'पैटर्न पहेलियाँ'), S: tr('Number series', 'संख्या शृंखला'), R: tr('Shape rotation', 'आकृति घुमाना') };
    const partsHtml = `<div class="test-bars">${Object.entries(parts).map(([t, [c, n]]) => `<div class="test-bar-row"><div class="test-bar-label"><span>${nm[t]}</span><span>${c}/${n}</span></div><div class="test-bar"><i style="width:${100 * c / n}%"></i></div></div>`).join('')}</div>`;
    const caveat = `<div class="iq-caveat"><b>${tr('Please read: what this number is, and isn’t', 'कृपया पढ़ें: यह संख्या क्या है और क्या नहीं')}</b>
      <p>${tr('This is an <b>estimate</b> from 18 original puzzles, not a clinical IQ test. Proper IQ tests (such as the WAIS) are given one-to-one by a psychologist and scored against a large, representative group of people your age. AMSA’s puzzle difficulty is set by design and hasn’t yet been checked against such a group, so treat the number as a rough guide with the range shown.', 'यह 18 मौलिक पहेलियों पर आधारित एक <b>अनुमान</b> है, क्लिनिकल IQ टेस्ट नहीं। असली IQ टेस्ट (जैसे WAIS) मनोवैज्ञानिक आमने-सामने लेते हैं और आपकी उम्र के बड़े, प्रतिनिधि समूह से तुलना करते हैं। AMSA की पहेलियों की कठिनाई डिज़ाइन से तय है और अभी ऐसे समूह पर जाँची नहीं गई है, इसलिए इस संख्या को दिखाई गई सीमा के साथ एक मोटा अनुमान मानें।')}</p>
      <p>${tr('Sleep, stress, low mood, test nerves, language and how familiar these puzzles feel all change scores on the day. It measures a few kinds of reasoning, not your worth, creativity, kindness or potential.', 'नींद, तनाव, उदास मन, परीक्षा की घबराहट, भाषा और ये पहेलियाँ कितनी जानी-पहचानी हैं, ये सब उस दिन के स्कोर को बदलते हैं। यह कुछ तरह की तर्क-क्षमता मापता है, आपकी क़ीमत, रचनात्मकता, दयालुता या संभावनाएँ नहीं।')}</p></div>`;
    const head = T.adult
      ? `<div class="iq-score"><small>${tr('Estimated IQ', 'अनुमानित IQ')}</small><b>${r.iq}</b><span>${tr(`likely between ${r.lo} and ${r.hi}`, `संभवतः ${r.lo} और ${r.hi} के बीच`)}</span></div>${bell(r.lo, r.hi, r.iq)}<p class="sp-hint">${tr('The curve shows how scores spread across people (average 100). The shaded part is your likely range.', 'वक्र दिखाता है कि लोगों में स्कोर कैसे फैले होते हैं (औसत 100)। छायांकित हिस्सा आपकी संभावित सीमा है।')}</p>`
      : `<div class="iq-score"><small>${tr('Puzzles solved', 'हल की गई पहेलियाँ')}</small><b>${correct}/${T.resp.length}</b><span>${tr('IQ estimates are only given from age 16, because scores for younger people need age-matched comparison groups.', 'IQ का अनुमान 16 साल की उम्र से ही दिया जाता है, क्योंकि कम उम्र के लिए उसी उम्र के लोगों से तुलना ज़रूरी है।')}</span></div>`;
    // answers that were mostly instant guesses or ran out of time don't reflect ability: say so
    const quick = T.log.filter(x => x[3] < 4 && !x[4]).length, outs = T.log.filter(x => x[4]).length;
    const shaky = quick > 0.4 * T.log.length || outs >= 5;
    const warn = shaky ? `<p class="calm-caution"><b>${tr('This result may not reflect your ability.', 'यह नतीजा शायद आपकी क्षमता नहीं दिखाता।')}</b> ${tr(`${quick ? quick + ' answers came in under 4 seconds' : ''}${quick && outs ? ' and ' : ''}${outs ? outs + ' puzzles ran out of time' : ''}. Try again another day when you have 15 quiet minutes and feel rested.`, `${quick ? quick + ' जवाब 4 सेकंड से कम में आए' : ''}${quick && outs ? ' और ' : ''}${outs ? outs + ' पहेलियों का समय खत्म हो गया' : ''}। किसी और दिन, आराम से और 15 शांत मिनटों के साथ फिर कोशिश करें।`)}</p>` : '';
    body(`<div class="iq-result">${head}${warn}${retest ? `<p class="calm-caution">${tr('Marked as a retest (taken within 30 days of your last one).', 'दोबारा दिया गया टेस्ट (पिछले टेस्ट के 30 दिनों के अंदर)।')}</p>` : ''}${partsHtml}${caveat}
      <div class="test-footer"><span></span><button class="primary" onclick="IQ.close()">${tr('Done', 'हो गया')}</button></div></div>`);
  }
  root.IQ = Object.assign({}, pure, { render, start, close, practice, begin, matrixSvg, panelSvg, polySvg });
})(typeof window !== 'undefined' ? window : globalThis);

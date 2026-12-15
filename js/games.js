/* AMSA Mind Games: five short, gentle games for focus and memory. They are for fun and a mental break, not a test
 * or a diagnosis. Personal bests are kept; each finished game earns AMSA coins (js/rewards.js). */
'use strict';
(function (root) {
  const hi = () => typeof LANG !== 'undefined' && LANG === 'hi';
  const tr = (en, h) => (hi() && h ? h : en);
  const el = id => document.getElementById(id);
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const GAMES = {
    memory: { icon: '🃏', name: 'Memory Match', hi: 'मेमोरी मैच', desc: 'Turn over cards two at a time and find all the pairs in as few moves as you can.', dhi: 'एक बार में दो पत्ते पलटें और कम से कम चालों में सारे जोड़े ढूँढें।', skill: ['Memory', 'याददाश्त'] },
    sequence: { icon: '🪐', name: 'Star Sequence', hi: 'तारों का क्रम', desc: 'Watch the planets light up, then repeat the pattern. It grows by one each round.', dhi: 'ग्रहों को चमकते देखें, फिर वही क्रम दोहराएँ। हर राउंड में एक बढ़ता है।', skill: ['Working memory', 'कार्य-स्मृति'] },
    numbers: { icon: '🔢', name: 'Number Hunt', hi: 'नंबर खोज', desc: 'Tap the numbers in order, 1, 2, 3… as fast as you can. Trains calm, steady attention.', dhi: 'नंबरों को क्रम से टैप करें, 1, 2, 3… जितनी जल्दी हो सके। शांत, स्थिर ध्यान का अभ्यास।', skill: ['Attention', 'ध्यान'] },
    colour: { icon: '🎨', name: 'Colour Clash', hi: 'रंगों की टक्कर', desc: 'Tap the colour of the ink, not the word. Harder than it sounds! 30 seconds.', dhi: 'शब्द नहीं, स्याही का रंग टैप करें। जितना लगता है उससे कठिन! 30 सेकंड।', skill: ['Focus', 'एकाग्रता'] },
    maze: { icon: '🌀', name: 'Calm Maze', hi: 'शांत भूलभुलैया', desc: 'Guide the little star home. No timer pressure: take the path at your own pace.', dhi: 'छोटे तारे को घर तक ले जाएँ। समय का दबाव नहीं: अपनी रफ़्तार से चलें।', skill: ['Planning', 'योजना'] }
  };
  const G = { id: null, timers: [], keys: null, audio: null };
  const best = () => store.get('games', {});
  function setBest(key, val, better) {
    const b = best(), old = b[key], isNew = old == null || better(val, old);
    if (isNew) { b[key] = val; store.set('games', b); }
    return { isNew, old };
  }
  function bestText(id) {
    const b = best();
    if (id === 'memory') { const v = ['easy', 'normal', 'hard'].filter(l => b['memory.' + l]).map(l => `${tr({ easy: 'Easy', normal: 'Normal', hard: 'Hard' }[l], { easy: 'आसान', normal: 'सामान्य', hard: 'कठिन' }[l])} ${b['memory.' + l]} ${tr('moves', 'चालें')}`); return v.join(' · '); }
    if (id === 'sequence') return b.sequence ? tr(`${b.sequence} in a row`, `लगातार ${b.sequence}`) : '';
    if (id === 'numbers') return ['16', '25'].filter(n => b['numbers.' + n]).map(n => `1–${n}: ${fmt(b['numbers.' + n])}`).join(' · ');
    if (id === 'colour') return b.colour ? tr(`${b.colour} correct`, `${b.colour} सही`) : '';
    if (id === 'maze') return ['8', '12', '16'].filter(n => b['maze.' + n]).map(n => `${n}×${n}: ${fmt(b['maze.' + n])}`).join(' · ');
    return '';
  }
  function render() {
    if (!el('gamesGrid')) return;
    el('gamesGrid').innerHTML = Object.entries(GAMES).map(([k, g]) => { const bt = bestText(k); return `<article class="calm-card game-card" onclick="Games.open('${k}')"><div class="calm-ic">${g.icon}</div><div><h3>${tr(g.name, g.hi)}</h3><p>${tr(g.desc, g.dhi)}</p>
      <span class="meta">${tr(...g.skill)}</span>${bt ? `<span class="meta best">🏅 ${bt}</span>` : ''}</div></article>`; }).join('');
  }
  function open(id) {
    stop(); G.id = id;
    el('gameTitle').textContent = tr(GAMES[id].name, GAMES[id].hi);
    el('gameModal').classList.add('show');
    ({ memory: memoryMenu, sequence: sequenceStart, numbers: numbersMenu, colour: colourStart, maze: mazeMenu })[id]();
  }
  function close() { stop(); el('gameModal').classList.remove('show'); render(); }
  function stop() { G.timers.forEach(t => { clearTimeout(t); clearInterval(t); }); G.timers = []; if (G.keys) { document.removeEventListener('keydown', G.keys); G.keys = null; } }
  const body = h => { el('gameBody').innerHTML = h; };
  function levels(opts, fn) {
    body(`<p class="calm-desc">${tr(GAMES[G.id].desc, GAMES[G.id].dhi)}</p><div class="calm-mins">${opts.map(([v, en, h]) => `<button class="chip" data-v="${v}">${tr(en, h)}</button>`).join('')}</div>`);
    el('gameBody').querySelectorAll('.chip').forEach(b => b.onclick = () => fn(b.dataset.v));
  }
  function finished(html, key, val, better, unit) {
    const r = key ? setBest(key, val, better) : { isNew: false };
    if (root.Rewards) Rewards.log('game');
    body(`<div class="calm-done"><div class="calm-done-ic">${r.isNew && r.old != null ? '🏅' : '✨'}</div>${html}
      ${r.isNew && r.old != null ? `<p><b>${tr('New personal best!', 'नया निजी रिकॉर्ड!')}</b> ${tr('Previous', 'पिछला')}: ${unit(r.old)}</p>` : r.old != null ? `<p>${tr('Your best', 'आपका सबसे अच्छा')}: ${unit(r.old)}</p>` : ''}
      <div class="test-footer"><button class="secondary" onclick="Games.open('${G.id}')">↻ ${tr('Play again', 'फिर खेलें')}</button><button class="primary" onclick="Games.close()">${tr('Done', 'हो गया')}</button></div></div>`);
  }
  function tone(freq, ms) {
    try {
      if (!G.audio) G.audio = new (root.AudioContext || root.webkitAudioContext)();
      const a = G.audio, o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
      o.type = 'sine'; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + ms / 1000 + 0.05);
    } catch (e) { }
  }

  /* ---------- Memory Match ---------- */
  const ICONS = ['🌙', '⭐', '🪐', '☄️', '🚀', '🌍', '🌈', '🌸', '🍀', '🐳', '🦋', '🌻'];
  function memoryMenu() { levels([['easy', 'Easy (6 pairs)', 'आसान (6 जोड़े)'], ['normal', 'Normal (8 pairs)', 'सामान्य (8 जोड़े)'], ['hard', 'Hard (10 pairs)', 'कठिन (10 जोड़े)']], memoryPlay); }
  function memoryPlay(level) {
    const pairs = { easy: 6, normal: 8, hard: 10 }[level], cols = pairs === 6 ? 4 : pairs === 8 ? 4 : 5;
    const deck = shuffle(shuffle(ICONS.slice()).slice(0, pairs).flatMap(i => [i, i]));
    body(`<div class="game-hud"><span id="mMoves">0 ${tr('moves', 'चालें')}</span><span id="mTime">0:00</span></div><div class="mgrid" style="grid-template-columns:repeat(${cols},1fr)">${deck.map((ic, i) => `<button class="mcard" data-i="${i}" aria-label="card"><span class="mfront">${ic}</span><span class="mback"></span></button>`).join('')}</div>`);
    let open = [], moves = 0, found = 0, t0 = 0, lock = false;
    const cards = [...el('gameBody').querySelectorAll('.mcard')];
    G.timers.push(setInterval(() => { if (t0) el('mTime').textContent = fmt((Date.now() - t0) / 1000); }, 500));
    cards.forEach(c => c.onclick = () => {
      if (lock || c.classList.contains('up')) return;
      if (!t0) t0 = Date.now();
      c.classList.add('up'); open.push(c);
      if (open.length < 2) return;
      moves++; el('mMoves').textContent = `${moves} ${tr('moves', 'चालें')}`;
      const [a, b] = open; open = [];
      if (deck[a.dataset.i] === deck[b.dataset.i]) { a.classList.add('done'); b.classList.add('done'); tone(660, 160); if (++found === pairs) G.timers.push(setTimeout(() => finished(`<h3>${tr('All pairs found!', 'सारे जोड़े मिल गए!')}</h3><p>${moves} ${tr('moves', 'चालें')} · ${fmt((Date.now() - t0) / 1000)}</p>`, 'memory.' + level, moves, (x, y) => x < y, v => `${v} ${tr('moves', 'चालें')}`), 600)); }
      else { lock = true; G.timers.push(setTimeout(() => { a.classList.remove('up'); b.classList.remove('up'); lock = false; }, 750)); }
    });
  }

  /* ---------- Star Sequence ---------- */
  const PADS = [['#ff6fae', 523.25], ['#ffd166', 659.25], ['#40c9d8', 783.99], ['#8b6cff', 880]];
  function sequenceStart() {
    body(`<p class="calm-desc">${tr(GAMES.sequence.desc, GAMES.sequence.dhi)}</p><div class="game-hud"><span id="sRound"></span><span id="sMsg"></span></div>
      <div class="spads">${PADS.map(([c], i) => `<button class="spad" data-i="${i}" style="--c:${c}" aria-label="planet ${i + 1}" disabled></button>`).join('')}</div>
      <div class="test-footer"><span></span><button class="primary" id="sGo">${tr('Start', 'शुरू करें')}</button></div>`);
    const pads = [...el('gameBody').querySelectorAll('.spad')], seq = [];
    let pos = 0, accepting = false;
    const flash = (i, ms) => { pads[i].classList.add('lit'); tone(PADS[i][1], ms); G.timers.push(setTimeout(() => pads[i].classList.remove('lit'), ms)); };
    const play = () => {
      accepting = false; pads.forEach(p => p.disabled = true);
      el('sRound').textContent = tr(`Length ${seq.length}`, `लंबाई ${seq.length}`); el('sMsg').textContent = tr('Watch…', 'देखें…');
      const on = Math.max(320, 560 - seq.length * 20), gap = 180;
      seq.forEach((p, k) => G.timers.push(setTimeout(() => flash(p, on), 600 + k * (on + gap))));
      G.timers.push(setTimeout(() => { accepting = true; pos = 0; pads.forEach(p => p.disabled = false); el('sMsg').textContent = tr('Your turn', 'आपकी बारी'); }, 600 + seq.length * (on + gap)));
    };
    const next = () => { seq.push(Math.floor(Math.random() * 4)); play(); };
    pads.forEach((p, i) => p.onclick = () => {
      if (!accepting) return;
      flash(i, 220);
      if (i !== seq[pos]) { accepting = false; const score = seq.length - 1; G.timers.push(setTimeout(() => finished(`<h3>${tr(`You remembered ${score} in a row`, `आपने लगातार ${score} याद रखे`)}</h3><p>${tr('Most people manage 5 to 9.', 'ज़्यादातर लोग 5 से 9 तक याद रख पाते हैं।')}</p>`, 'sequence', score, (x, y) => x > y, v => tr(`${v} in a row`, `लगातार ${v}`)), 500)); return; }
      if (++pos === seq.length) { accepting = false; el('sMsg').textContent = '✓'; G.timers.push(setTimeout(next, 700)); }
    });
    el('sGo').onclick = () => { el('sGo').remove(); seq.push(Math.floor(Math.random() * 4)); seq.push(Math.floor(Math.random() * 4)); play(); };
  }

  /* ---------- Number Hunt ---------- */
  function numbersMenu() { levels([['16', '1 to 16', '1 से 16'], ['25', '1 to 25', '1 से 25']], numbersPlay); }
  function numbersPlay(nStr) {
    const n = +nStr, side = Math.sqrt(n), nums = shuffle(Array.from({ length: n }, (_, i) => i + 1));
    body(`<div class="game-hud"><span>${tr('Find', 'खोजें')}: <b id="nNext">1</b></span><span id="nTime">0:00</span></div><div class="ngrid" style="grid-template-columns:repeat(${side},1fr)">${nums.map(v => `<button class="ncell" data-v="${v}">${v}</button>`).join('')}</div>`);
    let want = 1, t0 = 0;
    G.timers.push(setInterval(() => { if (t0) el('nTime').textContent = fmt((Date.now() - t0) / 1000); }, 250));
    el('gameBody').querySelectorAll('.ncell').forEach(c => c.onclick = () => {
      if (!t0) t0 = Date.now();
      if (+c.dataset.v !== want) { c.classList.remove('miss'); void c.offsetWidth; c.classList.add('miss'); return; }
      c.classList.add('hit'); tone(440 + want * 12, 90);
      if (++want > n) { const s = (Date.now() - t0) / 1000; G.timers.push(setTimeout(() => finished(`<h3>${tr('All found!', 'सब मिल गए!')}</h3><p>${fmt(s)}</p>`, 'numbers.' + n, Math.round(s), (x, y) => x < y, fmt), 400)); }
      else el('nNext').textContent = want;
    });
  }

  /* ---------- Colour Clash ---------- */
  const COLS = [['red', 'लाल', '#e63946'], ['blue', 'नीला', '#2563eb'], ['green', 'हरा', '#16a34a'], ['yellow', 'पीला', '#eab308']];
  function colourStart() {
    body(`<p class="calm-desc">${tr(GAMES.colour.desc, GAMES.colour.dhi)}</p><p class="sp-hint">${tr('Example: if you see the word BLUE written in red ink, tap Red.', 'उदाहरण: अगर “नीला” शब्द लाल स्याही में लिखा है, तो लाल टैप करें।')}</p>
      <div class="test-footer"><span></span><button class="primary" id="cGo">${tr('Start', 'शुरू करें')}</button></div>`);
    el('cGo').onclick = colourPlay;
  }
  function colourPlay() {
    let right = 0, wrong = 0, ink = 0; const end = Date.now() + 30000;
    body(`<div class="game-hud"><span id="cScore">✓ 0</span><span id="cTime">0:30</span></div><div class="cword" id="cWord"></div>
      <div class="cbtns">${COLS.map(([en, h, c], i) => `<button class="cbtn" data-i="${i}"><i style="background:${c}"></i>${tr(en[0].toUpperCase() + en.slice(1), h)}</button>`).join('')}</div>`);
    const next = () => {
      let w = Math.floor(Math.random() * 4); ink = Math.floor(Math.random() * 4);
      if (Math.random() < 0.7) while (w === ink) w = Math.floor(Math.random() * 4); else w = ink;
      const ww = el('cWord'); ww.textContent = tr(COLS[w][0].toUpperCase(), COLS[w][1]); ww.style.color = COLS[ink][2];
    };
    next();
    G.timers.push(setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); el('cTime').textContent = fmt(left);
      if (left <= 0) { stop(); const acc = right + wrong ? Math.round(100 * right / (right + wrong)) : 0; finished(`<h3>${tr(`${right} correct`, `${right} सही`)}</h3><p>${tr(`Accuracy ${acc}%`, `सटीकता ${acc}%`)}</p>`, 'colour', right, (x, y) => x > y, v => tr(`${v} correct`, `${v} सही`)); }
    }, 200));
    el('gameBody').querySelectorAll('.cbtn').forEach(b => b.onclick = () => {
      if (Date.now() > end) return;
      if (+b.dataset.i === ink) { right++; tone(700, 80); } else { wrong++; b.classList.remove('miss'); void b.offsetWidth; b.classList.add('miss'); }
      el('cScore').textContent = `✓ ${right}${wrong ? ` · ✗ ${wrong}` : ''}`; next();
    });
  }

  /* ---------- Calm Maze ---------- */
  function mazeMenu() { levels([['8', 'Small 8×8', 'छोटी 8×8'], ['12', 'Medium 12×12', 'मध्यम 12×12'], ['16', 'Large 16×16', 'बड़ी 16×16']], mazePlay); }
  function makeMaze(n) {   // perfect maze by depth-first search; walls: [top, right, bottom, left]
    const cells = Array.from({ length: n * n }, () => [1, 1, 1, 1]), seen = new Uint8Array(n * n), stack = [0]; seen[0] = 1;
    const D = [[0, -1, 0, 2], [1, 0, 1, 3], [0, 1, 2, 0], [-1, 0, 3, 1]];
    while (stack.length) {
      const c = stack[stack.length - 1], x = c % n, y = (c / n) | 0;
      const opts = D.filter(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < n && Y < n && !seen[Y * n + X]; });
      if (!opts.length) { stack.pop(); continue; }
      const [dx, dy, w, ow] = opts[Math.floor(Math.random() * opts.length)], nb = (y + dy) * n + x + dx;
      cells[c][w] = 0; cells[nb][ow] = 0; seen[nb] = 1; stack.push(nb);
    }
    return cells;
  }
  function mazePlay(nStr) {
    const n = +nStr, cells = makeMaze(n), S = 24, W = n * S;
    let lines = '';
    cells.forEach((w, i) => { const x = (i % n) * S, y = ((i / n) | 0) * S; if (w[0]) lines += `M${x} ${y}h${S}`; if (w[3]) lines += `M${x} ${y}v${S}`; if (i % n === n - 1 && w[1]) lines += `M${x + S} ${y}v${S}`; if (i >= n * (n - 1) && w[2]) lines += `M${x} ${y + S}h${S}`; });
    body(`<div class="game-hud"><span>${tr('Bring the star home', 'तारे को घर लाएँ')} 🏠</span><span id="zTime">0:00</span></div>
      <div class="maze-wrap"><svg viewBox="-4 -4 ${W + 8} ${W + 8}" class="maze" id="maze"><rect x="${W - S + 3}" y="${W - S + 3}" width="${S - 6}" height="${S - 6}" rx="5" fill="#ffd1e6"/><text x="${W - S / 2}" y="${W - S / 2 + 6}" text-anchor="middle" font-size="15">🏠</text>
      <path d="${lines}" stroke="#6b4fe0" stroke-width="3" stroke-linecap="round" fill="none"/><path id="zTrail" d="M${S / 2} ${S / 2}" stroke="#ffd166" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".55"/>
      <g id="zMe" style="transition:transform .12s ease-out"><circle r="8" fill="#ffd166" stroke="#2b2160" stroke-width="2"/><path d="M0 -4 L1.2 -1.2 L4 -1 L1.8 0.8 L2.5 3.6 L0 2 L-2.5 3.6 L-1.8 0.8 L-4 -1 L-1.2 -1.2 Z" fill="#fff"/></g></svg></div>
      <div class="maze-pad"><button data-d="0">▲</button><div><button data-d="3">◀</button><button data-d="2">▼</button><button data-d="1">▶</button></div></div>
      <p class="sp-hint">${tr('Use the arrow keys, the buttons, or swipe on the maze.', 'तीर वाली कुंजियाँ, बटन या भूलभुलैया पर स्वाइप करें।')}</p>`);
    let pos = 0, t0 = 0, trail = `M${S / 2} ${S / 2}`;
    const me = el('zMe'), place = () => { me.style.transform = `translate(${(pos % n) * S + S / 2}px,${((pos / n) | 0) * S + S / 2}px)`; };
    place();
    G.timers.push(setInterval(() => { if (t0) el('zTime').textContent = fmt((Date.now() - t0) / 1000); }, 500));
    const move = d => {
      if (cells[pos][d]) return;
      if (!t0) t0 = Date.now();
      pos += [-n, 1, n, -1][d]; trail += `L${(pos % n) * S + S / 2} ${((pos / n) | 0) * S + S / 2}`; el('zTrail').setAttribute('d', trail); place();
      if (pos === n * n - 1) { const s = (Date.now() - t0) / 1000; tone(784, 300); stop(); G.timers.push(setTimeout(() => finished(`<h3>${tr('Home safe! 🏠', 'सुरक्षित घर पहुँच गए! 🏠')}</h3><p>${fmt(s)}</p>`, 'maze.' + n, Math.round(s), (x, y) => x < y, fmt), 400)); }
    };
    el('gameBody').querySelectorAll('.maze-pad button').forEach(b => b.onclick = () => move(+b.dataset.d));
    G.keys = e => { const d = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3 }[e.key]; if (d != null) { e.preventDefault(); move(d); } };
    document.addEventListener('keydown', G.keys);
    let sx = null, sy = null; const mz = el('maze');
    mz.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    mz.addEventListener('touchmove', e => { if (sx == null) return; const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) { move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)); sx = e.touches[0].clientX; sy = e.touches[0].clientY; } e.preventDefault(); }, { passive: false });
  }

  root.Games = { render, open, close, GAMES, makeMaze };
})(window);

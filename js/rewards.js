/* AMSA coins and the space journey
 * Coins are earned for looking after yourself (checking in, a weekly assessment, calm exercises, games, reflection),
 * never for what you answer or how you score. They are spent on rocket parts and cabin furniture.
 * Planets unlock by the number of days you have checked in (in total, not in a row), so a missed day never costs anything.
 *
 * Earned coins are worked out from your history every time (so they follow your account between devices);
 * only purchases and small activity counters are stored. The pure functions are tested in tests/rewards_unit.js.
 */
'use strict';
(function (root) {
  const RULES = {
    welcome: 20,                 // starting gift, so a first item can be bought straight away
    checkin: 10,                 // per day with a check-in or an assessment
    streak7: 20,                 // each time a run of consecutive days reaches a multiple of 7
    assessment: 25,              // first assessment in each calendar week
    selftest: 5, selftestCap: 2, // per day
    insight: 3,                  // per day you mark the daily insight as reflected
    calm: 5, calmCap: 3,         // per day
    game: 2, gameCap: 5,         // per day
    iq: 20, iqEveryDays: 30
  };
  // Planets unlock after this many check-in days in total
  const PLANETS = [
    { id: 'launchpad', name: 'Launch Pad', hi: 'लॉन्च पैड', days: 0, about: 'Home base on Earth, where every journey starts.' },
    { id: 'mosslight', name: 'Mosslight', hi: 'मॉसलाइट', days: 3, about: 'A mossy forest world lit by glowing mushrooms and fireflies.', souvenir: 'Glow mushroom' },
    { id: 'tidewell', name: 'Tidewell', hi: 'टाइडवेल', days: 7, about: 'An ocean planet of warm seas and tiny islands.', souvenir: 'Singing seashell' },
    { id: 'embervale', name: 'Embervale', hi: 'एम्बरवेल', days: 14, about: 'Rose-gold dunes under two gentle suns.', souvenir: 'Ember crystal' },
    { id: 'glacia', name: 'Glacia', hi: 'ग्लेशिया', days: 21, about: 'A quiet ice world with soft blue light.', souvenir: 'Snow globe' },
    { id: 'nimbus', name: 'Nimbus', hi: 'निम्बस', days: 30, about: 'Floating islands in a sea of pink clouds.', souvenir: 'Cloud in a jar' },
    { id: 'lumen', name: 'Lumen', hi: 'ल्यूमेन', days: 45, about: 'Crystal valleys under dancing auroras.', souvenir: 'Aurora crystal' },
    { id: 'halcyon', name: 'Halcyon', hi: 'हैल्सियन', days: 60, about: 'Golden plains beneath a great ringed planet. The edge of the AMSA galaxy.', souvenir: 'Little orrery' }
  ];
  // slot: paint | nose | fins | window | flame | decal (rocket) · wall | floor | rug | ceiling (cabin). at = planet index that unlocks it.
  const CATALOG = {
    'paint-lavender': { slot: 'paint', name: 'Lavender paint', price: 0, at: 0 },
    'paint-sky': { slot: 'paint', name: 'Sky blue paint', price: 20, at: 0 },
    'paint-mint': { slot: 'paint', name: 'Mint paint', price: 20, at: 0 },
    'paint-sunny': { slot: 'paint', name: 'Sunshine paint', price: 25, at: 1 },
    'paint-coral': { slot: 'paint', name: 'Coral paint', price: 25, at: 2 },
    'paint-rose': { slot: 'paint', name: 'Rose paint', price: 30, at: 3 },
    'paint-midnight': { slot: 'paint', name: 'Midnight paint', price: 35, at: 4 },
    'paint-pearl': { slot: 'paint', name: 'Pearl paint', price: 40, at: 6 },
    'nose-classic': { slot: 'nose', name: 'Classic nose cone', price: 0, at: 0 },
    'nose-dome': { slot: 'nose', name: 'Dome with antenna', price: 30, at: 0 },
    'nose-star': { slot: 'nose', name: 'Star tip', price: 40, at: 2 },
    'nose-crystal': { slot: 'nose', name: 'Crystal nose', price: 50, at: 5 },
    'fins-classic': { slot: 'fins', name: 'Classic fins', price: 0, at: 0 },
    'fins-round': { slot: 'fins', name: 'Round fins', price: 30, at: 0 },
    'fins-swept': { slot: 'fins', name: 'Swept fins', price: 30, at: 1 },
    'fins-wings': { slot: 'fins', name: 'Glider wings', price: 50, at: 4 },
    'window-porthole': { slot: 'window', name: 'Porthole', price: 0, at: 0 },
    'window-twin': { slot: 'window', name: 'Twin portholes', price: 25, at: 0 },
    'window-visor': { slot: 'window', name: 'Wide visor', price: 40, at: 3 },
    'flame-classic': { slot: 'flame', name: 'Classic flame', price: 0, at: 0 },
    'flame-plasma': { slot: 'flame', name: 'Blue plasma', price: 40, at: 2 },
    'flame-rainbow': { slot: 'flame', name: 'Rainbow trail', price: 60, at: 5 },
    'flame-stardust': { slot: 'flame', name: 'Stardust', price: 70, at: 6 },
    'decal-none': { slot: 'decal', name: 'No decal', price: 0, at: 0 },
    'decal-stripes': { slot: 'decal', name: 'Racing stripes', price: 15, at: 0 },
    'decal-amsa': { slot: 'decal', name: 'AMSA badge', price: 15, at: 0 },
    'decal-stars': { slot: 'decal', name: 'Little stars', price: 20, at: 0 },
    'decal-heart': { slot: 'decal', name: 'Heart', price: 20, at: 1 },
    'decal-bolt': { slot: 'decal', name: 'Lightning bolt', price: 25, at: 3 },
    // cabin
    'poster': { slot: 'wall', name: 'Planet poster', price: 15, at: 0 },
    'clock': { slot: 'wall', name: 'Wall clock', price: 20, at: 0 },
    'shelf': { slot: 'wall', name: 'Wall shelf', price: 25, at: 0 },
    'painting': { slot: 'wall', name: 'Mountain painting', price: 20, at: 1 },
    'planter': { slot: 'wall', name: 'Flower box', price: 35, at: 2 },
    'plant': { slot: 'floor', name: 'Potted plant', price: 15, at: 0 },
    'table': { slot: 'floor', name: 'Tea table', price: 20, at: 0 },
    'lamp': { slot: 'floor', name: 'Floor lamp', price: 20, at: 0 },
    'beanbag': { slot: 'floor', name: 'Beanbag', price: 35, at: 0 },
    'bookshelf': { slot: 'floor', name: 'Bookshelf', price: 40, at: 1 },
    'fishtank': { slot: 'floor', name: 'Fish tank', price: 50, at: 2 },
    'cactus': { slot: 'floor', name: 'Cactus', price: 25, at: 3 },
    'guitar': { slot: 'floor', name: 'Guitar', price: 45, at: 3 },
    'telescope': { slot: 'floor', name: 'Telescope', price: 60, at: 4 },
    'sofa': { slot: 'floor', name: 'Cloud sofa', price: 60, at: 5 },
    'robot': { slot: 'floor', name: 'Robot pal', price: 80, at: 6 },
    'rug-round': { slot: 'rug', name: 'Round rug', price: 25, at: 0 },
    'rug-star': { slot: 'rug', name: 'Star rug', price: 35, at: 2 },
    'rug-rainbow': { slot: 'rug', name: 'Rainbow rug', price: 45, at: 5 },
    'lights': { slot: 'ceiling', name: 'String lights', price: 35, at: 1 },
    'mobile': { slot: 'ceiling', name: 'Planet mobile', price: 40, at: 4 }
  };
  const ROCKET_SLOTS = ['paint', 'nose', 'fins', 'window', 'flame', 'decal'];
  const CABIN_SLOTS = { wallL: 'wall', wallR: 'wall', floor1: 'floor', floor2: 'floor', floor3: 'floor', floor4: 'floor', floor5: 'floor', rug: 'rug', ceiling: 'ceiling' };
  const FREE = Object.keys(CATALOG).filter(k => CATALOG[k].price === 0);
  const DEFAULT_ROCKET = { paint: 'paint-lavender', nose: 'nose-classic', fins: 'fins-classic', window: 'window-porthole', flame: 'flame-classic', decal: 'decal-none' };

  /* ---------- pure helpers ---------- */
  const toUTC = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const dayDiff = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
  function weekKey(k) {   // ISO week, e.g. 2026-W51
    const d = new Date(toUTC(k)), day = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - day + 3);
    const y = d.getUTCFullYear(), first = new Date(Date.UTC(y, 0, 4));
    return y + '-W' + (1 + Math.round(((d - first) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7));
  }
  const uniq = a => [...new Set(a.filter(Boolean))].sort();

  // src: { checkins: [date], assessments: [date], selftests: [date], reflected: [date], activity: { date: { calm, game, iq } } }
  function journeyDays(src) { return uniq([...(src.checkins || []), ...(src.assessments || [])]).length; }
  function earned(src) {
    const lines = [];
    const add = (key, label, count, each) => { if (count > 0) lines.push({ key, label, count, coins: count * each }); };
    add('welcome', 'Welcome gift', 1, RULES.welcome);
    const days = uniq([...(src.checkins || []), ...(src.assessments || [])]);
    add('checkin', 'Days you checked in', days.length, RULES.checkin);
    let run = 0, prev = null, streaks = 0;
    for (const d of days) { run = prev && dayDiff(prev, d) === 1 ? run + 1 : 1; if (run % 7 === 0) streaks++; prev = d; }
    add('streak', '7-day streaks', streaks, RULES.streak7);
    add('assessment', 'Weekly assessments', uniq((src.assessments || []).map(weekKey)).length, RULES.assessment);
    const perDay = {}; (src.selftests || []).forEach(d => { perDay[d] = (perDay[d] || 0) + 1; });
    add('selftest', 'Self-tests', Object.values(perDay).reduce((s, n) => s + Math.min(n, RULES.selftestCap), 0), RULES.selftest);
    add('insight', 'Daily insights reflected on', uniq(src.reflected || []).length, RULES.insight);
    const act = src.activity || {};
    add('calm', 'Calm exercises', Object.values(act).reduce((s, a) => s + Math.min(a.calm || 0, RULES.calmCap), 0), RULES.calm);
    add('game', 'Mind games', Object.values(act).reduce((s, a) => s + Math.min(a.game || 0, RULES.gameCap), 0), RULES.game);
    let iq = 0, last = null;
    Object.keys(act).sort().forEach(d => { if (act[d].iq && (!last || dayDiff(last, d) >= RULES.iqEveryDays)) { iq++; last = d; } });
    add('iq', 'IQ tests', iq, RULES.iq);
    return { total: lines.reduce((s, l) => s + l.coins, 0), lines };
  }
  function spentOf(owned) { return Object.values(owned || {}).reduce((s, p) => s + (+p || 0), 0); }
  // furthest planet the person can reach, and how far the next one is
  function journey(days, visited) {
    let reach = 0; PLANETS.forEach((p, i) => { if (days >= p.days) reach = i; });
    const v = (visited || []).filter(i => i <= reach);
    const here = v.length ? Math.max(...v) : 0;
    const next = PLANETS[here + 1] || null;
    return { days, reach, here, canLaunch: reach > here, next: next ? { index: here + 1, ...next, left: Math.max(0, next.days - days) } : null };
  }
  function available(id, reach) { const c = CATALOG[id]; return !!c && c.at <= reach; }
  // today's earnings against the daily caps, for the "how to earn" list
  function today(src, day) {
    const a = (src.activity || {})[day] || {};
    const sel = (src.selftests || []).filter(d => d === day).length;
    return {
      checkin: (src.checkins || []).includes(day) || (src.assessments || []).includes(day),
      calm: Math.min(a.calm || 0, RULES.calmCap), game: Math.min(a.game || 0, RULES.gameCap), selftest: Math.min(sel, RULES.selftestCap),
      insight: (src.reflected || []).includes(day)
    };
  }
  const pure = { RULES, PLANETS, CATALOG, ROCKET_SLOTS, CABIN_SLOTS, FREE, DEFAULT_ROCKET, earned, journeyDays, journey, spentOf, available, today, weekKey, dayDiff };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  /* ---------- browser glue ---------- */
  const hi = () => typeof LANG !== 'undefined' && LANG === 'hi';
  function sources() {
    const all = (root.History && History.all()) || [];
    return {
      checkins: all.filter(e => e.kind === 'checkin').map(e => e.date),
      assessments: all.filter(e => e.kind === 'assessment').map(e => e.date),
      selftests: all.filter(e => e.kind === 'selftest' && e.test !== 'reasoning').map(e => e.date),   // the IQ test earns its own coins
      reflected: store.get('reflected', []),
      activity: store.get('activity', {})
    };
  }
  function space() {
    const s = store.get('space', null) || {};
    return { owned: s.owned || {}, rocket: Object.assign({}, DEFAULT_ROCKET, s.rocket), cabin: s.cabin || {}, visited: s.visited || [0], seenIntro: !!s.seenIntro, at: s.at };
  }
  function saveSpace(s) { store.set('space', s); }
  function owns(s, id) { return FREE.includes(id) || id in s.owned; }
  function state() {
    const src = sources(), e = earned(src), s = space(), days = journeyDays(src);
    return { src, earned: e, space: s, balance: Math.max(0, e.total - spentOf(s.owned)), days, journey: journey(days, s.visited) };
  }
  let lastEarned = null, lastLines = null;
  function coinSvg(n) { return root.SpaceArt ? SpaceArt.coin(n || 18) : '🪙'; }
  function paintChip(st) {
    const c = document.getElementById('coinCount'); if (c) c.textContent = st.balance;
    const chip = document.getElementById('coinChip'); if (chip) chip.title = (hi() ? 'AMSA सिक्के: ' : 'AMSA coins: ') + st.balance;
  }
  function pop(amount, label) {
    const el = document.createElement('div'); el.className = 'coin-pop';
    el.innerHTML = `${coinSvg(20)}<b>+${amount}</b><span>${label}</span>`;
    document.body.appendChild(el);
    const chip = document.getElementById('coinChip'); if (chip) { chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); }
    setTimeout(() => el.remove(), 2600);
  }
  // Recalculate after anything that can earn coins; shows "+10 Days you checked in" when the total goes up.
  function changed() {
    if (!root.History) return;
    const st = state();
    if (lastEarned != null && st.earned.total > lastEarned) {
      const before = Object.fromEntries((lastLines || []).map(l => [l.key, l.coins]));
      const gain = st.earned.lines.filter(l => l.coins > (before[l.key] || 0)).sort((a, b) => (b.coins - (before[b.key] || 0)) - (a.coins - (before[a.key] || 0)))[0];
      const label = gain ? (LABELS_HI[gain.key] && hi() ? LABELS_HI[gain.key] : gain.label) : '';
      pop(st.earned.total - lastEarned, label);
      if (st.journey.canLaunch && !root._launchHinted) { root._launchHinted = true; setTimeout(() => toast(hi() ? '🚀 आपका रॉकेट अगले ग्रह के लिए तैयार है! "मेरा रॉकेट" खोलें।' : '🚀 Your rocket is ready for the next planet! Open My Rocket.'), 2700); }
    }
    lastEarned = st.earned.total; lastLines = st.earned.lines;
    paintChip(st);
    if (root.Space && Space.visible()) Space.render();
    return st;
  }
  const LABELS_HI = { welcome: 'स्वागत उपहार', checkin: 'चेक-इन वाले दिन', streak: '7 दिन की स्ट्रीक', assessment: 'साप्ताहिक जाँच', selftest: 'सेल्फ़-टेस्ट', insight: 'आज का विचार', calm: 'शांति अभ्यास', game: 'माइंड गेम', iq: 'IQ टेस्ट' };
  // Log an activity that earns coins: 'calm' | 'game' | 'iq'
  function log(kind) {
    const a = store.get('activity', {}), d = dayKey();
    a[d] = a[d] || {}; a[d][kind] = (a[d][kind] || 0) + 1;
    const keys = Object.keys(a).sort(); while (keys.length > 400) delete a[keys.shift()];
    store.set('activity', a);
    return changed();
  }
  function buy(id) {
    const st = state(), c = CATALOG[id];
    if (!c || owns(st.space, id)) return { ok: true, already: true };
    if (!available(id, st.journey.here)) return { ok: false, why: 'locked' };   // items unlock when you land on their planet
    if (st.balance < c.price) return { ok: false, why: 'coins', need: c.price - st.balance };
    const s = st.space; s.owned[id] = c.price; saveSpace(s);
    changed();
    return { ok: true };
  }
  function equip(id) { const s = space(), c = CATALOG[id]; if (!c || !owns(s, id) || !ROCKET_SLOTS.includes(c.slot)) return false; s.rocket[c.slot] = id; saveSpace(s); return true; }
  function place(slot, id) {
    const s = space();
    if (id == null) delete s.cabin[slot];
    else {
      const c = CATALOG[id]; if (!c || !owns(s, id) || CABIN_SLOTS[slot] !== c.slot) return false;
      for (const k of Object.keys(s.cabin)) if (s.cabin[k] === id) delete s.cabin[k];   // one of each item
      s.cabin[slot] = id;
    }
    saveSpace(s); return true;
  }
  function land(index) {
    const st = state(); if (index > st.journey.reach) return false;
    const s = st.space; if (!s.visited.includes(index)) s.visited.push(index); s.visited.sort((a, b) => a - b); saveSpace(s);
    return true;
  }
  function markIntro() { const s = space(); s.seenIntro = true; saveSpace(s); }
  // after sign-in or a history reload: recount without celebrating coins that were already there
  function resync() { lastEarned = null; lastLines = null; return changed(); }
  root.Rewards = Object.assign({}, pure, { state, changed, resync, log, buy, equip, place, land, owns, space, markIntro, sources });
})(typeof window !== 'undefined' ? window : globalThis);

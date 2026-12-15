/* AMSA "My Rocket": spend AMSA coins on rocket parts and cabin furniture, and fly to a new planet as check-in days
 * add up. Coins and planets come from js/rewards.js; the drawings from js/space-art.js. */
'use strict';
(function (root) {
  const hi = () => typeof LANG !== 'undefined' && LANG === 'hi';
  const tr = (en, h) => (hi() && h ? h : en);
  const V = { tab: 'rocket', preview: null, slot: null };
  const SLOT_NAMES = { paint: ['Paint', 'रंग'], nose: ['Nose cone', 'नोक'], fins: ['Fins', 'पंख'], window: ['Window', 'खिड़की'], flame: ['Engine flame', 'इंजन की लौ'], decal: ['Decal', 'स्टिकर'] };
  const PLACE_NAMES = { wallL: ['Left wall', 'बाईं दीवार'], wallR: ['Right wall', 'दाईं दीवार'], floor1: ['Floor', 'फ़र्श'], floor2: ['Floor', 'फ़र्श'], floor3: ['Middle of the floor', 'फ़र्श के बीच'], floor4: ['Floor', 'फ़र्श'], floor5: ['Floor', 'फ़र्श'], rug: ['Rug', 'दरी'], ceiling: ['Ceiling', 'छत'] };
  const TYPE_NAMES = { wall: ['On the wall', 'दीवार पर'], floor: ['On the floor', 'फ़र्श पर'], rug: ['Rugs', 'दरियाँ'], ceiling: ['From the ceiling', 'छत से'] };
  const coin = n => SpaceArt.coin(n || 16);
  const el = id => document.getElementById(id);
  const planetName = p => tr(p.name, p.hi);

  function visible() { const s = el('spaceSection'); return !!s && s.style.display === 'block'; }
  function at(st) { const a = st.space.at; return a != null && st.space.visited.includes(a) && a <= st.journey.reach ? a : st.journey.here; }
  function cfgWithPreview(st) {
    const cfg = Object.assign({}, st.space.rocket);
    if (V.preview && Rewards.CATALOG[V.preview] && Rewards.ROCKET_SLOTS.includes(Rewards.CATALOG[V.preview].slot)) cfg[Rewards.CATALOG[V.preview].slot] = V.preview;
    return cfg;
  }

  function render() {
    if (!el('spPanel')) return;
    const st = Rewards.state();
    el('spBalance').textContent = st.balance;
    el('spJourney').innerHTML = journeyCard(st);
    document.querySelectorAll('#spTabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === V.tab));
    el('spPanel').innerHTML = V.tab === 'cabin' ? cabinPanel(st) : V.tab === 'map' ? mapPanel(st) : V.tab === 'shop' ? shopPanel(st) : V.tab === 'earn' ? earnPanel(st) : rocketPanel(st);
    el('spIntro').innerHTML = st.space.seenIntro ? '' : `<div class="sp-intro"><div class="sp-intro-art">${SpaceArt.rocket(st.space.rocket)}</div><div><h3>${tr('Welcome aboard! 🚀', 'स्वागत है! 🚀')}</h3>
      <p>${tr(`This rocket is yours. Every day you check in, take a calm break or play a mind game, you earn <b>AMSA coins</b>. Spend them on new parts and furniture, and the more days you check in, the further you can fly. Here are <b>${Rewards.RULES.welcome} coins</b> to start.`, `यह रॉकेट आपका है। हर दिन चेक-इन करने, शांति का छोटा अभ्यास करने या माइंड गेम खेलने पर आपको <b>AMSA सिक्के</b> मिलते हैं। इनसे नए पुर्ज़े और फ़र्नीचर खरीदें, और जितने ज़्यादा दिन चेक-इन करेंगे, उतना दूर उड़ सकेंगे। शुरुआत के लिए <b>${Rewards.RULES.welcome} सिक्के</b>।`)}</p>
      <button class="primary" onclick="Space.closeIntro()">${tr("Let's go", 'चलें')}</button></div></div>`;
  }
  function journeyCard(st) {
    const j = st.journey, here = Rewards.PLANETS[at(st)];
    const where = `<div class="sp-where">${SpaceArt.planetIcon(here.id, 46)}<div><small>${tr('Your rocket is on', 'आपका रॉकेट यहाँ है')}</small><b>${planetName(here)}</b></div></div>`;
    if (j.canLaunch) {
      const nx = Rewards.PLANETS[j.here + 1];
      return `${where}<div class="sp-launch-ready"><div><b>${tr('Ready for launch!', 'उड़ान के लिए तैयार!')}</b> ${tr(`You have checked in on ${j.days} days. Next stop: ${nx.name}.`, `आपने ${j.days} दिन चेक-इन किया है। अगला पड़ाव: ${nx.hi}।`)}</div><button class="primary" onclick="Space.launch()">🚀 ${tr('Launch to ' + nx.name, nx.hi + ' के लिए उड़ान')}</button></div>`;
    }
    if (!j.next) return `${where}<div class="sp-progress-text">${tr('You have explored the whole AMSA galaxy! 🌌 Keep checking in to keep earning coins.', 'आपने पूरी AMSA आकाशगंगा घूम ली! 🌌 सिक्के कमाते रहने के लिए चेक-इन करते रहें।')}</div>`;
    const from = Rewards.PLANETS[j.here].days, pct = Math.round(100 * (j.days - from) / Math.max(1, j.next.days - from));
    return `${where}<div class="sp-progress"><div class="sp-progress-text">${tr(`Day ${j.days} of your journey · <b>${j.next.left} more check-in day${j.next.left === 1 ? '' : 's'}</b> to reach ${j.next.name}`, `आपकी यात्रा का दिन ${j.days} · ${j.next.hi} तक पहुँचने के लिए <b>${j.next.left} और चेक-इन दिन</b>`)}</div>
      <div class="sp-bar"><i style="width:${pct}%"></i></div><small>${tr('Days count in total, not in a row, so a missed day never sets you back.', 'दिन कुल मिलाकर गिने जाते हैं, लगातार नहीं, इसलिए कोई दिन छूटने से कुछ नहीं खोता।')}</small></div>`;
  }

  /* ---------- rocket ---------- */
  function partThumb(slot, itemId, cfg) {
    if (slot === 'paint') { const p = SpaceArt.PAINTS[itemId]; return `<span class="swatch" style="background:linear-gradient(135deg,${p.light},${p.body} 55%,${p.shade});box-shadow:inset 0 0 0 4px ${p.trim}"></span>`; }
    return `<span class="thumb">${SpaceArt.rocket(Object.assign({}, cfg, { [slot]: itemId }), { flame: slot === 'flame' })}</span>`;
  }
  function chipState(st, itemId) {
    const c = Rewards.CATALOG[itemId], owned = Rewards.owns(st.space, itemId);
    const locked = !Rewards.available(itemId, st.journey.here);
    return { c, owned, locked, equipped: st.space.rocket[c.slot] === itemId };
  }
  function rocketPanel(st) {
    const cfg = cfgWithPreview(st), here = Rewards.PLANETS[at(st)];
    let buy = '';
    if (V.preview) {
      const s = chipState(st, V.preview);
      buy = `<div class="sp-buybar"><span>${tr('Previewing', 'देख रहे हैं:')} <b>${esc(s.c.name)}</b></span>${s.locked ? `<span class="sp-lock">🔒 ${tr('Unlocks on', 'खुलता है')} ${planetName(Rewards.PLANETS[s.c.at])}</span>` : `<button class="primary" onclick="Space.buy('${V.preview}')">${tr('Buy for', 'खरीदें')} ${coin()} ${s.c.price}</button>`}<button class="secondary" onclick="Space.cancelPreview()">${tr('Cancel', 'रद्द करें')}</button></div>`;
    }
    const rows = Rewards.ROCKET_SLOTS.map(slot => {
      const ids = Object.keys(Rewards.CATALOG).filter(k => Rewards.CATALOG[k].slot === slot);
      return `<div class="sp-slot"><h4>${tr(...SLOT_NAMES[slot])}</h4><div class="sp-chips">${ids.map(k => {
        const s = chipState(st, k);
        const tag = s.equipped ? '✓' : s.owned ? tr('Use', 'लगाएँ') : s.locked ? '🔒' : `${coin(13)} ${s.c.price}`;
        return `<button class="sp-chip${s.equipped ? ' on' : ''}${s.locked ? ' locked' : ''}${V.preview === k ? ' previewing' : ''}" onclick="Space.part('${k}')" title="${esc(s.c.name)}">${partThumb(slot, k, st.space.rocket)}<span class="nm">${esc(s.c.name)}</span><span class="tg">${tag}</span></button>`;
      }).join('')}</div></div>`;
    }).join('');
    return `<div class="sp-stage">${SpaceArt.sceneSvg(here.id, cfg)}</div>${buy}<div class="sp-parts">${rows}</div>`;
  }

  /* ---------- cabin ---------- */
  function cabinPanel(st) {
    const here = Rewards.PLANETS[at(st)];
    let picker = '';
    if (V.slot) {
      const type = Rewards.CABIN_SLOTS[V.slot], current = st.space.cabin[V.slot];
      const owned = Object.keys(Rewards.CATALOG).filter(k => Rewards.CATALOG[k].slot === type && Rewards.owns(st.space, k));
      picker = `<div class="sp-picker"><div class="sp-picker-head"><b>${tr(...PLACE_NAMES[V.slot])}</b><button class="drawer-close" onclick="Space.pickSlot(null)" aria-label="Close">✕</button></div>
        <div class="sp-items">${owned.map(k => `<button class="sp-item${current === k ? ' on' : ''}" onclick="Space.place('${V.slot}','${k}')">${SpaceArt.itemSvg(k, 60)}<span>${esc(Rewards.CATALOG[k].name)}</span></button>`).join('')}
        ${current ? `<button class="sp-item empty" onclick="Space.place('${V.slot}',null)"><span class="big">↺</span><span>${tr('Leave empty', 'खाली छोड़ें')}</span></button>` : ''}
        <button class="sp-item empty" onclick="Space.tab('shop')"><span class="big">🛒</span><span>${owned.length ? tr('Get more', 'और खरीदें') : tr('Nothing yet: visit the shop', 'अभी कुछ नहीं: दुकान पर जाएँ')}</span></button></div></div>`;
    }
    return `<div class="sp-cabin" onclick="Space.cabinClick(event)">${SpaceArt.cabin({ cabin: st.space.cabin, visited: st.space.visited }, { edit: true, here: here.id, shelfText: tr('souvenirs from your journey go here', 'आपकी यात्रा की यादगार चीज़ें यहाँ रखी जाएँगी') })}</div>${picker}
      <p class="sp-hint">${tr('Tap a + to place furniture you own. Souvenirs from each planet you visit appear on the shelf under the window.', 'अपना फ़र्नीचर रखने के लिए + पर टैप करें। हर ग्रह से मिली यादगार चीज़ें खिड़की के नीचे वाले शेल्फ़ पर दिखती हैं।')}</p>`;
  }

  /* ---------- star map ---------- */
  function mapPanel(st) {
    const j = st.journey, cur = at(st);
    return `<div class="sp-map">${Rewards.PLANETS.map((p, i) => {
      const visited = st.space.visited.includes(i), reachable = i <= j.reach;
      const status = i === cur ? `<span class="pill here">${tr('Your rocket is here', 'आपका रॉकेट यहाँ है')}</span>`
        : visited ? `<button class="secondary small" onclick="Space.flyTo(${i})">${tr('Fly here', 'यहाँ उड़ें')}</button>`
          : reachable && i === j.here + 1 ? `<button class="primary small" onclick="Space.launch()">🚀 ${tr('Launch', 'उड़ान')}</button>`
            : reachable ? `<span class="pill">${tr('Visit ' + Rewards.PLANETS[i - 1].name + ' first', 'पहले ' + Rewards.PLANETS[i - 1].hi + ' जाएँ')}</span>`
              : `<span class="pill lock">🔒 ${tr(`${p.days - j.days} more check-in day${p.days - j.days === 1 ? '' : 's'}`, `${p.days - j.days} और चेक-इन दिन`)}</span>`;
      return `<div class="sp-planet${visited ? ' visited' : ''}${i === cur ? ' current' : ''}">${SpaceArt.planetIcon(p.id, 64, !reachable)}<div class="sp-planet-txt"><b>${planetName(p)}</b><small>${p.days ? tr(`Day ${p.days}`, `दिन ${p.days}`) : tr('Start', 'शुरुआत')} · ${esc(p.about)}</small>${visited && p.souvenir ? `<small class="souv">${SpaceArt.souvenirSvg(p.id, 22)} ${tr('Souvenir', 'यादगार')}: ${esc(p.souvenir)}</small>` : ''}</div><div class="sp-planet-act">${status}</div></div>`;
    }).join('')}</div>`;
  }

  /* ---------- shop ---------- */
  function shopCard(st, k, thumb) {
    const s = chipState(st, k);
    const action = s.owned ? (Rewards.ROCKET_SLOTS.includes(s.c.slot) ? (s.equipped ? `<span class="pill">✓ ${tr('On your rocket', 'रॉकेट पर लगा')}</span>` : `<button class="secondary small" onclick="Space.equip('${k}')">${tr('Use', 'लगाएँ')}</button>`) : `<button class="secondary small" onclick="Space.placeFromShop('${k}')">${tr('Place it', 'रखें')}</button>`)
      : s.locked ? `<span class="pill lock">🔒 ${planetName(Rewards.PLANETS[s.c.at])}</span>`
        : `<button class="primary small" onclick="Space.buy('${k}')" ${st.balance < s.c.price ? 'data-short="1"' : ''}>${coin(14)} ${s.c.price}</button>`;
    return `<div class="sp-card${s.locked ? ' locked' : ''}${s.owned ? ' owned' : ''}"><div class="sp-card-art">${thumb}</div><b>${esc(s.c.name)}</b>${action}</div>`;
  }
  function shopPanel(st) {
    const groups = ['floor', 'wall', 'rug', 'ceiling'].map(type => {
      const ids = Object.keys(Rewards.CATALOG).filter(k => Rewards.CATALOG[k].slot === type);
      return `<h4 class="sp-shop-h">${tr(...TYPE_NAMES[type])}</h4><div class="sp-shop">${ids.map(k => shopCard(st, k, SpaceArt.itemSvg(k, 64))).join('')}</div>`;
    }).join('');
    const parts = Rewards.ROCKET_SLOTS.map(slot => Object.keys(Rewards.CATALOG).filter(k => Rewards.CATALOG[k].slot === slot && Rewards.CATALOG[k].price > 0)
      .map(k => shopCard(st, k, partThumb(slot, k, st.space.rocket))).join('')).join('');
    return `<p class="sp-hint">${tr('New items appear as you reach new planets.', 'नए ग्रहों पर पहुँचने पर नई चीज़ें खुलती हैं।')}</p>${groups}<h4 class="sp-shop-h">${tr('Rocket parts', 'रॉकेट के पुर्ज़े')}</h4><div class="sp-shop">${parts}</div>`;
  }

  /* ---------- earn ---------- */
  function earnPanel(st) {
    const R = Rewards.RULES, t = Rewards.today(st.src, dayKey());
    const row = (icon, en, h, coins, done, go) => `<div class="sp-earn${done ? ' done' : ''}"><span class="ic">${icon}</span><div><b>${tr(en, h)}</b><small>${coins}</small></div>${done ? '<span class="ok">✓</span>' : go ? `<button class="secondary small" onclick="${go}">${tr('Go', 'चलें')}</button>` : ''}</div>`;
    const c = n => `${coin(13)} ${n}`;
    return `<div class="sp-earn-list">
      ${row('📅', 'Daily check-in', 'रोज़ का चेक-इन', `${c(R.checkin)} ${tr('a day', 'हर दिन')} · ${tr('also moves your rocket towards the next planet', 'रॉकेट को अगले ग्रह की ओर भी ले जाता है')}`, t.checkin, "showSection('dashboard')")}
      ${row('🔥', '7-day streak bonus', '7 दिन की स्ट्रीक', `${c(R.streak7)} ${tr('each time a streak reaches 7, 14, 21… days', 'हर बार जब स्ट्रीक 7, 14, 21… दिन की हो')}`, false)}
      ${row('🧠', 'Weekly AMSA assessment', 'साप्ताहिक AMSA जाँच', `${c(R.assessment)} ${tr('for your first assessment each week', 'हर हफ़्ते की पहली जाँच पर')}`, false, 'showAssessmentIntro()')}
      ${row('🌿', 'Calm exercise', 'शांति अभ्यास', `${c(R.calm)} ${tr(`each, up to ${R.calmCap} a day`, `हर बार, दिन में ${R.calmCap} तक`)} · ${t.calm}/${R.calmCap} ${tr('today', 'आज')}`, t.calm >= R.calmCap, "showSection('calm')")}
      ${row('🎮', 'Mind game', 'माइंड गेम', `${c(R.game)} ${tr(`each, up to ${R.gameCap} a day`, `हर बार, दिन में ${R.gameCap} तक`)} · ${t.game}/${R.gameCap} ${tr('today', 'आज')}`, t.game >= R.gameCap, "showSection('games')")}
      ${row('🪞', 'Self-test', 'सेल्फ़-टेस्ट', `${c(R.selftest)} ${tr(`each, up to ${R.selftestCap} a day`, `हर बार, दिन में ${R.selftestCap} तक`)}`, t.selftest >= R.selftestCap, "showSection('tests')")}
      ${row('📖', 'Daily insight', 'आज का विचार', `${c(R.insight)} ${tr('when you mark it as reflected', 'जब आप “सोच लिया” दबाएँ')}`, t.insight, "showSection('insights')")}
      ${row('🧩', 'IQ test', 'IQ टेस्ट', `${c(R.iq)} ${tr(`once every ${R.iqEveryDays} days`, `हर ${R.iqEveryDays} दिन में एक बार`)}`, false, "showSection('iq')")}
    </div>
    <div class="sp-ledger"><h4>${tr('Coins earned so far', 'अब तक कमाए सिक्के')}</h4>${st.earned.lines.map(l => `<div><span>${esc(l.label)}${l.count > 1 ? ' × ' + l.count : ''}</span><b>${coin(13)} ${l.coins}</b></div>`).join('')}
      <div class="tot"><span>${tr('Spent on your rocket', 'रॉकेट पर खर्च')}</span><b>− ${st.earned.total - st.balance}</b></div><div class="tot"><span>${tr('Balance', 'बाकी')}</span><b>${coin(15)} ${st.balance}</b></div></div>
    <p class="small-legal">${tr('Coins reward looking after yourself. They never depend on your answers or scores, and there are no leaderboards: your journey is yours alone.', 'सिक्के अपना ख़याल रखने के लिए हैं। ये आपके जवाबों या स्कोर पर कभी निर्भर नहीं करते, और कोई लीडरबोर्ड नहीं है: आपकी यात्रा सिर्फ़ आपकी है।')}</p>`;
  }

  /* ---------- actions ---------- */
  function setTab(t) { V.tab = t; V.slot = null; if (t !== 'rocket') V.preview = null; render(); }
  function part(k) {
    const st = Rewards.state(), s = chipState(st, k);
    if (s.owned) { Rewards.equip(k); V.preview = null; render(); return; }
    V.preview = V.preview === k ? null : k; render();
  }
  function buy(k) {
    const r = Rewards.buy(k), c = Rewards.CATALOG[k];
    if (!r.ok) { toast(r.why === 'locked' ? tr('Reach the planet that unlocks it first.', 'पहले वह ग्रह खोलें।') : tr(`You need ${r.need} more coins. Check in, take a calm break or play a game to earn more.`, `आपको ${r.need} और सिक्के चाहिए। चेक-इन करें, शांति अभ्यास करें या गेम खेलें।`)); return; }
    if (Rewards.ROCKET_SLOTS.includes(c.slot)) Rewards.equip(k);
    else { const free = Object.keys(Rewards.CABIN_SLOTS).find(s => Rewards.CABIN_SLOTS[s] === c.slot && !Rewards.space().cabin[s]); if (free) Rewards.place(free, k); }
    V.preview = null; toast(tr(`${c.name}: yours! ✨`, `${c.name} अब आपका! ✨`)); render();
  }
  function placeFromShop(k) {
    const c = Rewards.CATALOG[k], cab = Rewards.space().cabin;
    V.tab = 'cabin'; V.slot = Object.keys(Rewards.CABIN_SLOTS).find(s => Rewards.CABIN_SLOTS[s] === c.slot && !cab[s]) || Object.keys(Rewards.CABIN_SLOTS).find(s => Rewards.CABIN_SLOTS[s] === c.slot);
    render(); el('spPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function cabinClick(ev) { const g = ev.target.closest && ev.target.closest('[data-slot]'); if (g) { V.slot = g.dataset.slot; render(); } }
  function place(slot, k) { Rewards.place(slot, k); V.slot = null; render(); }
  function flyTo(i) { const s = Rewards.space(); if (!s.visited.includes(i)) return; s.at = i; store.set('space', s); render(); }
  function closeIntro() { Rewards.markIntro(); render(); }

  // Launch animation: lift-off into space, then landing on the new planet with its souvenir
  function launch() {
    const st = Rewards.state(); if (!st.journey.canLaunch) return;
    const idx = st.journey.here + 1, p = Rewards.PLANETS[idx];
    const reduce = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ov = document.createElement('div'); ov.className = 'launch-overlay'; ov.setAttribute('role', 'dialog');
    ov.innerHTML = `<div class="lo-stars"></div><div class="lo-text">${tr('Launching to ' + p.name + '…', p.hi + ' के लिए उड़ान…')}</div><div class="lo-rocket">${SpaceArt.rocket(st.space.rocket, { flame: true })}</div>`;
    document.body.appendChild(ov);
    const land = () => {
      Rewards.land(idx); const s = Rewards.space(); s.at = idx; store.set('space', s);
      const unlocked = Object.keys(Rewards.CATALOG).filter(k => Rewards.CATALOG[k].at === idx);
      ov.innerHTML = `<div class="lo-scene">${SpaceArt.sceneSvg(p.id, Rewards.space().rocket, { fit: innerWidth < innerHeight ? 'xMidYMin meet' : 'xMidYMin slice' })}</div><div class="lo-card"><div class="lo-planet">${SpaceArt.planetIcon(p.id, 70)}</div><h2>${tr('Welcome to ' + p.name + '!', p.hi + ' में आपका स्वागत है!')}</h2><p>${esc(p.about)}</p>
        ${p.souvenir ? `<div class="lo-souv">${SpaceArt.souvenirSvg(p.id, 44)}<span>${tr('You found a souvenir', 'आपको एक यादगार मिली')}: <b>${esc(p.souvenir)}</b>. ${tr("It's on your cabin shelf.", 'यह आपके केबिन के शेल्फ़ पर है।')}</span></div>` : ''}
        ${unlocked.length ? `<p class="lo-new">${tr(`${unlocked.length} new item${unlocked.length === 1 ? '' : 's'} in the shop`, `दुकान में ${unlocked.length} नई चीज़ें`)}: ${unlocked.map(k => esc(Rewards.CATALOG[k].name)).join(', ')}</p>` : ''}
        <button class="primary" onclick="this.closest('.launch-overlay').remove();Space.tab('rocket')">${tr('Explore', 'घूमें')}</button></div>`;
      ov.classList.add('landed');
      render();
    };
    if (reduce) land(); else { requestAnimationFrame(() => ov.classList.add('go')); setTimeout(land, 2600); }
  }

  function show() { render(); }
  root.Space = { render, show, visible, tab: setTab, part, buy, equip: k => { Rewards.equip(k); render(); }, cancelPreview: () => { V.preview = null; render(); }, pickSlot: s => { V.slot = s; render(); }, cabinClick, place, placeFromShop, flyTo, launch, closeIntro };
})(window);

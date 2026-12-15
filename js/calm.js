/* AMSA Calm Corner: guided breathing, 5-4-3-2-1 grounding, progressive muscle relaxation, a body scan and calm
 * sounds generated in the browser (no audio files). Optional "how do you feel" before and after each exercise
 * shows people what actually helps them. Each finished exercise earns AMSA coins (js/rewards.js). */
'use strict';
(function (root) {
  const hi = () => typeof LANG !== 'undefined' && LANG === 'hi';
  const tr = (en, h) => (hi() && h ? h : en);
  const el = id => document.getElementById(id);
  const EX = {
    calm: { kind: 'breath', icon: '🌬️', name: 'Calm breathing', hi: 'शांत साँस', mins: 2, phases: [['in', 4], ['out', 6]],
      desc: 'In for 4, out for 6. A longer out-breath slows your heart and tells your body it is safe.', dhi: '4 तक साँस लें, 6 तक छोड़ें। लंबी साँस छोड़ने से दिल की धड़कन धीमी होती है और शरीर को सुरक्षित महसूस होता है।' },
    box: { kind: 'breath', icon: '🟪', name: 'Box breathing', hi: 'बॉक्स ब्रीदिंग', mins: 2, phases: [['in', 4], ['hold', 4], ['out', 4], ['hold', 4]],
      desc: 'In 4, hold 4, out 4, hold 4. Steady and focusing, good before an exam or a hard conversation.', dhi: '4 तक साँस लें, 4 रोकें, 4 छोड़ें, 4 रोकें। मन को स्थिर करती है, परीक्षा या मुश्किल बातचीत से पहले अच्छी है।' },
    b478: { kind: 'breath', icon: '🌙', name: '4-7-8 breathing', hi: '4-7-8 साँस', rounds: 4, phases: [['in', 4], ['hold', 7], ['out', 8]], caution: true,
      desc: 'In 4, hold 7, out 8. Deeply relaxing and good before sleep. Four rounds is plenty to start.', dhi: '4 तक साँस लें, 7 रोकें, 8 तक छोड़ें। गहरा आराम देती है, सोने से पहले अच्छी है। शुरुआत में चार राउंड काफ़ी हैं।' },
    sigh: { kind: 'breath', icon: '😮‍💨', name: 'Double sigh', hi: 'दोहरी आह', mins: 1, phases: [['in', 2.5], ['in2', 1], ['out', 6]],
      desc: 'Breathe in through the nose, sneak in a little more air, then let it all out slowly. A quick way to settle in a minute.', dhi: 'नाक से साँस लें, थोड़ी और हवा भरें, फिर धीरे-धीरे पूरी छोड़ दें। एक मिनट में शांत होने का तेज़ तरीका।' },
    ground: { kind: 'ground', icon: '🖐️', name: '5-4-3-2-1 grounding', hi: '5-4-3-2-1 ग्राउंडिंग', mins: 3,
      desc: 'Bring yourself back to the present by noticing what is around you. Helps with racing thoughts and panic.', dhi: 'अपने आस-पास की चीज़ों पर ध्यान देकर वर्तमान में लौटें। तेज़ दौड़ते विचारों और घबराहट में मदद करता है।' },
    pmr: { kind: 'guided', icon: '💪', name: 'Muscle relaxation', hi: 'मांसपेशियों को आराम', mins: 3,
      desc: 'Tense each muscle group for 5 seconds, then let it go. Releases tension you may not notice you are holding.', dhi: 'हर मांसपेशी समूह को 5 सेकंड कसें, फिर ढीला छोड़ें। वह तनाव निकलता है जिसका आपको पता भी नहीं चलता।' },
    scan: { kind: 'guided', icon: '🧘', name: 'Body scan', hi: 'बॉडी स्कैन', mins: 3,
      desc: 'Move your attention slowly through your body, noticing without judging. Calming and good for sleep.', dhi: 'धीरे-धीरे पूरे शरीर पर ध्यान ले जाएँ, बिना कुछ आँके। शांत करता है और नींद में मदद करता है।' },
    sounds: { kind: 'sounds', icon: '🌧️', name: 'Calm sounds', hi: 'शांत आवाज़ें', mins: 10,
      desc: 'Gentle rain, ocean waves or soft brown noise, made live in your browser. Good for focus, study or falling asleep.', dhi: 'हल्की बारिश, समुद्र की लहरें या धीमा ब्राउन नॉइज़, आपके ब्राउज़र में बनता है। पढ़ाई, ध्यान या नींद के लिए अच्छा।' }
  };
  const PHASE = { in: ['Breathe in', 'साँस लें'], in2: ['A little more', 'थोड़ा और'], hold: ['Hold', 'रोकें'], out: ['Breathe out', 'साँस छोड़ें'] };
  const GROUND = [
    [5, 'things you can <b>see</b>', 'चीज़ें जो आप <b>देख</b> सकते हैं', 'Look around slowly. Name each one, out loud or in your head.', 'धीरे से चारों ओर देखें। हर चीज़ का नाम लें, ज़ोर से या मन में।'],
    [4, 'things you can <b>feel</b>', 'चीज़ें जो आप <b>महसूस</b> कर सकते हैं', 'Your feet on the floor, the chair under you, the air on your skin, your clothes.', 'ज़मीन पर पैर, नीचे कुर्सी, त्वचा पर हवा, आपके कपड़े।'],
    [3, 'things you can <b>hear</b>', 'चीज़ें जो आप <b>सुन</b> सकते हैं', 'Near and far: a fan, traffic, birds, your own breathing.', 'पास और दूर: पंखा, गाड़ियाँ, चिड़ियाँ, आपकी अपनी साँस।'],
    [2, 'things you can <b>smell</b>', 'चीज़ें जो आप <b>सूँघ</b> सकते हैं', 'If nothing comes, think of two smells you like.', 'अगर कुछ न लगे, तो दो पसंदीदा खुशबुओं के बारे में सोचें।'],
    [1, 'thing you can <b>taste</b>', 'चीज़ जिसका आप <b>स्वाद</b> ले सकते हैं', 'Or one thing you are grateful for right now.', 'या एक चीज़ जिसके लिए आप अभी आभारी हैं।']
  ];
  const PMR = [
    ['Hands', 'हाथ', 'Make tight fists.', 'कसकर मुट्ठी बाँधें।'],
    ['Arms', 'बाँहें', 'Bend your elbows and tense your upper arms.', 'कोहनियाँ मोड़ें और ऊपर की बाँहें कसें।'],
    ['Shoulders', 'कंधे', 'Lift your shoulders up towards your ears.', 'कंधों को कानों की ओर ऊपर उठाएँ।'],
    ['Face', 'चेहरा', 'Scrunch up your eyes, nose and forehead.', 'आँखें, नाक और माथा सिकोड़ें।'],
    ['Back and chest', 'पीठ और छाती', 'Gently squeeze your shoulder blades together.', 'धीरे से कंधे की हड्डियों को पीछे की ओर मिलाएँ।'],
    ['Stomach', 'पेट', 'Tighten your stomach muscles.', 'पेट की मांसपेशियाँ कसें।'],
    ['Legs', 'टाँगें', 'Press your knees together and tense your thighs.', 'घुटनों को आपस में दबाएँ और जाँघें कसें।'],
    ['Feet', 'पैर', 'Curl your toes downwards.', 'पैर की उँगलियाँ नीचे की ओर मोड़ें।']
  ];
  const SCAN = [
    ['Close your eyes if that feels okay, and notice your breathing. No need to change it.', 'अगर ठीक लगे तो आँखें बंद करें और अपनी साँस पर ध्यान दें। उसे बदलने की ज़रूरत नहीं।'],
    ['Bring your attention to your feet. Notice any warmth, coolness or pressure.', 'अपना ध्यान पैरों पर लाएँ। गर्मी, ठंडक या दबाव को महसूस करें।'],
    ['Move up to your legs and knees. Let them feel heavy and relaxed.', 'अब टाँगों और घुटनों पर आएँ। उन्हें भारी और ढीला होने दें।'],
    ['Notice your hips and lower back. If there is tension, breathe into it.', 'कूल्हों और कमर के निचले हिस्से पर ध्यान दें। तनाव हो तो उसमें साँस भरें।'],
    ['Feel your stomach and chest rise and fall with each breath.', 'हर साँस के साथ पेट और छाती का उठना-गिरना महसूस करें।'],
    ['Notice your hands and arms. Let your fingers soften.', 'हाथों और बाँहों पर ध्यान दें। उँगलियों को ढीला छोड़ दें।'],
    ['Bring attention to your shoulders and neck. Let your shoulders drop.', 'कंधों और गर्दन पर ध्यान लाएँ। कंधों को नीचे गिरने दें।'],
    ['Relax your face: your jaw, your eyes, your forehead.', 'चेहरे को ढीला छोड़ें: जबड़ा, आँखें, माथा।'],
    ['Now feel your whole body at once, breathing, resting, here.', 'अब पूरे शरीर को एक साथ महसूस करें, साँस लेता हुआ, आराम करता हुआ, यहीं।']
  ];
  const FEEL = [['😣', 'Very tense', 'बहुत तनाव'], ['😟', 'Tense', 'तनाव'], ['😐', 'Okay', 'ठीक'], ['🙂', 'Calm', 'शांत'], ['😌', 'Very calm', 'बहुत शांत']];
  const C = { id: null, pre: null, run: null, audio: null, opts: { voice: true, tone: true, buzz: true }, started: 0 };

  /* ---------- section ---------- */
  function render() {
    if (!el('calmGrid')) return;
    el('calmGrid').innerHTML = Object.entries(EX).map(([k, e]) => `<article class="calm-card" onclick="Calm.open('${k}')"><div class="calm-ic">${e.icon}</div><div><h3>${tr(e.name, e.hi)}</h3><p>${tr(e.desc, e.dhi)}</p>
      <span class="meta">${e.rounds ? tr(`${e.rounds} rounds · ~1 min`, `${e.rounds} राउंड · ~1 मिनट`) : tr(`~${e.mins} min`, `~${e.mins} मिनट`)}</span></div></article>`).join('');
    const log = store.get('calmLog', []), rated = log.filter(l => l.pre && l.post).slice(-20);
    el('calmLog').innerHTML = log.length ? `<h3>${tr('Your calm log', 'आपका शांति लॉग')}</h3>
      <p>${tr(`${log.length} session${log.length === 1 ? '' : 's'} so far.`, `अब तक ${log.length} सत्र।`)} ${rated.length >= 2 ? tr(`In your last ${rated.length} rated sessions you felt calmer afterwards ${rated.filter(l => l.post > l.pre).length} times (average ${avg(rated.map(l => l.pre))} → ${avg(rated.map(l => l.post))} out of 5).`, `पिछले ${rated.length} सत्रों में ${rated.filter(l => l.post > l.pre).length} बार आप बाद में ज़्यादा शांत थे (औसत ${avg(rated.map(l => l.pre))} → ${avg(rated.map(l => l.post))}, 5 में से)।`) : tr('Rate how you feel before and after to see what helps you most.', 'पहले और बाद में अपनी स्थिति बताएँ, ताकि पता चले कि आपको सबसे ज़्यादा क्या मदद करता है।')}</p>
      ${best(log)}` : `<h3>${tr('Your calm log', 'आपका शांति लॉग')}</h3><p>${tr('Your sessions will appear here.', 'आपके सत्र यहाँ दिखेंगे।')}</p>`;
  }
  const avg = a => (a.reduce((s, v) => s + v, 0) / a.length).toFixed(1);
  function best(log) {
    const by = {}; log.filter(l => l.pre && l.post).forEach(l => { (by[l.k] = by[l.k] || []).push(l.post - l.pre); });
    const top = Object.entries(by).filter(([, d]) => d.length >= 2).map(([k, d]) => [k, d.reduce((s, v) => s + v, 0) / d.length]).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] > 0 && EX[top[0]] ? `<p class="calm-best">💡 ${tr(`What seems to help you most: <b>${EX[top[0]].name}</b>.`, `आपको सबसे ज़्यादा मदद करता दिखता है: <b>${EX[top[0]].hi}</b>।`)}</p>` : '';
  }

  /* ---------- modal ---------- */
  function open(k) {
    stop(); C.id = k; C.pre = null; Object.assign(C.opts, store.get('calmOpts', {}));
    const e = EX[k];
    el('calmTitle').textContent = tr(e.name, e.hi);
    el('calmModal').classList.add('show');
    if (e.kind === 'sounds') return soundsView();
    feelView(tr('Before you start: how do you feel right now?', 'शुरू करने से पहले: आप अभी कैसा महसूस कर रहे हैं?'), v => { C.pre = v; setupView(); }, () => setupView());
  }
  function close() { stop(); el('calmModal').classList.remove('show'); render(); }
  function body(html) { el('calmBody').innerHTML = html; }
  function feelView(q, done, skip) {
    body(`<p class="calm-q">${q}</p><div class="feel-row">${FEEL.map(([e, en, h], i) => `<button class="feel-btn" data-v="${i + 1}"><span>${e}</span><small>${tr(en, h)}</small></button>`).join('')}</div>
      <div class="test-footer"><span></span><button class="linkish" id="feelSkip">${tr('Skip', 'छोड़ें')}</button></div>`);
    el('calmBody').querySelectorAll('.feel-btn').forEach(b => b.onclick = () => done(+b.dataset.v));
    el('feelSkip').onclick = skip;
  }
  function toggles() {
    const t = (k, en, h) => `<label class="calm-toggle"><input type="checkbox" ${C.opts[k] ? 'checked' : ''} onchange="Calm.opt('${k}',this.checked)"> ${tr(en, h)}</label>`;
    return `<div class="calm-toggles">${t('voice', 'Voice guide', 'आवाज़ से निर्देश')}${t('tone', 'Soft tone', 'हल्की धुन')}${'vibrate' in navigator ? t('buzz', 'Vibrate', 'वाइब्रेट') : ''}</div>`;
  }
  function setupView() {
    const e = EX[C.id];
    if (e.kind === 'breath') {
      const mins = e.rounds ? null : (store.get('calmMins', {})[C.id] || e.mins);
      body(`<p class="calm-desc">${tr(e.desc, e.dhi)}</p>
        ${e.rounds ? '' : `<div class="calm-mins">${[1, 2, 3, 5].map(m => `<button class="chip${m === mins ? ' on' : ''}" onclick="Calm.mins(${m})">${m} ${tr('min', 'मिनट')}</button>`).join('')}</div>`}
        ${toggles()}${e.caution ? `<p class="calm-caution">${tr('If you feel light-headed, stop and breathe normally. Skip the hold if you have a heart or lung condition or are pregnant.', 'अगर चक्कर जैसा लगे तो रुकें और सामान्य साँस लें। दिल या फेफड़ों की बीमारी हो या गर्भावस्था हो तो साँस रोकने वाला हिस्सा छोड़ दें।')}</p>` : ''}
        <div class="test-footer"><span></span><button class="primary" onclick="Calm.start()">${tr('Start', 'शुरू करें')}</button></div>`);
    } else if (e.kind === 'ground') {
      body(`<p class="calm-desc">${tr(e.desc, e.dhi)}</p>${toggles()}<div class="test-footer"><span></span><button class="primary" onclick="Calm.start()">${tr('Start', 'शुरू करें')}</button></div>`);
    } else {
      body(`<p class="calm-desc">${tr(e.desc, e.dhi)}</p>${C.id === 'pmr' ? `<p class="calm-caution">${tr('Tense gently, never to the point of pain, and skip any part of your body that is injured.', 'हल्के से कसें, दर्द होने तक कभी नहीं, और शरीर का कोई हिस्सा घायल हो तो उसे छोड़ दें।')}</p>` : ''}${toggles()}
        <div class="test-footer"><span></span><button class="primary" onclick="Calm.start()">${tr('Start', 'शुरू करें')}</button></div>`);
    }
  }

  /* ---------- cues: voice, tone, vibration ---------- */
  function say(t) {
    if (!C.opts.voice || !('speechSynthesis' in root)) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.replace(/<[^>]+>/g, '')); u.lang = hi() ? 'hi-IN' : 'en-IN'; u.rate = 0.88; u.pitch = 1; u.volume = 0.85; speechSynthesis.speak(u); } catch (e) { }
  }
  function ctx() {
    if (!C.audio) { try { C.audio = new (root.AudioContext || root.webkitAudioContext)(); } catch (e) { C.audio = null; } }
    if (C.audio && C.audio.state === 'suspended') C.audio.resume();
    return C.audio;
  }
  function tone(kind, secs) {
    if (!C.opts.tone) return;
    const a = ctx(); if (!a) return;
    if (!C.toneNode) {
      const g = a.createGain(); g.gain.value = 0; g.connect(a.destination);
      const o1 = a.createOscillator(), o2 = a.createOscillator(); o1.type = o2.type = 'sine'; o1.frequency.value = 196; o2.frequency.value = 294;
      const g2 = a.createGain(); g2.gain.value = 0.5; o1.connect(g); o2.connect(g2); g2.connect(g); o1.start(); o2.start();
      C.toneNode = { g, o1, o2 };
    }
    const { g, o1, o2 } = C.toneNode, t = a.currentTime;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
    if (kind === 'in' || kind === 'in2') { g.gain.linearRampToValueAtTime(0.07, t + secs); o1.frequency.linearRampToValueAtTime(220, t + secs); o2.frequency.linearRampToValueAtTime(330, t + secs); }
    else if (kind === 'out') { g.gain.linearRampToValueAtTime(0.0001, t + secs); o1.frequency.linearRampToValueAtTime(196, t + secs); o2.frequency.linearRampToValueAtTime(294, t + secs); }
  }
  function buzz(p) { if (C.opts.buzz && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { } }

  /* ---------- breathing ---------- */
  function startBreath() {
    const e = EX[C.id], cycle = e.phases.reduce((s, p) => s + p[1], 0);
    const total = e.rounds ? e.rounds * cycle : (store.get('calmMins', {})[C.id] || e.mins) * 60;
    const rounds = Math.max(1, Math.round(total / cycle)), dur = rounds * cycle;
    body(`<div class="breath-wrap"><div class="breath-orb" id="orb"><div class="breath-core"><b id="breathLabel"></b><span id="breathCount"></span></div></div>
      <div class="breath-meta"><span id="breathRound"></span><span id="breathLeft"></span></div><div class="test-progress"><div id="breathBar"></div></div>
      <div class="test-footer"><span></span><button class="secondary" onclick="Calm.finish(true)">${tr('Stop', 'रोकें')}</button></div></div>`);
    const orb = el('orb'); let last = -1;
    C.started = performance.now();
    const loop = () => {
      if (!C.run) return;
      const t = (performance.now() - C.started) / 1000;
      if (t >= dur) return finish(false);
      const r = Math.floor(t / cycle); let x = t - r * cycle, i = 0;
      while (x >= e.phases[i][1]) { x -= e.phases[i][1]; i++; }
      const [k, s] = e.phases[i], idx = r * 10 + i;
      if (idx !== last) {
        last = idx;
        el('breathLabel').textContent = tr(...PHASE[k]);
        orb.style.transition = `transform ${s}s ${k === 'hold' ? 'linear' : 'ease-in-out'}`;
        orb.style.transform = k === 'in' ? 'scale(1)' : k === 'in2' ? 'scale(1.08)' : k === 'out' ? 'scale(.58)' : orb.style.transform;
        orb.dataset.phase = k;
        say(tr(...PHASE[k])); tone(k, s); buzz(k === 'out' ? [20, 60, 20] : k === 'hold' ? 10 : 35);
      }
      el('breathCount').textContent = Math.ceil(s - x);
      el('breathRound').textContent = tr(`Round ${r + 1} of ${rounds}`, `राउंड ${r + 1} / ${rounds}`);
      const left = Math.ceil(dur - t); el('breathLeft').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      el('breathBar').style.width = (100 * t / dur) + '%';
      C.run = requestAnimationFrame(loop);
    };
    orb.style.transform = 'scale(.58)';
    C.run = requestAnimationFrame(loop);
  }

  /* ---------- grounding ---------- */
  function startGround() {
    C.started = performance.now(); C.run = 1;
    const step = i => {
      if (!C.run) return;
      if (i >= GROUND.length) return finish(false);
      const [n, en, h, hint, hint2] = GROUND[i];
      body(`<div class="ground"><div class="ground-n">${n}</div><p class="ground-q">${tr(`Notice ${n} ${en}`, `${n} ${h} पर ध्यान दें`)}</p><p class="ground-hint">${tr(hint, hint2)}</p>
        <div class="ground-dots">${Array.from({ length: n }, (_, j) => `<button class="gdot" aria-label="${j + 1}">${j + 1}</button>`).join('')}</div>
        <p class="sp-hint">${tr('Tap a circle as you notice each one.', 'हर चीज़ पर ध्यान देते समय एक गोला टैप करें।')}</p>
        <div class="test-footer"><button class="secondary" onclick="Calm.finish(true)">${tr('Stop', 'रोकें')}</button><button class="linkish" id="gNext">${tr('Next →', 'आगे →')}</button></div></div>`);
      say(tr(`Notice ${n} ${en}. ${hint}`, `${n} ${h} पर ध्यान दें। ${hint2}`));
      let c = 0;
      el('calmBody').querySelectorAll('.gdot').forEach(b => b.onclick = () => { if (b.classList.contains('on')) return; b.classList.add('on'); buzz(20); if (++c === n) setTimeout(() => step(i + 1), 700); });
      el('gNext').onclick = () => step(i + 1);
    };
    step(0);
  }

  /* ---------- guided (muscle relaxation, body scan) ---------- */
  function startGuided() {
    const steps = [];
    if (C.id === 'pmr') {
      steps.push([tr('Sit or lie comfortably. We will tense each part of your body for 5 seconds, then let it go for 10.', 'आराम से बैठें या लेटें। हम शरीर के हर हिस्से को 5 सेकंड कसेंगे, फिर 10 सेकंड के लिए ढीला छोड़ेंगे।'), 8, 'intro']);
      PMR.forEach(([n, nh, t, th]) => { steps.push([`<b>${tr(n, nh)}:</b> ${tr(t, th)}`, 5, 'tense']); steps.push([tr(`Let go… notice how your ${n.toLowerCase()} feel now.`, `ढीला छोड़ें… महसूस करें कि अब ${nh} कैसा लग रहा है।`), 10, 'release']); });
      steps.push([tr('Take one slow breath and notice how your whole body feels.', 'एक धीमी साँस लें और महसूस करें कि पूरा शरीर कैसा लग रहा है।'), 10, 'end']);
    } else SCAN.forEach(([en, h], i) => steps.push([tr(en, h), i === 0 ? 14 : 18, 'scan']));
    const dur = steps.reduce((s, x) => s + x[1], 0);
    body(`<div class="guided"><div class="guided-ring" id="gRing"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="bg"/><circle cx="60" cy="60" r="52" class="fg" id="gArc"/></svg><span id="gCount"></span></div>
      <p class="guided-text" id="gText"></p><div class="test-progress"><div id="gBar"></div></div>
      <div class="test-footer"><span></span><button class="secondary" onclick="Calm.finish(true)">${tr('Stop', 'रोकें')}</button></div></div>`);
    C.started = performance.now(); let last = -1;
    const L = 2 * Math.PI * 52;
    const loop = () => {
      if (!C.run) return;
      const t = (performance.now() - C.started) / 1000; if (t >= dur) return finish(false);
      let x = t, i = 0; while (x >= steps[i][1]) { x -= steps[i][1]; i++; }
      const [text, s, kind] = steps[i];
      if (i !== last) { last = i; el('gText').innerHTML = text; el('gRing').dataset.kind = kind; say(text); buzz(kind === 'tense' ? 40 : kind === 'release' ? [20, 60, 20] : 0); }
      el('gCount').textContent = Math.ceil(s - x);
      el('gArc').style.strokeDasharray = `${L * (1 - x / s)} ${L}`;
      el('gBar').style.width = (100 * t / dur) + '%';
      C.run = requestAnimationFrame(loop);
    };
    C.run = requestAnimationFrame(loop);
  }

  /* ---------- calm sounds (generated with Web Audio) ---------- */
  function noiseBuffer(a, secs) {
    const n = Math.floor(a.sampleRate * secs), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;   // white noise loops without a seam; filters shape it
    return b;
  }
  function soundsView() {
    const vol = store.get('calmVol', 0.6);
    body(`<p class="calm-desc">${tr(EX.sounds.desc, EX.sounds.dhi)}</p>
      <div class="sound-row">${[['rain', '🌧️', 'Rain', 'बारिश'], ['ocean', '🌊', 'Ocean', 'समुद्र'], ['brown', '🌫️', 'Soft noise', 'धीमा शोर']].map(([k, i, en, h]) => `<button class="sound-btn" data-k="${k}" onclick="Calm.sound('${k}')"><span>${i}</span>${tr(en, h)}</button>`).join('')}</div>
      <label class="calm-vol">${tr('Volume', 'आवाज़')} <input type="range" min="0" max="1" step="0.05" value="${vol}" oninput="Calm.volume(this.value)"></label>
      <div class="calm-mins">${[5, 10, 20, 30].map(m => `<button class="chip${m === 10 ? ' on' : ''}" onclick="Calm.timer(${m}, this)">${m} ${tr('min', 'मिनट')}</button>`).join('')}</div>
      <p class="sp-hint" id="soundLeft">${tr('Choose a sound to start.', 'शुरू करने के लिए एक आवाज़ चुनें।')}</p>
      <div class="test-footer"><span></span><button class="secondary" onclick="Calm.close()">${tr('Stop and close', 'रोकें और बंद करें')}</button></div>`);
    C.soundMins = 10;
  }
  function stopSound() { if (C.snd) { try { C.snd.nodes.forEach(n => { try { n.stop ? n.stop() : null; } catch (e) { } try { n.disconnect(); } catch (e) { } }); } catch (e) { } clearInterval(C.snd.timer); clearTimeout(C.snd.drops); C.snd = null; } }
  function sound(kind) {
    stopSound();
    const a = ctx(); if (!a) { toast(tr('Sound is not available in this browser.', 'इस ब्राउज़र में आवाज़ उपलब्ध नहीं है।')); return; }
    const master = a.createGain(); master.gain.value = 0; master.connect(a.destination);
    master.gain.linearRampToValueAtTime(store.get('calmVol', 0.6), a.currentTime + 2);
    const src = a.createBufferSource(); src.buffer = noiseBuffer(a, 4); src.loop = true;
    const nodes = [src, master];
    if (kind === 'brown') {
      const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.3;
      const g = a.createGain(); g.gain.value = 1.6; src.connect(lp); lp.connect(g); g.connect(master); nodes.push(lp, g);
    } else if (kind === 'ocean') {
      const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 0.4;
      const swell = a.createGain(); swell.gain.value = 0.55;
      const lfo = a.createOscillator(); lfo.frequency.value = 0.09; const depth = a.createGain(); depth.gain.value = 0.45; lfo.connect(depth); depth.connect(swell.gain);
      const lfo2 = a.createOscillator(); lfo2.frequency.value = 0.09; const fdepth = a.createGain(); fdepth.gain.value = 350; lfo2.connect(fdepth); fdepth.connect(lp.frequency);
      src.connect(lp); lp.connect(swell); swell.connect(master); lfo.start(); lfo2.start(); nodes.push(lp, swell, lfo, depth, lfo2, fdepth);
    } else {   // rain: soft hiss plus random droplets
      const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
      const g = a.createGain(); g.gain.value = 0.35; src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(master); nodes.push(hp, lp, g);
      const drop = () => {
        if (!C.snd) return;
        const t = a.currentTime, b = a.createBufferSource(); b.buffer = C.snd.dropBuf;
        const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800 + Math.random() * 3500; bp.Q.value = 6;
        const eg = a.createGain(); eg.gain.setValueAtTime(0.0001, t); eg.gain.exponentialRampToValueAtTime(0.25 + Math.random() * 0.3, t + 0.005); eg.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        b.connect(bp); bp.connect(eg); eg.connect(master); b.start(t); b.stop(t + 0.08);
        C.snd.drops = setTimeout(drop, 30 + Math.random() * 160);
      };
      C.snd = { nodes, dropBuf: noiseBuffer(a, 0.1) }; src.start(); drop();
    }
    if (kind !== 'rain') { src.start(); C.snd = { nodes }; }
    C.snd.master = master; C.snd.kind = kind; C.snd.end = Date.now() + C.soundMins * 60000; C.snd.began = Date.now();
    el('calmBody').querySelectorAll('.sound-btn').forEach(b => b.classList.toggle('on', b.dataset.k === kind));
    C.snd.timer = setInterval(() => {
      const left = Math.max(0, Math.round((C.snd.end - Date.now()) / 1000));
      if (el('soundLeft')) el('soundLeft').textContent = tr(`Playing · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`, `चल रहा है · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} बाकी`);
      if (!C.snd.logged && Date.now() - C.snd.began >= 5 * 60000) { C.snd.logged = true; logSession('sounds', null, null, 300); }
      if (left <= 0) { const m = C.snd.master; m.gain.linearRampToValueAtTime(0, a.currentTime + 3); setTimeout(stopSound, 3200); }
    }, 1000);
  }

  /* ---------- run / finish ---------- */
  function start() {
    const e = EX[C.id]; ctx();
    C.run = 1;
    if (e.kind === 'breath') startBreath(); else if (e.kind === 'ground') startGround(); else startGuided();
  }
  function stop() {
    if (typeof C.run === 'number' && C.run > 1) cancelAnimationFrame(C.run);
    C.run = null;
    try { if ('speechSynthesis' in root) speechSynthesis.cancel(); } catch (e) { }
    if (C.toneNode) { try { C.toneNode.o1.stop(); C.toneNode.o2.stop(); C.toneNode.g.disconnect(); } catch (e) { } C.toneNode = null; }
    stopSound();
  }
  function logSession(k, pre, post, secs) {
    const log = store.get('calmLog', []); log.push({ d: dayKey(), k, pre, post, s: Math.round(secs) });
    while (log.length > 120) log.shift(); store.set('calmLog', log);
    if (root.Rewards) Rewards.log('calm');
  }
  function finish(stopped) {
    const secs = (performance.now() - C.started) / 1000;
    stop();
    const counts = !stopped || secs >= 60;
    if (!counts) { setupView(); return; }
    feelView(tr('And now? How do you feel?', 'और अब? आप कैसा महसूस कर रहे हैं?'), v => done(v, secs), () => done(null, secs));
  }
  function done(post, secs) {
    logSession(C.id, C.pre, post, secs);
    const better = C.pre && post ? post - C.pre : null;
    body(`<div class="calm-done"><div class="calm-done-ic">${better > 0 ? '🌿' : '💜'}</div><h3>${better > 0 ? tr('You feel a little calmer.', 'आप थोड़ा शांत महसूस कर रहे हैं।') : tr('Well done for taking this time for yourself.', 'अपने लिए यह समय निकालने के लिए शाबाश।')}</h3>
      ${C.pre && post ? `<p>${FEEL[C.pre - 1][0]} ${tr(FEEL[C.pre - 1][1], FEEL[C.pre - 1][2])} → ${FEEL[post - 1][0]} ${tr(FEEL[post - 1][1], FEEL[post - 1][2])}</p>` : ''}
      ${post && post <= 2 ? `<p class="calm-caution">${tr('Still feeling tense? Try another exercise, talk to Amy, or reach out to someone you trust. If you feel unsafe, use “Get help now”.', 'अब भी तनाव है? कोई और अभ्यास आज़माएँ, Amy से बात करें, या किसी भरोसेमंद व्यक्ति से बात करें। अगर आप सुरक्षित महसूस नहीं कर रहे, तो “अभी मदद लें” दबाएँ।')}</p>` : ''}
      <div class="test-footer"><button class="secondary" onclick="Calm.open('${C.id}')">↻ ${tr('Again', 'फिर से')}</button><button class="primary" onclick="Calm.close()">${tr('Done', 'हो गया')}</button></div></div>`);
  }

  root.Calm = {
    render, open, close, start, finish: s => finish(s), sound, volume: v => { store.setLocal('calmVol', +v); if (C.snd && C.audio) C.snd.master.gain.setTargetAtTime(+v, C.audio.currentTime, 0.1); },
    timer: (m, b) => { C.soundMins = m; b.parentElement.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); if (C.snd) C.snd.end = C.snd.began + m * 60000; },
    mins: m => { const s = store.get('calmMins', {}); s[C.id] = m; store.setLocal('calmMins', s); setupView(); },
    opt: (k, v) => { C.opts[k] = v; store.setLocal('calmOpts', C.opts); }, EX
  };
})(window);

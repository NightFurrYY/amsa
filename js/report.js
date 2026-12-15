/* AMSA clinician report (PDF, generated on the device with jsPDF).
 *   downloadAssessmentReport(entryId?)  one assessment, for a psychiatrist or psychologist
 *   downloadPeriodReport(days)          weekly or monthly wellbeing summary
 */
'use strict';
(function () {
  const PAGE = { w: 210, h: 297, m: 16 };
  const C = { ink: [23, 37, 84], muted: [100, 108, 128], line: [226, 220, 236], purple: [98, 73, 207], red: [163, 32, 42], redBg: [255, 236, 238], amberBg: [255, 246, 220], greenBg: [230, 248, 239], panel: [247, 244, 251] };
  // jsPDF's built-in fonts are WinAnsi: drop emoji and swap symbols they can't draw
  const T = s => String(s ?? '').replace(/[\u{1F000}-\u{1FFFF}☀-➿️‍]/gu, '').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/✓/g, 'Yes').replace(/→/g, '->').replace(/·/g, '-').replace(/[^\x00-\xFF‘’“”–—…•€™]/g, '?').replace(/\s+/g, ' ').trim();

  function newDoc(title, subtitle) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const st = { doc, y: 0, title };
    header(st, title, subtitle);
    return st;
  }
  function header(st, title, subtitle) {
    const d = st.doc;
    d.setFillColor(...C.purple); d.rect(0, 0, PAGE.w, 26, 'F');
    d.setTextColor(255, 255, 255); d.setFont('helvetica', 'bold'); d.setFontSize(16); d.text(T(title), PAGE.m, 12);
    d.setFont('helvetica', 'normal'); d.setFontSize(9); d.text(T(subtitle), PAGE.m, 19);
    d.setFontSize(8); d.text('AMSA', PAGE.w - PAGE.m, 12, { align: 'right' }); d.text('Confidential health information', PAGE.w - PAGE.m, 19, { align: 'right' });
    st.y = 35; d.setTextColor(...C.ink);
  }
  function ensure(st, h) { if (st.y + h > PAGE.h - 18) { st.doc.addPage(); header(st, st.title, 'continued'); } }
  function h2(st, text) {
    ensure(st, 14); const d = st.doc;
    d.setFont('helvetica', 'bold'); d.setFontSize(11.5); d.setTextColor(...C.purple); d.text(T(text).toUpperCase(), PAGE.m, st.y);
    d.setDrawColor(...C.line); d.setLineWidth(0.3); d.line(PAGE.m, st.y + 2, PAGE.w - PAGE.m, st.y + 2);
    st.y += 8; d.setTextColor(...C.ink);
  }
  function para(st, text, opts = {}) {
    const d = st.doc, size = opts.size || 9.5;
    d.setFont('helvetica', opts.bold ? 'bold' : 'normal'); d.setFontSize(size); d.setTextColor(...(opts.color || C.ink));
    const lines = d.splitTextToSize(T(text), opts.width || PAGE.w - 2 * PAGE.m);
    const lh = size * 0.42;
    lines.forEach(l => { ensure(st, lh + 1); d.text(l, opts.x || PAGE.m, st.y); st.y += lh; });
    st.y += opts.after ?? 2; d.setTextColor(...C.ink);
  }
  function kv(st, rows, cols = 2) {
    const d = st.doc, colW = (PAGE.w - 2 * PAGE.m) / cols;
    for (let i = 0; i < rows.length; i += cols) {
      ensure(st, 14); let extra = 0;
      for (let c = 0; c < cols && rows[i + c]; c++) {
        const [k, v] = rows[i + c], x = PAGE.m + c * colW;
        d.setFont('helvetica', 'normal'); d.setFontSize(7.5); d.setTextColor(...C.muted); d.text(T(k).toUpperCase(), x, st.y);
        d.setFont('helvetica', 'bold'); d.setFontSize(10); d.setTextColor(...C.ink);
        const lines = d.splitTextToSize(T(v) || '-', colW - 6).slice(0, 2); lines.forEach((l, li) => d.text(l, x, st.y + 4.6 + li * 4.3));
        extra = Math.max(extra, (lines.length - 1) * 4.3);
      }
      st.y += 10.5 + extra;
    }
  }
  function table(st, head, rows, widths, opts = {}) {
    const d = st.doc, total = PAGE.w - 2 * PAGE.m, ws = widths.map(w => w * total);
    const drawHead = () => {
      d.setFillColor(...C.panel); d.rect(PAGE.m, st.y - 4, total, 6.5, 'F');
      d.setFont('helvetica', 'bold'); d.setFontSize(8); d.setTextColor(...C.muted);
      let x = PAGE.m + 1.5; head.forEach((h, i) => { d.text(T(h), x, st.y); x += ws[i]; }); st.y += 5; d.setTextColor(...C.ink);
    };
    ensure(st, 14); drawHead();
    rows.forEach((r, ri) => {
      d.setFont('helvetica', 'normal'); d.setFontSize(8.6);
      const cells = r.map((c, i) => d.splitTextToSize(T(c), ws[i] - 3));
      const h = Math.max(...cells.map(c => c.length)) * 3.7 + 2.2;
      if (st.y + h > PAGE.h - 18) { d.addPage(); header(st, st.title, 'continued'); drawHead(); }
      const hl = opts.highlight && opts.highlight(ri);
      if (hl) { d.setFillColor(...hl); d.rect(PAGE.m, st.y - 3.6, total, h, 'F'); }
      let x = PAGE.m + 1.5;
      cells.forEach((lines, i) => { d.setFont('helvetica', opts.boldCol === i ? 'bold' : 'normal'); lines.forEach((l, li) => d.text(l, x, st.y + li * 3.7)); x += ws[i]; });
      d.setDrawColor(...C.line); d.setLineWidth(0.2); d.line(PAGE.m, st.y + h - 3.6, PAGE.m + total, st.y + h - 3.6);
      st.y += h;
    });
    st.y += 3;
  }
  function bars(st, items, max = 1, fmt = v => Math.round(v * 100) + '%') {
    const d = st.doc, labelW = 34, barW = 90;
    items.forEach(([label, v]) => {
      ensure(st, 6);
      d.setFont('helvetica', 'normal'); d.setFontSize(8.5); d.text(T(label), PAGE.m, st.y);
      d.setFillColor(238, 234, 245); d.rect(PAGE.m + labelW, st.y - 2.8, barW, 3.2, 'F');
      d.setFillColor(...C.purple); d.rect(PAGE.m + labelW, st.y - 2.8, Math.max(0.5, barW * Math.min(1, v / max)), 3.2, 'F');
      d.text(fmt(v), PAGE.m + labelW + barW + 3, st.y); st.y += 5.2;
    });
    st.y += 2;
  }
  function lineChart(st, points, { min = 0, max = 40, label = '', bands = null } = {}) {
    if (points.length < 2) return;
    ensure(st, 48); const d = st.doc, x0 = PAGE.m + 8, w = PAGE.w - 2 * PAGE.m - 10, y0 = st.y, h = 36;
    if (bands) bands.forEach(([a, b, col]) => { d.setFillColor(...col); d.rect(x0, y0 + h - (b - min) / (max - min) * h, w, (b - a) / (max - min) * h, 'F'); });
    d.setDrawColor(...C.line); d.setLineWidth(0.2); d.rect(x0, y0, w, h);
    d.setFontSize(7); d.setTextColor(...C.muted); d.text(String(max), x0 - 2, y0 + 2, { align: 'right' }); d.text(String(min), x0 - 2, y0 + h, { align: 'right' });
    const px = i => x0 + (points.length === 1 ? w / 2 : i * w / (points.length - 1)), py = v => y0 + h - (v - min) / (max - min) * h;
    d.setDrawColor(...C.purple); d.setLineWidth(0.7);
    points.forEach((p, i) => { if (i) d.line(px(i - 1), py(points[i - 1].v), px(i), py(p.v)); });
    d.setFillColor(...C.purple); points.forEach((p, i) => d.circle(px(i), py(p.v), 0.9, 'F'));
    const step = Math.ceil(points.length / 8);
    points.forEach((p, i) => { if (i % step === 0 || i === points.length - 1) d.text(T(p.label), px(i), y0 + h + 4, { align: 'center' }); });
    d.setTextColor(...C.ink); st.y += h + 9;
    if (label) para(st, label, { size: 7.5, color: C.muted });
  }
  function box(st, color, render) {
    const d = st.doc, start = st.y, page = d.getNumberOfPages();
    st.y += 5; const x = PAGE.m; render(); st.y += 1;
    if (d.getNumberOfPages() === page) { // draw the background behind the content
      d.setDrawColor(...color.border); d.setLineWidth(0.4); d.roundedRect(x - 4, start, PAGE.w - 2 * PAGE.m + 8, st.y - start, 2.5, 2.5, 'S');
    }
    st.y += 4;
  }
  function footers(st, id) {
    const d = st.doc, n = d.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      d.setPage(i); d.setFont('helvetica', 'normal'); d.setFontSize(7); d.setTextColor(...C.muted);
      d.text(T('Generated by AMSA (Artificial Mental State Analyzer), a self-report and screening aid, not a diagnostic device.'), PAGE.m, PAGE.h - 10);
      d.text(T((id ? 'Report ID ' + id + ' - ' : '') + 'generated ' + new Date().toLocaleString()), PAGE.m, PAGE.h - 6.5);
      d.text(`Page ${i} of ${n}`, PAGE.w - PAGE.m, PAGE.h - 9, { align: 'right' });
    }
  }
  function patient(st, entryAge) {
    st.y += 1;
    const u = Auth.user;
    const age = u ? ageFromDob(u.dob) : entryAge;
    kv(st, [
      ['Name', u ? u.name : '______________________ (guest user)'],
      ['Date of birth / age', u ? `${parseDay(u.dob).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} (${age} years)` : (age ? age + ' years' : '-')],
      ['Email', u ? u.email : '-'],
      ['Report generated', new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })]
    ]);
    st.y += 3;
  }
  function historySection(st, upto) {
    const as = History.of('assessment').filter(a => !upto || a.ts <= upto).slice(-12);
    const checks = History.checkins().filter(c => Date.now() - parseDay(c.date) < 30 * 864e5);
    const who = History.of('selftest', 'wellbeing').slice(-5);
    h2(st, 'Recent history');
    if (as.length > 1) lineChart(st, as.map(a => ({ v: a.score, label: fmtDay(a.date) })), { min: 0, max: 40, label: 'Questionnaire total over time (0-40). Shaded areas: green below 11 (clinical cut-off), amber 11-19, red 20 and above.', bands: [[0, 11, C.greenBg], [11, 20, C.amberBg], [20, 40, C.redBg]] });
    if (as.length) table(st, ['Date', 'Instrument', 'Score', 'Band', 'Combined', 'Self-harm item'], as.slice().reverse().map(a => [fmtDay(a.date) + ' ' + new Date(a.ts).getFullYear(), a.instrument, a.score + '/40', a.band, a.composite + '/100', a.safety ? 'ENDORSED' : 'Not endorsed']), [.18, .16, .11, .2, .14, .21], { highlight: i => as.slice().reverse()[i].safety ? C.redBg : null });
    const mood = checks.length ? (checks.reduce((s, c) => s + c.mood, 0) / checks.length) : null;
    const sl = checks.filter(c => c.sleep != null);
    kv(st, [
      ['Daily check-ins (last 30 days)', `${checks.length}`],
      ['Average self-rated mood', mood ? mood.toFixed(1) + ' / 5' : '-'],
      ['Average sleep (self-reported)', sl.length ? (sl.reduce((s, c) => s + c.sleep, 0) / sl.length).toFixed(1) + ' hours' : '-'],
      ['Latest WHO-5 wellbeing', who.length ? `${who[who.length - 1].value}/100 (${fmtDay(who[who.length - 1].date)})` : 'Not taken']
    ]);
    const low = checks.filter(c => c.mood <= 2).length;
    if (low) para(st, `${low} of ${checks.length} check-ins in the last 30 days were rated "low" or "very low".`, { size: 8.5, color: C.muted });
  }
  function clinicianNotes(st) {
    h2(st, 'Clinician notes');
    ensure(st, 58); const d = st.doc;
    for (let i = 0; i < 7; i++) { d.setDrawColor(...C.line); d.line(PAGE.m, st.y + i * 7, PAGE.w - PAGE.m, st.y + i * 7); }
    st.y += 54;
    d.setFontSize(8.5); d.setTextColor(...C.muted);
    d.text('Clinician name & signature: ______________________________', PAGE.m, st.y); d.text('Date: ____________', PAGE.w - PAGE.m, st.y, { align: 'right' }); st.y += 8;
  }
  const filename = (kind) => `AMSA-${kind}-${(Auth.user?.name || 'report').replace(/[^\w]+/g, '-')}-${dayKey()}.pdf`;

  /* ---------------- single assessment ---------------- */
  window.downloadAssessmentReport = function (id) {
    const all = History.of('assessment');
    const a = id ? all.find(x => x.id === id) : all[all.length - 1];
    if (!a) { toast('No assessment to report yet.'); return; }
    if (!window.jspdf) { toast('The report tool couldn’t load.'); return; }
    const isYouth = a.instrument === 'YP-CORE', qs = isYouth ? youthQuestions : adultQuestions;
    const st = newDoc('Wellbeing Assessment Report', 'For review by a qualified mental-health professional');
    patient(st, a.age);

    h2(st, 'Summary');
    const sev = a.safety ? { border: C.red } : a.score >= 20 ? { border: C.red } : a.score >= 11 ? { border: [201, 150, 0] } : { border: [67, 181, 129] };
    box(st, sev, () => {
      kv(st, [
        ['Assessment date', new Date(a.ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })],
        ['Instrument', isYouth ? 'YP-CORE (Young Person’s CORE, ages 11-16)' : 'CORE-10 (Clinical Outcomes in Routine Evaluation)'],
        ['Total score', `${a.score} / 40`],
        ['Severity band', `${a.band} (${a.score >= 11 ? 'at/above' : 'below'} clinical cut-off of 11)`],
        ['Self-harm / risk item', a.safety ? 'ENDORSED - requires clinical risk assessment' : 'Not endorsed'],
        ['AMSA combined index', `${a.composite} / 100 (${a.state || ''})`]
      ]);
    });
    if (a.safety) {
      const qi = qs.findIndex(q => q.safetyItem);
      para(st, `RISK ITEM: The patient answered "${responseOptions[a.answers?.[qi]] ?? 'positive response'}" to "${qs[qi].text}". AMSA cannot assess the severity or immediacy of risk. Please carry out a structured suicide/self-harm risk assessment.`, { bold: true, color: C.red, size: 9.5, after: 4 });
    }

    if (Array.isArray(a.answers) && a.answers.length === qs.length) {
      h2(st, `${a.instrument} item responses (past week)`);
      table(st, ['#', 'Item', 'Response', 'Score'], qs.map((q, i) => [String(i + 1), q.text + (q.reverse ? ' (reverse-scored)' : '') + (q.safetyItem ? ' [risk item]' : ''), responseOptions[a.answers[i]], String(q.reverse ? 4 - a.answers[i] : a.answers[i])]),
        [.06, .54, .28, .12], { highlight: i => qs[i].safetyItem && a.answers[i] > 0 ? C.redBg : null });
      para(st, `Response scale 0-4 (Not at all = 0 ... Most or all of the time = 4); items ${qs.map((q, i) => q.reverse ? i + 1 : null).filter(Boolean).join(', ')} reverse-scored. Total range 0-40.`, { size: 7.8, color: C.muted });
    } else para(st, 'Item-level responses were not stored for this assessment (recorded with an earlier version of AMSA).', { size: 8.5, color: C.muted });

    h2(st, 'Supporting signals (non-diagnostic)');
    if (a.faceAvg) {
      para(st, `Facial expression: index ${a.face}/100, predominant expression "${EXPR_LABELS[a.faceTop] || a.faceTop}". Based on ${a.faceFrames} video frames analysed on the device during the questionnaire by a pre-trained CNN (face-api.js). Mean expression probabilities:`, { size: 9 });
      bars(st, Object.entries(a.faceAvg).sort((x, y) => y[1] - x[1]).map(([k, v]) => [EXPR_LABELS[k] || k, v]));
    } else para(st, 'Facial expression: not captured.', { size: 9 });
    if (a.voiceDetail) {
      const v = a.voiceDetail;
      para(st, `Voice: index ${a.voice}/100, predominant vocal affect "${a.voiceLabel}". ${v.clips} recorded clips, about ${v.speech}s of speech. Prosody: pitch variability ${v.pitchVar} semitones (under about 2 suggests monotone speech), pause ratio ${Math.round(v.pauseRatio * 100)}%, mean level ${v.energyDb} dB, mean pitch ${v.pitchHz} Hz. ${v.method === 'model' ? 'Classified by an MFCC-based model trained on CREMA-D (acted speech; 49% six-emotion and 73% negative-vs-other accuracy on held-out speakers).' : 'Scored with prosody markers.'}`, { size: 9 });
      if (v.perQuestion?.length) table(st, ['Question', 'Vocal affect', 'Index'], v.perQuestion.map(p => ['Q' + p.q, p.label, String(p.index)]), [.2, .55, .25]);
    } else para(st, 'Voice: not captured.', { size: 9 });
    if (a.beh && a.beh.m && typeof AMSABehaviour !== 'undefined') {
      const b = a.beh, M = AMSABehaviour.MARKERS, ST = { t: 'Typical', w: 'Worth watching', n: 'Notable change', l: 'Learning baseline', i: 'Information' };
      const fmt = (k, v) => v == null ? '-' : k === 'posture' ? v.toFixed(2) + ' (nose-to-shoulder ratio)' : ['away', 'droop', 'furrow', 'lip'].includes(k) ? Math.round(v) + '% of time' : k === 'express' ? Math.round(v) + '/100'
        : k === 'delay' ? v.toFixed(1) + ' s (median)' : k === 'hr' ? Math.round(v) + ' bpm' + (b.hq ? ` (${b.hq} signal)` : '') : k === 'rr' ? Math.round(v) + '/min (info only)' : k === 'changes' ? String(Math.round(v)) : k === 'shaky' ? v.toFixed(2) + ' semitones' : v.toFixed(1) + ' ' + M[k].unit;
      const ORDER = ['blink', 'away', 'droop', 'express', 'furrow', 'lip', 'motion', 'touch', 'posture', 'delay', 'rate', 'pauses', 'fillers', 'shaky', 'changes', 'hr', 'rr'];
      para(st, `Behaviour markers: index ${b.i ?? 'not calculated'}${b.i != null ? '/100' : ''}. Tracked on the device for ${b.s}s at ${b.f} analyses/s (${b.q} quality) with face-mesh, iris, hand and pose landmark models. ${b.p ? `Compared with the patient's own mean of ${b.n} previous assessments.` : `Compared with broad heuristic ranges (personal baseline after 3 assessments; ${b.n} so far).`}`, { size: 9 });
      const ks = ORDER.filter(k => b.m[k] != null && M[k]);
      table(st, ['Group', 'Marker', 'Value', 'Comparison', 'Status'], ks.map(k => [AMSABehaviour.GROUPS[M[k].g], M[k].name, fmt(k, b.m[k]), (b.c && b.c[k]) || '', ST[b.st?.[k]] || '']), [.17, .24, .22, .22, .15],
        { highlight: i => b.st?.[ks[i]] === 'n' ? C.redBg : null });
      para(st, 'Behaviour markers are research-informed observations (blink rate, gaze aversion, eyelid droop, facial expressiveness, brow furrowing, lip pressing, head movement, self-touch, posture, speech-onset latency, articulation rate, pauses, filled pauses, pitch instability, answer changes, camera-based pulse by the POS method and approximate breathing). They are not validated clinical measures and are affected by lighting, glasses, fatigue and device position.', { size: 7.8, color: C.muted });
    }
    if (a.weights) para(st, `Combined index weighting: ${Object.entries(a.weights).map(([k, w]) => `${k} ${w}%`).join(', ')}. Face, voice and behaviour markers can raise, but never lower, the reported level of concern.`, { size: 8, color: C.muted });

    historySection(st, a.ts);

    h2(st, 'Interpretation guidance & limitations');
    para(st, 'CORE-10 bands (Barkham et al., 2013): 0-5 healthy; 6-10 low; 11-14 mild; 15-19 moderate; 20-24 moderate-to-severe; 25+ severe. 11 is the usual clinical cut-off.' + (isYouth ? ' YP-CORE scores are shown on the same bands as an approximation; published YP-CORE cut-offs vary by age and gender.' : ''), { size: 8.5 });
    para(st, 'The questionnaire measures general psychological distress over the past week and does not diagnose a specific disorder. Facial-expression, vocal-affect and behaviour-marker estimates reflect momentary expression and behaviour, are affected by lighting, microphone, culture and speaking style, and have not been validated as clinical markers. Please interpret this report alongside a clinical interview.', { size: 8.5 });
    clinicianNotes(st);
    footers(st, a.id);
    st.doc.save(filename('assessment'));
    toast('Report downloaded');
  };

  /* ---------------- period summary ---------------- */
  window.downloadPeriodReport = function (days = 30) {
    if (!window.jspdf) { toast('The report tool couldn’t load.'); return; }
    const from = Date.now() - days * 864e5;
    const st = newDoc(`Wellbeing Summary: last ${days} days`, `${new Date(from).toLocaleDateString()} to ${new Date().toLocaleDateString()}, for personal use or to share with a clinician`);
    patient(st, History.of('assessment').pop()?.age);
    const checks = History.checkins().filter(c => parseDay(c.date) >= from).sort((a, b) => a.date.localeCompare(b.date));
    const as = History.of('assessment').filter(a => a.ts >= from);
    const tests = History.of('selftest').filter(t => t.ts >= from && t.test !== 'reasoning');   // the IQ estimate is not a clinical measure: kept out of reports
    h2(st, 'At a glance');
    const mood = checks.length ? checks.reduce((s, c) => s + c.mood, 0) / checks.length : null;
    kv(st, [
      ['Daily check-ins', `${checks.length} of ${days} days`], ['Average mood', mood ? mood.toFixed(1) + ' / 5' : '-'],
      ['AMSA assessments', String(as.length)], ['Latest questionnaire', as.length ? `${as[as.length - 1].score}/40, ${as[as.length - 1].band}` : '-'],
      ['Self-harm item endorsed', as.some(a => a.safety) ? 'YES (see below)' : 'No'], ['Self-tests completed', String(tests.length)]
    ]);
    if (as.some(a => a.safety)) para(st, 'In this period the risk item was endorsed in at least one assessment. A clinical risk assessment is recommended.', { bold: true, color: C.red });
    if (checks.length > 1) { h2(st, 'Daily mood'); lineChart(st, checks.map(c => ({ v: c.mood, label: fmtDay(c.date) })), { min: 1, max: 5, label: 'Self-rated mood, 1 (very low) to 5 (great).' }); }
    if (checks.length) { if (checks.length < 2) h2(st, 'Daily check-ins'); } if (checks.length) table(st, ['Date', 'Mood', 'Energy', 'Stress', 'Sleep', 'Note'], checks.slice().reverse().map(c => [fmtDay(c.date), MOODS[c.mood - 1]?.[1] || '', c.energy ? c.energy + '/5' : '-', c.stress ? c.stress + '/5' : '-', c.sleep != null ? c.sleep + 'h' : '-', c.note || '']), [.12, .14, .1, .1, .1, .44]);
    if (as.length) { h2(st, 'Assessments'); table(st, ['Date', 'Instrument', 'Score', 'Band', 'Face', 'Voice', 'Behav.', 'Risk item'], as.slice().reverse().map(a => [fmtDay(a.date), a.instrument, a.score + '/40', a.band, a.face ?? '-', a.voice ?? '-', a.beh?.i ?? '-', a.safety ? 'ENDORSED' : '-']).map(r => r.map(String)), [.11, .14, .1, .2, .09, .09, .09, .18], { highlight: i => as.slice().reverse()[i].safety ? C.redBg : null }); }
    if (tests.length) { h2(st, 'Self-tests'); table(st, ['Date', 'Test', 'Result'], tests.slice().reverse().map(t => [fmtDay(t.date), TESTS[t.test]?.title || t.test, t.value != null ? t.value + (t.test === 'wellbeing' ? '/100' : '%') : t.bars.map(b => `${b.label} ${b.pct}%`).join(', ')]), [.14, .3, .56]); }
    if (typeof AMSATrends !== 'undefined') {
      const w = AMSATrends.analyse(History.all());
      h2(st, 'Early-warning trends');
      if (w.level === 'none') para(st, 'No sustained changes were found in the last 4-6 weeks (questionnaire, combined index, behaviour markers, mood, stress and sleep).', { size: 9 });
      else {
        para(st, w.level === 'act' ? 'Several sustained changes were found. A clinical review is recommended.' : 'A sustained change was found and may be worth discussing.', { bold: true, size: 9.5, color: w.level === 'act' ? C.red : C.ink });
        w.items.forEach(i => para(st, '- ' + i.text, { size: 9 }));
      }
      para(st, 'Early warnings compare the most recent 1-2 weeks with the person\'s own earlier results; single bad days are ignored.', { size: 7.8, color: C.muted });
    }
    h2(st, 'Notes');
    para(st, 'Check-ins and self-tests are self-reported. Reflection checks are original AMSA tools and are not validated clinical instruments. WHO-5 © World Health Organization. This summary is not a diagnosis.', { size: 8.5, color: C.muted });
    footers(st);
    st.doc.save(filename(days + 'day-summary'));
    toast('Summary downloaded');
  };
})();

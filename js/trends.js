/* AMSA early warnings: spot sustained changes over the last few weeks.
 * Used by the dashboard (browser) and by the reminder service (server) so both agree.
 * Input: the user's entries (assessments and daily check-ins). Output: { level: 'none' | 'watch' | 'act', items, signature }.
 * Rules are deliberately conservative: a single bad day never triggers a warning; a change has to repeat.
 */
'use strict';
(function (root) {
  const DAY = 864e5;
  const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const sd = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  const dateTs = e => e.ts || Date.parse((e.date || '') + 'T12:00:00');

  function analyse(entries, markers, now) {
    now = now || Date.now();
    markers = markers || (root.AMSABehaviour && root.AMSABehaviour.MARKERS) || {};
    const items = [];
    const as = entries.filter(e => e.kind === 'assessment' && dateTs(e) > now - 42 * DAY).sort((a, b) => dateTs(a) - dateTs(b));
    const cs = entries.filter(e => e.kind === 'checkin' && dateTs(e) > now - 28 * DAY).sort((a, b) => dateTs(a) - dateTs(b));

    // 1. Safety item endorsed recently: always the top item
    const safe = as.filter(a => a.safety && dateTs(a) > now - 14 * DAY);
    if (safe.length) items.push({ kind: 'safety', level: 'act', text: 'In a recent assessment you told us about thoughts of hurting yourself. Please talk to someone today: a person you trust, a counsellor, or Tele-MANAS on 14416.' });

    // 2. Questionnaire scores rising in a row, or crossing into the moderate range
    const last3 = as.slice(-3).filter(a => dateTs(a) > now - 28 * DAY);
    if (last3.length === 3 && last3[0].score < last3[1].score && last3[1].score < last3[2].score && last3[2].score - last3[0].score >= 5)
      items.push({ kind: 'questionnaire', level: last3[2].score >= 15 ? 'act' : 'watch', text: `Your questionnaire score has gone up in each of your last 3 assessments (${last3.map(a => a.score).join(' → ')} out of 40).` });
    else if (as.length >= 2) {
      const a = as[as.length - 2], b = as[as.length - 1];
      if (a.score < 11 && b.score >= 15 && dateTs(b) - dateTs(a) < 21 * DAY)
        items.push({ kind: 'questionnaire', level: 'act', text: `Your questionnaire score rose from ${a.score} to ${b.score} out of 40 in under three weeks, from below to above the level where support usually helps.` });
    }

    // 3. Combined index drifting up
    if (as.length >= 4) {
      const recent = as.slice(-2).map(a => a.composite).filter(x => x != null), before = as.slice(0, -2).map(a => a.composite).filter(x => x != null);
      if (recent.length === 2 && before.length >= 2 && mean(recent) - mean(before) >= 12)
        items.push({ kind: 'composite', level: 'watch', text: `Your combined wellbeing index has been higher (more strain) in your last 2 assessments: ${Math.round(mean(recent))} vs about ${Math.round(mean(before))} before.` });
    }

    // 4. Behaviour markers away from the person's own usual in BOTH of the last 2 assessments
    const withM = as.filter(a => a.beh && a.beh.m);
    if (withM.length >= 5) {
      const base = withM.slice(0, -2), last2 = withM.slice(-2), changed = [];
      for (const [k, D] of Object.entries(markers)) {
        if (!D.w) continue;
        const past = base.map(a => a.beh.m[k]).filter(x => x != null && isFinite(x));
        const now2 = last2.map(a => a.beh.m[k]);
        if (past.length < 3 || now2.some(x => x == null)) continue;
        const m = mean(past), s = Math.max(sd(past), D.floor || 1e-6);
        const z = now2.map(v => (v - m) / s), zz = z.map(v => D.dir === 'high' ? v : D.dir === 'low' ? -v : Math.abs(v));
        if (zz.every(v => v >= 1.5)) changed.push({ k, D, up: z[1] > 0, score: Math.min(...zz) });
      }
      changed.sort((a, b) => b.score - a.score);
      if (changed.length) {
        const names = changed.slice(0, 3).map(c => `${c.D.name.toLowerCase()} ${c.up ? 'higher' : 'lower'}`);
        items.push({ kind: 'markers', level: changed.length >= 3 ? 'act' : 'watch', keys: changed.map(c => c.k),
          text: `Compared with your usual, your last 2 assessments both showed ${names.join(', ')}${changed.length > 3 ? ` and ${changed.length - 3} more` : ''}.` });
      }
    }

    // 5-7. Daily check-ins: last 7 days vs the 3 weeks before
    const wk = cs.filter(c => dateTs(c) > now - 7 * DAY), prev = cs.filter(c => dateTs(c) <= now - 7 * DAY);
    const avg = (list, k) => { const v = list.map(c => c[k]).filter(x => typeof x === 'number'); return v.length >= 4 ? mean(v) : null; };
    const mW = avg(wk, 'mood'), mP = prev.length >= 5 ? avg(prev, 'mood') : null;
    if (mW != null && mP != null && mP - mW >= 0.8)
      items.push({ kind: 'mood', level: mP - mW >= 1.3 ? 'act' : 'watch', text: `Your average mood this week is ${mW.toFixed(1)} out of 5, down from ${mP.toFixed(1)} in the weeks before.` });
    else if (wk.filter(c => c.mood <= 2).length >= 3)
      items.push({ kind: 'mood', level: 'watch', text: `You logged a low mood on ${wk.filter(c => c.mood <= 2).length} of the last 7 days.` });
    const sW = avg(wk, 'stress'), sP = prev.length >= 5 ? avg(prev, 'stress') : null;
    if (sW != null && sP != null && sW - sP >= 1) items.push({ kind: 'stress', level: 'watch', text: `Your stress this week averages ${sW.toFixed(1)} out of 5, up from ${sP.toFixed(1)}.` });
    const zW = avg(wk, 'sleep'), zP = prev.length >= 5 ? avg(prev, 'sleep') : null;
    if (zW != null && zP != null && zP - zW >= 1) items.push({ kind: 'sleep', level: 'watch', text: `You’ve slept about ${(zP - zW).toFixed(1)} hours less per night this week than before (${zW.toFixed(1)} h vs ${zP.toFixed(1)} h).` });

    const level = items.some(i => i.level === 'act') || items.length >= 3 ? 'act' : items.length ? 'watch' : 'none';
    const signature = items.map(i => i.kind + ':' + (i.keys || []).join('+')).join('|') + '@' + (as.length ? as[as.length - 1].id || dateTs(as[as.length - 1]) : '') + '/' + (cs.length ? cs[cs.length - 1].date : '');
    return { level, items, signature };
  }

  const api = { analyse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AMSATrends = api;
})(typeof window !== 'undefined' ? window : globalThis);

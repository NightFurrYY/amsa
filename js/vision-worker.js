/* AMSA vision worker: runs js/vision-engine.js on a background thread.
 * Frames arrive as ImageBitmaps (transferred, not copied) and leave as a handful of numbers; nothing is stored. */
'use strict';
let ready = false;
function boot(base) {
  if (ready) return;
  importScripts(base + 'js/behaviour.js', base + 'js/vision-engine.js');
  ready = true;
}
self.onmessage = async ev => {
  const m = ev.data;
  try {
    if (m.type === 'init') {
      boot(m.base);
      AMSAVisionEngine.init({ base: m.base, beh: m.beh }, s => self.postMessage(Object.assign({ type: 'status' }, s)));
    } else if (m.type === 'frame') {
      let out;
      try { out = await AMSAVisionEngine.analyse(m.bitmap, m); }
      catch (e) { out = { t: m.t, err: String(e && e.message || e) }; }
      finally { m.bitmap.close(); }
      self.postMessage(Object.assign({ type: 'result', id: m.id }, out));
    } else if (m.type === 'photo') {
      let expr = null;
      try { expr = await AMSAVisionEngine.photo(m.bitmap); } finally { m.bitmap.close(); }
      self.postMessage({ type: 'photo', id: m.id, expr });
    }
  } catch (e) {
    self.postMessage({ type: 'status', error: String(e && e.message || e), fatal: true });
  }
};

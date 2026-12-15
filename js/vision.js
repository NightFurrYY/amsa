/* AMSA vision runtime (main thread)
 * Starts the vision engine on a background thread (js/vision-worker.js) and feeds it camera frames. The page only
 * grabs a frame (an ImageBitmap, handed over without copying) about 10 times a second and receives a few numbers back,
 * so the questions stay smooth while the models load, compile and run. Falls back to the main thread on browsers
 * that cannot run WebGL in a worker.
 *
 * Rates: face, eyes and iris ~10×/s, or ~15×/s on devices that analyse a frame in under 40 ms (catches 99.7% of
 * blinks instead of 96.9% in tests/blink_fps_unit.js); hands every 2nd frame and shoulders every 3rd frame (as before
 * the move to a background thread); the expression CNN about 3×/s.
 */
'use strict';
(function (root) {
  const TARGET_MS = 100, FAST_MS = 66, FAST_IF_UNDER = 40, FACE_MS = 300, HAND_EVERY = 2, BODY_EVERY = 3, REPLY_TIMEOUT = 8000;
  const base = new URL('.', root.location.href).href;
  const V = { mode: null, worker: null, status: { face: 'idle', beh: 'idle', backend: null, thread: null }, listeners: [], pending: new Map(), nextId: 1, wantBeh: false };

  function setStatus(s) {
    Object.assign(V.status, s);
    V.listeners.forEach(fn => { try { fn(V.status); } catch (e) { console.warn(e); } });
  }
  function workerSupported() {
    return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function' && !/[?&]vision=main\b/.test(root.location.search);
  }
  function useMainThread() {
    if (V.worker) { try { V.worker.terminate(); } catch (e) { } V.worker = null; }
    V.mode = 'main';
    V.pending.forEach(cb => cb({})); V.pending.clear();
    const go = () => root.AMSAVisionEngine.init({ base, beh: V.wantBeh }, setStatus);
    if (root.AMSAVisionEngine) go();
    else { const s = document.createElement('script'); s.src = 'js/vision-engine.js'; s.onload = go; s.onerror = () => setStatus({ face: 'failed', beh: V.wantBeh ? 'failed' : V.status.beh }); document.head.appendChild(s); }
  }
  function onMessage(ev) {
    const m = ev.data;
    if (m.type === 'status') {
      if (m.error === 'no-webgl' || m.fatal) { console.warn('Vision worker unavailable (' + m.error + '); using the main thread'); return useMainThread(); }
      setStatus(m);
    } else if (m.type === 'result' || m.type === 'photo') {
      const cb = V.pending.get(m.id); V.pending.delete(m.id); if (cb) cb(m);
    }
  }
  // Start the engine (idempotent). Called early, e.g. on the consent screen, so models are ready when questions start.
  function warm(o) {
    o = o || {};
    if (o.beh) V.wantBeh = true;
    if (!V.mode && workerSupported()) {
      try {
        V.worker = new Worker('js/vision-worker.js');
        V.worker.onmessage = onMessage;
        V.worker.onerror = e => { console.warn('Vision worker error', e.message || e); if (V.mode === 'worker') useMainThread(); };
        V.mode = 'worker';
      } catch (e) { V.worker = null; }
    }
    if (V.mode === 'worker') V.worker.postMessage({ type: 'init', base, beh: V.wantBeh });
    else if (V.mode === 'main' && root.AMSAVisionEngine) root.AMSAVisionEngine.init({ base, beh: V.wantBeh }, setStatus);
    else if (!V.mode) useMainThread();
    return V.status;
  }
  function ask(msg, transfer) {
    const id = V.nextId++;
    return new Promise(res => {
      const timer = setTimeout(() => { V.pending.delete(id); res({}); }, REPLY_TIMEOUT);
      V.pending.set(id, m => { clearTimeout(timer); res(m); });
      V.worker.postMessage(Object.assign({ id }, msg), transfer);
    });
  }
  async function analyse(video, o) {
    if (V.mode === 'worker') {
      const bitmap = await createImageBitmap(video);
      if (V.mode !== 'worker') { bitmap.close(); return {}; }
      return ask(Object.assign({ type: 'frame', bitmap }, o), [bitmap]);
    }
    return root.AMSAVisionEngine ? root.AMSAVisionEngine.analyse(video, o) : {};
  }

  /* ---------- frame pump ---------- */
  const P = { running: false, timer: null, video: null, n: 0, lastFace: 0, o: null, ms: [] };
  const want = x => typeof x === 'function' ? !!x() : !!x;
  function start(video, o) {
    stop();
    Object.assign(P, { running: true, video, n: 0, lastFace: 0, o, ms: [] });
    warm({ beh: want(o.beh) });
    tick();
  }
  async function tick() {
    if (!P.running) return;
    const v = P.video, o = P.o, st = V.status;
    let wait = 150;
    if (v && v.videoWidth && !(root.document && document.hidden)) {
      const doBeh = want(o.beh) && st.beh === 'ready', now = performance.now(), k = P.n;
      // With markers on, the expression CNN rides on the frames that don't also run the hand or shoulder models
      // (2 of every 6 frames, ~3×/s at 10 fps), so no single frame carries all the models at once.
      const faceSlot = doBeh ? (k % HAND_EVERY !== 0 && k % BODY_EVERY !== 1) || now - P.lastFace > 2 * FACE_MS : now - P.lastFace >= FACE_MS - 25;
      const doFace = !!o.face && st.face === 'ready' && faceSlot;
      if (doBeh || doFace) {
        if (doBeh) P.n++;
        const tag = doBeh && o.onCapture ? o.onCapture() : null;
        try {
          const r = await analyse(v, { t: Date.now(), face: doFace, beh: doBeh, hand: doBeh && k % HAND_EVERY === 0, body: doBeh && k % BODY_EVERY === 1 });
          if (!P.running || P.o !== o) return;
          if (doFace && r.expr !== undefined) { P.lastFace = now; o.onFace && o.onFace(r.expr); }
          if (doBeh && r.f) { o.onFeatures && o.onFeatures(r.f, tag, r.ms); if (r.ms != null && P.n > 3) { P.ms.push(r.ms); if (P.ms.length > 30) P.ms.shift(); } }
          if (r.err) console.warn('vision frame', r.err);
        } catch (e) { console.warn('vision frame', e); }
        wait = Math.max(0, (doBeh ? frameMs() : FACE_MS) - (performance.now() - now));
      }
    }
    if (P.running && P.o === o) P.timer = setTimeout(tick, wait);
  }
  function stop() { P.running = false; clearTimeout(P.timer); P.timer = null; P.o = null; }
  // 15 analyses per second when this device keeps up comfortably, otherwise 10
  function frameMs() {
    if (P.ms.length < 10) return TARGET_MS;
    const s = P.ms.slice().sort((a, b) => a - b);
    return s[s.length >> 1] < FAST_IF_UNDER ? FAST_MS : TARGET_MS;
  }

  // A single photo (camera-off fallback): returns { e, w } or null when no face is found
  async function photo(file) {
    warm();
    if (V.status.face !== 'ready') await new Promise(res => { const fn = s => { if (s.face === 'ready' || s.face === 'failed') { V.listeners = V.listeners.filter(x => x !== fn); res(); } }; V.listeners.push(fn); fn(V.status); });
    if (V.status.face !== 'ready') return undefined;
    if (V.mode === 'worker') { const bitmap = await createImageBitmap(file); return (await ask({ type: 'photo', bitmap }, [bitmap])).expr; }
    const img = new Image(); img.src = URL.createObjectURL(file);
    try { await img.decode(); return await root.AMSAVisionEngine.photo(img); } finally { URL.revokeObjectURL(img.src); }
  }
  function onStatus(fn) { V.listeners.push(fn); fn(V.status); }

  root.AMSAVision = { warm, start, stop, photo, onStatus, get status() { return V.status; }, get mode() { return V.mode; }, TARGET_MS, FAST_MS, FACE_MS, HAND_EVERY, BODY_EVERY, get rateMs() { return frameMs(); } };
})(window);

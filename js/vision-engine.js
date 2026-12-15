/* AMSA vision engine
 * The facial-expression CNN (face-api.js) and the Behaviour Marker models (Human: BlazeFace, FaceMesh + Iris, HandTrack,
 * MoveNet) behind one small API: load, warm up, analyse a frame.
 *
 * It normally runs inside js/vision-worker.js, so downloading the models, compiling their GPU programs and every
 * analysis happen on a background thread and the page never freezes. On browsers that cannot run WebGL inside a
 * worker (older Safari), js/vision.js runs this same file on the main thread instead.
 */
'use strict';
(function (root) {
  const inWorker = typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope;
  const E = { base: '', face: 'idle', beh: 'idle', human: null, backend: null, timings: {}, onStatus: null };
  // Face detector input size: 416 finds faces far more reliably than 224 (detection confidence on the test video
  // 0.77 vs 0.48), which means more and better-framed expression readings. Cheap enough on a background thread.
  const FACE_INPUT = 416;

  function status(extra) {
    if (E.onStatus) E.onStatus(Object.assign({ face: E.face, beh: E.beh, backend: E.backend, thread: inWorker ? 'worker' : 'main', timings: E.timings }, extra || {}));
  }
  function loadScript(src) {
    if (inWorker) { importScripts(E.base + src); return Promise.resolve(); }
    if (src === 'vendor/face-api.js' && typeof root.faceapi !== 'undefined') return Promise.resolve();
    if (src === 'vendor/human.js' && typeof root.Human !== 'undefined') return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = E.base + src; s.onload = res; s.onerror = () => rej(new Error('script ' + src)); document.head.appendChild(s); });
  }

  /* ---------- facial expression CNN (face-api.js) ---------- */
  function workerEnv() {   // face-api expects a browser or Node; inside a worker it gets OffscreenCanvas and fetch
    return {
      Canvas: OffscreenCanvas, CanvasRenderingContext2D: root.OffscreenCanvasRenderingContext2D, ImageData: root.ImageData,
      Image: class NoImage { }, Video: class NoVideo { },
      createCanvasElement: () => new OffscreenCanvas(1, 1),
      createImageElement: () => { throw new Error('No image elements in a worker'); },
      createVideoElement: () => { throw new Error('No video elements in a worker'); },
      fetch: (u, i) => fetch(u, i), readFile: () => { throw new Error('No files in a worker'); }
    };
  }
  async function embeddedFaceWeights() {   // hosts that cannot serve .bin files
    if (!root.AMSA_FACE_WEIGHTS) {
      if (inWorker) { root.window = root; try { importScripts(E.base + 'models/face-weights.js'); } finally { delete root.window; } }
      else await loadScript('models/face-weights.js');
    }
    const W = root.AMSA_FACE_WEIGHTS;
    const dec = ({ weights, b64 }) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return faceapi.tf.io.decodeWeights(u.buffer, weights); };
    await faceapi.nets.tinyFaceDetector.loadFromWeightMap(dec(W.tiny));
    await faceapi.nets.faceExpressionNet.loadFromWeightMap(dec(W.expr));
  }
  async function loadFace() {
    const t0 = performance.now();
    await loadScript('vendor/face-api.js');
    if (inWorker) faceapi.env.setEnv(workerEnv());
    try { await faceapi.tf.setBackend('webgl'); } catch (e) { /* falls back below */ }
    await faceapi.tf.ready();
    E.backend = faceapi.tf.getBackend();
    if (inWorker && E.backend !== 'webgl') throw new Error('no-webgl');
    try {
      await faceapi.nets.tinyFaceDetector.loadFromUri(E.base + 'models/face');
      await faceapi.nets.faceExpressionNet.loadFromUri(E.base + 'models/face');
    } catch (e) { await embeddedFaceWeights(); }
    // Warm-up: compile the GPU programs now rather than while the person answers the first questions
    const tf = faceapi.tf, z = tf.zeros([240, 320, 3]), z2 = tf.zeros([112, 112, 3]);
    try { await faceapi.detectSingleFace(z, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 })); await faceapi.nets.faceExpressionNet.predictExpressions(z2); }
    finally { z.dispose(); z2.dispose(); }
    E.timings.face = Math.round(performance.now() - t0);
  }

  /* ---------- Behaviour Marker models (Human) ---------- */
  function humanConfig() {
    return {
      modelBasePath: E.base + 'models/human/', backend: 'webgl', debug: false, async: true, warmup: 'full', cacheSensitivity: 0, filter: { enabled: false },
      face: { enabled: true, detector: { modelPath: 'blazeface.json', rotation: false, maxDetected: 1, minConfidence: 0.5 }, mesh: { enabled: true, modelPath: 'facemesh.json' }, iris: { enabled: true, modelPath: 'iris.json' },
        emotion: { enabled: false }, description: { enabled: false }, antispoof: { enabled: false }, liveness: { enabled: false }, attention: { enabled: false }, gear: { enabled: false } },
      hand: { enabled: true, maxDetected: 2, minConfidence: 0.5, landmarks: false, detector: { modelPath: 'handtrack.json' }, skeleton: { enabled: false } },
      body: { enabled: true, modelPath: 'movenet-lightning.json', maxDetected: 1, minConfidence: 0.3 },
      object: { enabled: false }, gesture: { enabled: false }, segmentation: { enabled: false }
    };
  }
  async function loadBeh() {
    const t0 = performance.now();
    await loadScript('vendor/human.js');
    E.human = new Human.Human(humanConfig());
    await E.human.load();
    if (inWorker && E.human.tf.getBackend() !== 'webgl') throw new Error('no-webgl');
    E.timings.behLoad = Math.round(performance.now() - t0);
    // Human's built-in sample photo goes through every enabled model once, compiling all their GPU programs now
    try { await E.human.warmup(); } catch (e) { console.warn('Behaviour warm-up skipped', e); }
    E.timings.beh = Math.round(performance.now() - t0);
  }

  /* ---------- public API ---------- */
  let faceP = null, behP = null;
  function init(o, onStatus) {
    if (o.base != null) E.base = o.base;
    if (onStatus) E.onStatus = onStatus;
    if (!faceP) {
      E.face = 'loading'; status();
      faceP = loadFace().then(() => { E.face = 'ready'; status(); })
        .catch(e => { E.face = 'failed'; E.faceErr = String(e && e.message || e); status({ error: E.faceErr }); });
    }
    if (o.beh && !behP) {
      E.beh = 'loading'; status();
      // load the marker models after the (small) face model, so the face CNN is ready first
      behP = faceP.then(() => E.faceErr === 'no-webgl' ? Promise.reject(new Error('no-webgl')) : loadBeh())
        .then(() => { E.beh = 'ready'; status(); })
        .catch(e => { E.beh = 'failed'; status({ error: String(e && e.message || e) }); });
    }
    return Promise.all([faceP, behP]);
  }
  // In the worker, frames are ImageBitmaps: draw them onto a canvas so face-api scales them with the browser's smooth
  // resampling, exactly as it does for a <video> (a raw tensor is resized without smoothing and detects fewer faces).
  let scratch = null;
  function asCanvas(input) {
    if (!(typeof ImageBitmap !== 'undefined' && input instanceof ImageBitmap)) return input;
    if (!scratch) scratch = new OffscreenCanvas(input.width, input.height);
    if (scratch.width !== input.width || scratch.height !== input.height) { scratch.width = input.width; scratch.height = input.height; }
    scratch.getContext('2d').drawImage(input, 0, 0);
    return scratch;
  }
  // Expression reading with test-time augmentation: the face crop and its mirror image both go through the CNN and the
  // probabilities are averaged (expressions don't depend on left/right), which steadies each reading.
  function mirror(c) {
    const m = faceapi.env.getEnv().createCanvasElement(); m.width = c.width; m.height = c.height;
    const ctx = m.getContext('2d'); ctx.translate(c.width, 0); ctx.scale(-1, 1); ctx.drawImage(c, 0, 0);
    return m;
  }
  async function faceOnce(input, size, thr) {
    const src = asCanvas(input);
    const det = await faceapi.detectSingleFace(src, new faceapi.TinyFaceDetectorOptions({ inputSize: size, scoreThreshold: thr }));
    if (!det) return null;
    const [crop] = await faceapi.extractFaces(src, [det]);   // the same crop face-api's withFaceExpressions() uses
    const a = await faceapi.nets.faceExpressionNet.predictExpressions(crop), b = await faceapi.nets.faceExpressionNet.predictExpressions(mirror(crop));
    const e = {}; Object.keys(a).forEach(k => { if (typeof a[k] === 'number') e[k] = (a[k] + b[k]) / 2; });
    return { e, w: det.score };
  }
  // o: { t, face, beh, hand, body } -> { t, f?, expr?, ms }
  async function analyse(input, o) {
    const out = { t: o.t }, a = performance.now();
    if (o.beh && E.beh === 'ready') {
      const res = await E.human.detect(input, { hand: { enabled: !!o.hand }, body: { enabled: !!o.body } });
      const f = root.AMSABehaviour.frameFeatures(res, o.t);
      if (!o.hand) delete f.hand;
      out.f = f;
    }
    if (o.face && E.face === 'ready') out.expr = await faceOnce(input, FACE_INPUT, 0.45);
    out.ms = Math.round(performance.now() - a);
    return out;
  }
  function photo(input) { return E.face === 'ready' ? faceOnce(input, 416, 0.4) : Promise.resolve(undefined); }

  const api = { init, analyse, photo, get state() { return { face: E.face, beh: E.beh, backend: E.backend, timings: E.timings }; } };
  root.AMSAVisionEngine = api;
})(typeof self !== 'undefined' ? self : globalThis);

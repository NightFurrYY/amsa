// The browser's predict() must reproduce the trained ensemble's probabilities (float16 weights decoded in JS).
globalThis.Meyda = globalThis.Meyda || {};
const V = require('../js/voice-features.js');
const model = require(process.argv[2] || '../models/voice/voice-model.json'), chk = require('./voice-check.json');
let worst = 0;
chk.vectors.forEach((x, i) => { const p = V.predict(model, x); chk.classes.forEach((c, k) => { worst = Math.max(worst, Math.abs(p[c] - chk.probs[i][k])); }); });
console.log(`model: ${model.name} · ${model.scaler.mean.length} features · ${(model.members || [1]).length} networks · test accuracy ${(model.testAccuracy * 100).toFixed(1)}% (negative-vs-other ${(model.testNegativeVsOtherAccuracy * 100).toFixed(1)}%)`);
console.log(`JS vs Python: largest probability difference over ${chk.vectors.length} test clips = ${worst.toExponential(2)}`);
console.log(V.supports(model) ? 'app accepts this model' : 'APP REJECTS THIS MODEL');
process.exit(worst < 2e-3 && V.supports(model) ? 0 : 1);

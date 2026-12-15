#!/usr/bin/env python3
"""
Train AMSA's v2 voice-emotion model: an ensemble of 5 MLPs on the 89-number v2 feature vector.

  node extract-features.mjs /path/to/CREMA-D feats0.jsonl 0 2 &  node extract-features.mjs /path/to/CREMA-D feats1.jsonl 1 2
  python3 train_voice_v2.py feats0.jsonl feats1.jsonl --split split.json --out ../models/voice/voice-model.json

Features come from js/voice-features.js (the same code the browser runs). Every clip is used twice: clean, and with
room noise + a random microphone tone (see extract-features.mjs), so the model copes with imperfect home recordings.
Evaluation is speaker-independent: the test speakers (13 of 91) are never seen in training. Model selection used a
separate validation group; the final ensemble is trained on all non-test speakers with the chosen settings.
Weights are stored as float16 (base64) to keep the download small; predictions are checked against float32.
"""
import argparse, base64, json, datetime, numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.neural_network import MLPClassifier

ap = argparse.ArgumentParser()
ap.add_argument('feats', nargs='+'); ap.add_argument('--split', required=True); ap.add_argument('--out', required=True)
ap.add_argument('--hidden', default='256,128'); ap.add_argument('--alpha', type=float, default=0.01); ap.add_argument('--members', type=int, default=5)
ap.add_argument('--check', help='write test vectors + expected probabilities for tests/voice_model_unit.js')
a = ap.parse_args()
rows = [json.loads(l) for f in a.feats for l in open(f)]
rows = [r for r in rows if all(v is not None for v in r['c'] + r['a'])]
rows.sort(key=lambda r: r['f'])
sp = json.load(open(a.split)); test = set(s[1:] for s in sp['test'])
labels = sorted(set(r['y'] for r in rows))
y = np.array([labels.index(r['y']) for r in rows]); spk = np.array([r['spk'] for r in rows])
C = np.array([r['c'] for r in rows], float); A = np.array([r['a'] for r in rows], float)
te = np.array([s in test for s in spk]); tr = ~te
Xtr = np.vstack([C[tr], A[tr]]); ytr = np.concatenate([y[tr], y[tr]])
sc = StandardScaler().fit(Xtr)
hid = tuple(int(x) for x in a.hidden.split(','))
nets = []
for s in range(a.members):
    m = MLPClassifier(hidden_layer_sizes=hid, alpha=a.alpha, learning_rate_init=0.002, max_iter=300, early_stopping=True, validation_fraction=0.12, n_iter_no_change=20, random_state=s)
    m.fit(sc.transform(Xtr), ytr); nets.append(m); print(f'member {s + 1}/{a.members}: {m.n_iter_} epochs', flush=True)

def f16(arr): return np.asarray(arr, np.float32).astype(np.float16)
def forward(Ws, bs, X):
    h = X
    for i, (W, b) in enumerate(zip(Ws, bs)):
        h = h @ W + b
        if i < len(Ws) - 1: h = np.maximum(h, 0)
    h = h - h.max(1, keepdims=True); e = np.exp(h); return e / e.sum(1, keepdims=True)
def ens(X, half=True):
    Xs = sc.transform(X)
    return np.mean([forward([f16(W).astype(np.float32) if half else W for W in m.coefs_], m.intercepts_, Xs) for m in nets], 0)
NEG = {'sad', 'fearful', 'angry', 'disgust'}; neg = np.array([l in NEG for l in labels])
def report(P, yy):
    pred = P.argmax(1); return (pred == yy).mean(), (neg[pred] == neg[yy]).mean(), pred
Pc, Pa = ens(C[te]), ens(A[te])
acc, bin_, pred = report(Pc, y[te]); accN, binN, _ = report(Pa, y[te])
print(f'TEST (13 unseen speakers, {te.sum()} clips): 6-emotion accuracy {acc * 100:.1f}% (chance 16.7%), negative-vs-other {bin_ * 100:.1f}%')
print(f'TEST with room noise + mic colouring: {accN * 100:.1f}%, negative-vs-other {binN * 100:.1f}%')
print(f'float16 vs float32 weights, max probability difference: {np.abs(ens(C[te], True) - ens(C[te], False)).max():.5f}')
conf = np.zeros((len(labels), len(labels)), int)
for t, p in zip(y[te], pred): conf[t, p] += 1
print('confusion (rows true, cols predicted): ' + ' '.join(l[:7].rjust(8) for l in labels))
for i, l in enumerate(labels): print(l.ljust(10) + ''.join(str(v).rjust(8) for v in conf[i]) + f'   recall {conf[i, i] / conf[i].sum() * 100:.0f}%')
r5 = lambda v: [round(float(x), 6) for x in v]
model = {
    'name': 'AMSA voice-emotion MLP ensemble (v2 features)', 'created': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'featureSet': 'v2', 'classes': labels,
    'trainedOn': {'files': int(tr.sum()), 'copies': 'clean + noisy/mic-coloured', 'speakers': int(len(set(spk[tr]))), 'dataset': 'CREMA-D (ODbL 1.0 / DbCL 1.0)'},
    'testAccuracy': round(float(acc), 3), 'testNegativeVsOtherAccuracy': round(float(bin_), 3), 'testNoisyAccuracy': round(float(accN), 3), 'testNoisyNegativeVsOtherAccuracy': round(float(binN), 3),
    'evaluation': 'speaker-independent held-out test set (13 speakers never seen in training)',
    'previousModel': {'testAccuracy': 0.488, 'testNegativeVsOtherAccuracy': 0.726},
    'scaler': {'mean': r5(sc.mean_), 'std': r5(sc.scale_)},
    'members': [{'layers': [{'shape': list(W.shape), 'w16': base64.b64encode(f16(W).tobytes()).decode(), 'b': r5(b)} for W, b in zip(m.coefs_, m.intercepts_)]} for m in nets]
}
json.dump(model, open(a.out, 'w'))
print('saved', a.out)
if a.check:
    idx = np.where(te)[0][:24]
    json.dump({'vectors': C[idx].tolist(), 'probs': ens(C[idx]).tolist(), 'classes': labels}, open(a.check, 'w'))
    print('check vectors', a.check)

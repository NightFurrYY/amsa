# AMSA — Artificial Mental State Analyzer

A daily mental-wellbeing app that combines:

| Signal | Model | Where it runs |
|---|---|---|
| Questionnaire | **CORE-10** (17+) / **YP-CORE** (11–16), 0–40 distress score, self-harm safety item | Browser |
| Facial expression | **CNN**: TinyFaceDetector + FER-trained expression net (face-api.js / TensorFlow.js, WebGL) | Browser |
| Vocal tone | **MFCC** (13 coefficients, Meyda) + prosody (pitch variability, pauses, energy) → optional trained MFCC classifier | Browser |

Plus a daily mood check-in, a dashboard with 30-day trends, a weekly summary, streaks, WHO-5 and Mini-IPIP self-tests, daily insights, the Amy guide, crisis resources, and installable PWA support.
Video and audio are analysed **in the browser and never uploaded**. With an account, only scores and check-ins are stored on your server. Guests keep everything in the browser.

## Run it (with accounts)
```bash
cd amsa
node server.js          # Node 22.13+; no npm install needed
# open http://localhost:3000
```
`server.js` serves the app and provides **user accounts**: sign up with name, date of birth (which sets the age and questionnaire automatically), email and password; sign in; and per-user dashboards synced across devices.
Data lives in `data/amsa.db` (SQLite). Set `DATA_DIR` to put it on a persistent disk.

**Security:** scrypt-hashed passwords, HttpOnly 30-day session cookies (stored only as a SHA-256 hash), same-origin checks on writes, login rate limiting (10 attempts per 15 minutes), input validation, security headers, and account deletion that removes all of the user's data. Under-18 sign-ups need guardian consent; under-11s are refused.

**What the server stores:** profile, scores, check-ins and self-test results. **Audio and video never leave the device.**

## Features added in v2
| Feature | How it works |
|---|---|
| 📄 **Clinician report (PDF)** | After every assessment, and for any past assessment in the dashboard history: patient details, summary, risk-item flag, item-by-item answers, face and voice findings, score history chart, interpretation notes and a clinician notes/signature section. 7- and 30-day summaries are available from the dashboard. Generated on the device (jsPDF) |
| 🔔 **Reminders** | Daily check-in and weekly assessment. Web Push (VAPID, payload-free) is sent by the server at each user's local time, skipping days they've already checked in. A calendar (.ics) export works for everyone |
| 🩺 **Talk to a professional** | Counsellor directory from `providers.json`, session requests with an optional consented result summary, and status tracking. Operators manage requests in `/admin.html` |
| 🏫 **AMSA for organisations** | Colleges and employers create an organisation and share its join code. Members opt in to anonymised trends, and admins see aggregates only (nothing is shown under 5 sharing members, and weeks with under 5 contributors are hidden) |
| 🔬 **Research programme** | Separate opt-in; pseudonymised CSV export for your validation study (`docs/VALIDATION_STUDY.md`) |
| 🧾 **Consent records** | Every consent (terms, guardian, research, organisation sharing, counsellor sharing, reminders) is stored with version and timestamp, and is visible to the user |
| 🧍 **Behaviour markers** | Optional (on by default). 17 markers in four groups, all measured on the device: **eyes & face** (blink rate, looking away, eyelid droop, expressiveness, brow furrowing, lip pressing), **head & body** (head movement, hand-to-face touching, posture), **speech & answering** (answer-start delay, speaking rate, long pauses, hesitation sounds, voice steadiness, answer changes) and **heart & breathing** (camera heart rate by the POS method with a strict quality check; breathing shown for information only). Models: Human library (BlazeFace, FaceMesh, Iris, HandTrack, MoveNet; MIT). Broad ranges for the first 3 assessments, then personal baselines. Weighted 10% in the combined index; can raise but never lower concern. Code: `js/behaviour.js`, `js/voice-features.js` |
| ⚠️ **Early warnings** | `js/trends.js`, shared by the dashboard and the server. Flags sustained changes over 4–6 weeks: questionnaire rising 3 times in a row or jumping past the clinical cut-off, combined index drifting up, behaviour markers away from the person's usual in 2 consecutive assessments, and mood, stress or sleep worsening for a week. A single bad day never triggers one. Shown on the dashboard and results page and in the 30-day report; push reminders switch to a deliberately vague lock-screen text |
| 🇮🇳 **Hindi interface** | Toggle in the header (हिं/EN). The CORE-10 items stay in English until an official translation is licensed |
| 🧒 **Under-18 support** | Childline 1098 is added to help options, and guardian consent is required |
| 🚀 **AMSA coins & My Rocket** | Coins for looking after yourself: 10 per check-in day, 20 for each 7-day streak, 25 for the first assessment each week, calm exercises (5, up to 3/day), mind games (2, up to 5/day), self-tests, daily insight, IQ test (once a month). Never for answers or scores; no leaderboards; a missed day never costs anything. Spend coins on rocket parts (paint, nose, fins, window, flame, decal) and cabin furniture; 8 planets unlock by total check-in days (3, 7, 14, 21, 30, 45, 60), each with a souvenir and new shop items. Earned coins are recomputed from history, so they follow the account. Original SVG art. Code: `js/rewards.js`, `js/space.js`, `js/space-art.js` |
| 🌿 **Calm Corner** | Calm breathing (4-6), box breathing, 4-7-8, double sigh, 5-4-3-2-1 grounding, progressive muscle relaxation, body scan, and calm sounds (rain, ocean, soft noise) generated with Web Audio. Voice guidance (English/Hindi), soft tone and vibration cues. Optional before/after rating shows what helps each person most. Code: `js/calm.js` |
| 🎮 **Mind Games** | Memory Match, Star Sequence, Number Hunt (Schulte table), Colour Clash (Stroop), Calm Maze. Personal bests; for fun, not a test. Code: `js/games.js` |
| 🧩 **IQ test (estimate)** | 18 adaptive, freshly generated original puzzles (pattern matrices, number series, mental rotation), 3PL item-response scoring with EAP; estimated IQ with a ~90% range, ages 16+. Kept out of doctor reports; rushed results are flagged. Difficulty is set by puzzle design until calibrated on real data (item-level answers are saved for that). Code: `js/iq.js` |
| ⚡ **Background vision thread** | The face CNN and Behaviour Marker models load, compile and run in a Web Worker (`js/vision-worker.js`), warmed up on the consent screen. Main-thread blocking at assessment start fell from ~32 s to 0 s in tests. Falls back to the main thread on browsers without WebGL in workers |

## Tests
```bash
node tests/behaviour_unit.js && node tests/rppg_unit.js && node tests/trends_unit.js
node tests/rewards_unit.js && node tests/iq_unit.js && node tests/blink_fps_unit.js
(cd tests && node voice_model_unit.js)                                                      # JS predictions = trained model
(cd training && npm install && NODE_PATH=$PWD/node_modules node ../tests/speech_unit.js)   # needs CREMA-D in ../data/cremad
(cd tests && NODE_PATH=../training/node_modules node resample_unit.js)                     # 48 kHz anti-aliasing
```
Heart rate is checked to give **no reading** on noise, still faces and wandering light (0 false readings in 200+ trials), and was verified through Chrome's real camera pipeline with a 72 bpm test video (read as 71.5 bpm).

## Configuration
| Variable | Purpose |
|---|---|
| `PORT` | Default 3000 |
| `DATA_DIR` | Where `amsa.db`, the secret key, VAPID keys and `providers.json` live. **Use a persistent disk** |
| `ADMIN_TOKEN` | 16+ characters; enables `/admin.html` (bookings, platform stats, research CSV) |
| `VAPID_SUBJECT` | Contact for push services, e.g. `mailto:you@yourdomain.com` |

Counsellors: copy `providers.example.json` to `$DATA_DIR/providers.json` and list only licensed professionals who have agreed to be listed.

Compliance checklist before launch: `docs/COMPLIANCE.md`.

## Deploy
**Free option (recommended):** an Oracle Cloud Always Free Ubuntu VM plus a free .me domain from the GitHub Student Developer Pack. Copy this folder to the server and run `sudo bash deploy/setup.sh yourdomain.me you@email.com`. It installs Node 22 and Caddy (automatic HTTPS), runs AMSA as a service, opens the firewall and schedules daily backups. Run the same command again to update.

Camera and microphone need **HTTPS**. All of these provide it:
- **Railway** or **Fly.io**: deploy this folder (the Dockerfile is included) and attach a volume at `/data`.
- **Render**: a Web Service with start command `node server.js`, plus a persistent disk at `/data` with `DATA_DIR=/data`. Without a disk, accounts are wiped on each deploy.
- **Any VPS**: `docker build -t amsa . && docker run -p 80:3000 -v amsa-data:/data amsa`, behind Caddy or Nginx for HTTPS.
- **Static hosting only** (Netlify, GitHub Pages): works, but in **guest mode** only (no accounts, data stays in the browser).

Not built yet: password-reset emails (needs an email provider such as Resend or SES) and email verification.

## Assessment flow
Before starting, users are asked to **read each question and all five options aloud, then say their answer** ("My answer is: Sometimes") and tap it.
The microphone records **automatically for the whole assessment**. There's no button, and each question gets its own clip (going Back re-records that question).
Each clip goes through the MFCC voice model. The face CNN runs throughout.

## Amy (js/amy.js)
An on-device conversational guide. Nothing typed is sent anywhere.
- **Safety first:** every message is checked for crisis or abuse language before anything else, then Amy follows up with "Are you safe right now?"
- **Understands:** about 60 intents, including greetings, "how are you", time, date, maths, name memory, AMSA/face/voice/privacy explanations, results and streaks, breathing, grounding, anxiety, sadness, loneliness, stress, exams, sleep, motivation, relationships, anger, self-esteem, affirmations, jokes, and navigation.
- **Robust to typing:** a slang table ("r u", "wat", "hru", "tike") plus typo-tolerant fuzzy matching, and context for yes/no and "another one" follow-ups.
- Add new skills by appending an entry to the `I` array (`k` = trigger phrases, `r` = reply).

## How the fusion works
- Questionnaire index = score/40×100 (weight 60%). Facial and vocal distress indices, 0–100, carry 20% each (weights are renormalised if a signal is missing).
- **Safety-first rule:** face and voice can *raise* the reported state, never lower it below the questionnaire band. Any non-zero answer on the self-harm item gives "Support Recommended Now", a red flag and crisis resources, shown immediately during the questionnaire as well.

## Voice model (trained, v2)
`models/voice/voice-model.json` is an **ensemble of 5 MLPs** (89 → 256 → 128 → 6) on the v2 voice features, trained on **CREMA-D**: 7,441 clips from 91 actors, six emotions, ODbL licence (commercial use allowed with attribution). Every clip is used twice: clean, and with room noise (white/pink/brown, 10–30 dB SNR) plus a random microphone tone, so the model copes with home recordings. Weights are stored as float16 (775 KB).

Evaluation is **speaker-independent**: 13 actors (1,066 clips) are held out completely; model settings were chosen on a separate validation group.

| Metric (unseen speakers) | v1 (35 features, 1 MLP) | **v2 (89 features, 5-MLP ensemble)** |
|---|---|---|
| 6-emotion accuracy | 48.8% | **54.6%** (chance 16.7%) |
| Negative (sad/fearful/angry/disgust) vs neutral/happy, which is what AMSA uses | 72.6% | **76.2%** |
| Same test clips with room noise + mic colouring | 43.0%* | **52.4%** (negative-vs-other 73.9%) |

\* v1 setup re-trained in the same framework for a like-for-like noisy comparison.

v2 features add MFCC dynamics, 24 Bark-band loudness levels, spectral shape (roll-off, spread, slope, crest, variability), pitch range/slope/movement, loudness range/movement/shimmer, speaking rate and voicing rhythm. The browser computes both vectors; a model declares which it uses by its input size, so v1 models still load.

These are acted emotions. Expect lower accuracy on natural speech, so voice stays a supporting signal (15%).

Retrain:
```bash
cd training && npm install
# CREMA-D WAVs in ../data/cremad (github.com/CheyneyComputerScience/CREMA-D, AudioWAV)
node extract-features.mjs ../data/cremad feats0.jsonl 0 2 & node extract-features.mjs ../data/cremad feats1.jsonl 1 2; wait
python3 train_voice_v2.py feats0.jsonl feats1.jsonl --split split.json --alpha 0.03 --out ../models/voice/voice-model.json
```
`split.json` lists the validation and test speakers (the same held-out actors as v1). `train-voice-model.mjs` (v1, pure JavaScript) is kept for reference.

## Accuracy upgrades (December 2026)
| Change | Evidence |
|---|---|
| Voice model v2 (above) | 48.8% → 54.6% on unseen speakers; 43.0% → 52.4% with noise |
| Anti-aliased resampling of browser audio (48 kHz → 16 kHz) | Before, hiss and "s" sounds above 8 kHz folded into the speech band. Feature mismatch vs the 16 kHz original: 105% → 32% (`tests/resample_unit.js`) |
| Face detector input 224 → 416 px | Detection confidence on the test video 0.48 → 0.77, so far fewer missed faces and better-framed crops |
| Expression readings averaged with the mirrored face (test-time augmentation) and taken ~3×/s instead of ~2×/s | Steadier per-question expression estimates |
| 15 analyses/s on devices that manage a frame in under 40 ms (else 10/s) | Blinks caught 96.9% → 99.7% in simulation (`tests/blink_fps_unit.js`) |
| Heart-rate samples once per camera frame at its capture time (`requestVideoFrameCallback`), 30/s fallback | No duplicated frames; same accuracy on test videos (72 → 71.5 bpm, 80 → 80.0 bpm), no false readings on a still photo |
| Hands every 2nd frame, shoulders every 3rd, as before | Unchanged by the move to a background thread |

## Before a public / commercial launch
- **Licensing:** CORE-10 and YP-CORE are © CORE System Trust. They are free to use unchanged, but check their terms for commercial use. **WHO-5 is CC BY-NC-SA (non-commercial)**, so get permission or drop it for a paid product.
- **Regulation:** in India, an app that claims to assess mental state may fall under CDSCO Software as a Medical Device rules. Keep the "not a diagnosis" positioning and have a lawyer review the Terms and Privacy text. Mental-health data is sensitive personal data under the DPDP Act 2023.
- **Voice data:** the bundled model uses CREMA-D (ODbL). Keep the attribution in the Privacy notice. RAVDESS is non-commercial unless licensed.
- **Validation:** facial-expression and voice-tone signals are not validated markers of mental health. Before you claim accuracy, run a study against clinician ratings.

## Structure
```
server.js             accounts API + static server (Node, SQLite)
index.html            UI, styles and markup
js/auth.js            sign in / sign up / guest mode, server sync
js/report.js          clinician PDF reports
js/features.js        reminders, booking, organisations, research consent
js/i18n.js            English / Hindi interface
lib/features.js       server: consents, push, orgs, bookings, admin, research export
admin.html            operator console
docs/                 COMPLIANCE.md, VALIDATION_STUDY.md
js/amy.js             Amy conversational guide
js/app.js             app logic (assessment, fusion, dashboard, self-tests, Amy)
js/voice-features.js  MFCC + prosody extraction, v1 and v2 vectors, ensemble predict (shared with training)
js/vision.js          main-thread runtime: background vision worker, frame pump, warm-up
js/vision-engine.js   face CNN + Behaviour Marker models (runs in js/vision-worker.js)
js/rewards.js         AMSA coins, planets, shop catalogue (pure rules tested in tests/rewards_unit.js)
js/space.js, js/space-art.js   My Rocket screens and original SVG artwork
js/calm.js            Calm Corner exercises and generated sounds
js/games.js           Mind Games
js/iq.js              reasoning test: puzzle generators, adaptive IRT scoring, UI
models/face/          face-api CNN weights
models/voice/         trained voice model goes here
vendor/               face-api.js 1.7.15, Meyda 5.6.3, Chart.js 4.6.2, jsPDF 4.2.1 (vendored, offline-capable)
sw.js, manifest.json  PWA (installable, works offline)
training/             voice model training: extract-features.mjs + train_voice_v2.py (v2), train-voice-model.mjs (v1)
```

# AMSA: compliance checklist before a public or commercial launch

This is a working checklist, not legal advice. Have an Indian health-tech lawyer review it before launch.
✅ = built into the app · 🟡 = partly done · ⬜ = you need to do this

## 1. Data protection: Digital Personal Data Protection Act, 2023 (DPDP) and DPDP Rules
| Requirement | Status | Where |
|---|---|---|
| Clear notice of what is collected and why | ✅ | Privacy & Consent page; sign-up |
| Consent before processing, specific and separate for each purpose | ✅ | Terms, guardian, research, organisation sharing, counsellor sharing and push reminders are separate opt-ins |
| Record of consent (what, when, which version) | ✅ | `users.consents` (type, granted, version, timestamp); Profile → "My consent history" |
| Withdraw consent as easily as giving it | ✅ | Profile toggles, leave organisation, turn off reminders |
| Verifiable parental consent for under-18s | 🟡 | Guardian checkbox only. **DPDP Rules require *verifiable* consent.** Add a guardian email or OTP verification step before launch |
| Data minimisation | ✅ | Audio and video never leave the device; the server stores scores only |
| Right to access and erasure | ✅ | Export (JSON and PDF), delete account (cascades to all data) |
| Grievance Officer contact | ⬜ | Fill in the placeholder in the Privacy page |
| Security safeguards | ✅/⬜ | scrypt hashing, HttpOnly cookies, rate limiting, CSRF check, HSTS on HTTPS. **Still to do:** encrypted backups, server hardening, access logs, a breach-response plan (72-hour notice to the Data Protection Board) |
| No tracking or targeted ads to children | ✅ | No analytics or ad SDKs are included. Keep it that way |
| Data residency | ⬜ | Host in an Indian region (AWS Mumbai, GCP Delhi) to simplify cross-border questions |

## 2. Licences for third-party content
| Item | Licence | Action |
|---|---|---|
| CORE-10, YP-CORE | © CORE System Trust: free to use, **must not be changed**, conditions on commercial use | ⬜ Email CST for written permission for commercial or app use, and request official Hindi and regional translations |
| WHO-5 | CC BY-NC-SA 3.0 IGO (**non-commercial**) | ⬜ Get WHO permission, or remove WHO-5 from paid tiers |
| Mini-IPIP | Public domain | ✅ |
| CREMA-D (voice model training data) | ODbL 1.0, commercial use allowed with attribution | ✅ Attribution in the Privacy page |
| RAVDESS (not used) | CC BY-NC-SA | Only with a commercial licence |
| face-api.js, Meyda, Chart.js, jsPDF | MIT | ✅ Keep the licence files |
| Human (behaviour markers) and its bundled models: BlazeFace, FaceMesh, Iris, HandTrack, MoveNet | MIT (library); models originate from Google MediaPipe / TensorFlow (Apache 2.0) | ✅ `vendor/human.LICENSE` kept; credit in the Privacy page |
| Rocket, planet, furniture and coin artwork; IQ puzzles; calm sounds | Original to AMSA (drawn and generated in code) | ✅ No third-party art, sounds or test items. The rocket-and-planets idea is a general game mechanic; don't use other products' names, characters or artwork |

## 3. Medical-device regulation (CDSCO)
India regulates **Software as a Medical Device** under the Medical Devices Rules, 2017. Software that *diagnoses* or *screens for disease* can be a regulated device.
- ✅ AMSA is positioned as **wellbeing tracking and self-reflection**, with "not a diagnosis" statements throughout and a report "for review by a qualified clinician".
- ⬜ Get a regulatory opinion before marketing it as a screening or diagnostic tool, or before selling it to hospitals as a clinical tool.
- ⬜ Avoid marketing claims like "detects depression" or "diagnoses anxiety" unless you pursue CDSCO registration.
- ✅ Behaviour markers are presented as **observations** ("blinking more than your usual"), never as signs of a condition. Keep it that way in ads and the deck until the validation study is done.
- ⚠️ **Camera heart rate is the closest AMSA comes to a medical measurement.** Keep calling it an approximate wellbeing signal, never a medical-grade pulse reading, and keep the "not reliable" fallback. Early warnings say "something may be changing", never "you may have depression".
- ⬜ Behaviour markers are biometric-style data about a person's body. They are processed on the device and only summary numbers are saved, but list them explicitly in the privacy notice for DPDP purposes (done in-app) and in any organisation contract.

### Coins, calm exercises, games and the IQ test (added December 2026)
- ✅ **Rewards never depend on answers or scores.** Coins come from engaging (checking in, exercises, games), so there is no incentive to answer a questionnaire a certain way. No leaderboards or social comparison; streaks only ever add bonuses and planets unlock by total days, so a missed day never costs anything. Keep it that way: no loss-based streak mechanics, no paid coins, no ads.
- ✅ Coins have **no monetary value** and cannot be bought, sold or exchanged. If you ever add purchases, review consumer-protection and gaming rules first, and never sell coins to under-18s.
- ✅ Calm exercises are described as relaxation techniques, **not treatment**; 4-7-8 and muscle relaxation show cautions (light-headedness, heart or lung conditions, pregnancy, injuries). A very tense rating after an exercise points to Amy, a trusted person or "Get help now".
- ✅ Mind games are labelled "for fun, not a test or a diagnosis". Don't market them as brain training that improves mental health (the evidence for transfer is weak).
- ✅ The **IQ test is an estimate, not a clinical IQ assessment**: shown as a range, ages 16+ only (younger users get a puzzle count), with plain caveats about mood, sleep and test anxiety, flagged when answers look rushed, and **excluded from doctor and period reports**. Don't call it a "certified" or "official" IQ test, and don't let organisations see individual results.
- ⬜ Before advertising IQ numbers, calibrate puzzle difficulty on real data and publish the method (see `docs/VALIDATION_STUDY.md`).
- ✅ New synced settings (`activity`, `space`, `games`, `calmLog`) contain no audio or video; the calm log holds before/after ratings (1–5). They are deleted with the account like everything else.

## 4. Clinical safety
- ✅ The risk item triggers immediate support (Tele-MANAS 14416, 112, Childline 1098 for under-18s), and Amy screens for crisis language.
- ⬜ Appoint a clinical safety lead (a psychiatrist or clinical psychologist) to review content, the risk pathway and escalation.
- ⬜ Decide whether partner counsellors are alerted when a booking includes an endorsed risk item. The admin console flags these in red.
- ⬜ Have every listed counsellor's RCI/NMC registration verified and a contract in place.

## 5. Research
- ✅ Separate opt-in research consent, pseudonymised export (HMAC IDs, month-only dates, age bands).
- ⬜ Get **Institutional Ethics Committee** approval and follow the ICMR National Ethical Guidelines (2017) before any study. See `docs/VALIDATION_STUDY.md`.

## 6. App stores (if you wrap it as an app)
- ⬜ Google Play Health apps declaration and the mental-health content policy; Apple guideline 1.4.1 (medical apps need disclosures).

# AMSA validation study: outline protocol

**Why:** this is the most valuable thing for users, clinicians and investors. Real accuracy numbers on real people replace claims with evidence.

## Question
How well does AMSA's combined index (questionnaire, face, voice and behaviour markers) agree with a clinician's assessment of psychological distress, and do face, voice and behaviour markers add anything beyond the questionnaire alone?

## Design
- **Setting:** 1–2 partner sites, such as a college counselling centre and a corporate EAP.
- **Participants:** about 200 adults (17+), consenting, recruited regardless of distress level. Exclude people in acute crisis (refer them to care).
- **Procedure:** each participant completes an AMSA assessment (camera and microphone on) and, within 48 hours, a structured clinical interview by a blinded psychologist, e.g. MINI 7.0, plus PHQ-9 and GAD-7 as reference measures.
- **Consent:** written informed consent, plus AMSA's in-app research opt-in. Under-18s only in a later phase with guardian consent and assent.
- **Approvals:** Institutional Ethics Committee, and CTRI registration if required.

## Data
- AMSA → Admin → "Download research CSV" (pseudonymised; consenting users only).
- Link to clinician ratings through a site-held key file, never stored in AMSA.

## Analysis
1. Agreement of the CORE-10 total with clinician-rated caseness (ROC AUC, sensitivity and specificity at cut-off 11).
2. **Incremental value:** compare models with questionnaire only, + face, + voice, and + behaviour markers (AUC difference, net reclassification). Test each behaviour marker separately (blink rate, looking away, eyelid droop, expressiveness, brow furrowing, lip pressing, head movement, hand-to-face touching, posture, answer delay, speaking rate, pauses, hesitation sounds, voice steadiness, answer changes, camera heart rate) against PHQ-9, GAD-7 and the clinician rating, and test whether change from a person's own baseline predicts better than absolute values.
3. **Learn the weights:** replace the fixed 60/20/20 (or 60/15/15/10 with behaviour markers) weighting with weights fitted on this data (logistic regression with cross-validation).
4. Fairness: performance by gender, age band and language.
5. **Behaviour-marker model:** with this labelled dataset, train a model that maps the markers to clinician-rated distress, replacing the current heuristic ranges. This is AMSA's own, legally clean dataset of Indian users.
6. Retrain the voice model on consented natural speech from the study, if participants opt in to audio donation under a separate consent.

7. **Camera heart rate check:** in a subgroup, record a finger pulse oximeter during the assessment and report the agreement (mean absolute error, Bland-Altman) and how often AMSA declines to give a reading.
8. **Early warnings:** follow participants for 8 weeks with weekly AMSA and fortnightly PHQ-9; measure how often an early warning comes before a clinically meaningful worsening (sensitivity, false-alarm rate).

## Outputs
A preprint or paper, real accuracy figures for the website and investor deck, and learned fusion weights in the next AMSA release.

## Add-on: calibrating the IQ estimate and checking real-world signal accuracy
**IQ test.** Every completed test saves item-level answers (puzzle type, design difficulty, right/wrong, time, time-out) with the result, under the participant's research consent.
1. Collect ≥ 500 completed tests from adults (16+), spread across age bands and education levels.
2. Fit a 2PL/3PL item response model to the puzzle *features* (rules, cell counts, mirror distractors, series family), replacing the design-based difficulty formula in `js/iq.js`.
3. Norm by age band against a reference measure administered in the same session with permission (e.g. ICAR-16, public-domain items; or a licensed short-form test), so 100/15 is anchored to a real population rather than assumed.
4. Report test-retest reliability (2–4 weeks apart) and the practice effect, and adjust the retest note accordingly.
Until then the app shows a wide range, calls the number an estimate, and keeps it out of clinical reports.

**Face, voice and behaviour in the wild.** The voice model's 54.6% is on acted speech (CREMA-D). In the pilot, ask participants to rate their current mood on a 1–5 scale before the assessment, then compare voice and face indices with those ratings and with CORE-10 scores (Spearman correlation, by age band and device type). Record device, browser, lighting and noise conditions so accuracy can be reported for each.

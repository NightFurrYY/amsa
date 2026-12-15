/* AMSA interface language: English / हिन्दी.
 * The CORE-10 / YP-CORE items stay in English: they are licensed, validated instruments and only an
 * official translation from the CORE System Trust may be used. Add more languages by adding a column.
 */
'use strict';
const I18N = [
  // [selector, Hindi, html?]
  ['.help-btn', 'अभी मदद लें'],
  ['.dash-btn .lbl', 'डैशबोर्ड'],
  ['#homeScreen .hero h2', 'खुद को समझें।<br>हर दिन एक नई सीख।', 1],
  ['#homeScreen .hero p', '10 सवालों का एक छोटा चेक-इन, जो आपके चेहरे के भाव और आवाज़ के लहजे को भी समझता है। आपको अपनी भलाई की एक पूरी तस्वीर मिलती है, और डैशबोर्ड हर दिन आपकी प्रगति दिखाता है।'],
  ['#homeScreen .hero-actions .primary', '🧠 AMSA जाँच शुरू करें'],
  ['#homeScreen .hero-actions .secondary', '✨ खुद को जानें'],
  ['#homeCheckinTitle', 'आज आप कैसा महसूस कर रहे हैं?'],
  ['#homeCheckinSub', 'एक टैप से आज का मूड डैशबोर्ड में सेव हो जाएगा।'],
  ['.amy-welcome h3', 'नमस्ते, मैं Amy हूँ 👋'],
  ['.amy-welcome p', 'मैं आपकी AMSA गाइड हूँ। मैं जाँच में आपकी मदद कर सकती हूँ, नतीजे समझा सकती हूँ, या आपके साथ दो मिनट की साँस वाली एक्सरसाइज़ कर सकती हूँ। मैं थेरेपिस्ट नहीं हूँ, लेकिन सही लोगों तक पहुँचने में मदद कर सकती हूँ।'],
  ['.amy-welcome button', 'Amy से बात करें'],
  ['#behaviourCard h3', '🧍 व्यवहार संकेत'],
  ['.beh-info-btn', 'व्यवहार संकेत क्या हैं?'],
  ['.beh-optin span', 'साथ में <b>व्यवहार संकेत</b> भी देखें: पलकें झपकना, आप कहाँ देखते हैं, चेहरे का तनाव, सिर की हलचल, चेहरे को हाथ लगाना, बैठने का तरीका, आप कैसे बोलते और जवाब देते हैं, और कैमरे से आपकी धड़कन। यह सब इसी डिवाइस पर मापा जाता है और सिर्फ़ संख्याओं के रूप में सेव होता है। इससे बैटरी थोड़ी ज़्यादा लगती है। <a href="#" onclick="openBehaviourInfo();return false">ये क्या हैं?</a>', 1],
  ['#behaviourInfo h2', '🧍 व्यवहार संकेत'],
  ['#behaviourInfo .test-head p', 'AMSA जाँच के दौरान आपकी बॉडी लैंग्वेज कैसे पढ़ता है, और इससे क्या पता चल सकता है और क्या नहीं।'],
  ['.home-section-title', 'अपनी निजी जगह देखें'],
  ['.feature-card.purple h3', 'AMSA मल्टी-मोडल<br>जाँच', 1],
  ['.feature-card.purple p', 'प्रश्नावली, चेहरे के भाव और आवाज़ के लहजे का विश्लेषण, सब मिलाकर एक नतीजा।'],
  ['.feature-card.blue h3', 'आपका रोज़ का<br>डैशबोर्ड', 1],
  ['.feature-card.blue p', 'समय के साथ मूड, भलाई और जाँच के रुझान, साथ में साप्ताहिक सारांश और आपकी स्ट्रीक।'],
  ['.feature-card.pink h3', 'सेल्फ़-टेस्ट से<br>खुद को जानें', 1],
  ['.feature-card.pink p', 'व्यक्तित्व, भलाई, आत्म-जागरूकता, रिश्ते और फ़ोकस, हर टेस्ट पर साफ़ लिखा है कि वह मान्य है या सिर्फ़ सोचने के लिए।'],
  ['.feature-card.yellow h3', 'हर दिन एक<br>ख़ास विचार', 1],
  ['.feature-card.yellow p', 'रोज़ का एक छोटा सवाल, जो आपको रुककर अपने पैटर्न समझने में मदद करता है।'],
  ['.trust-item:nth-child(1)', '<strong>🔒 आपके डिवाइस पर ही</strong>वीडियो और आवाज़ का विश्लेषण आपके ब्राउज़र में होता है, कुछ भी अपलोड नहीं होता', 1],
  ['.trust-item:nth-child(2)', '<strong>🧪 प्रमाण पर आधारित</strong>CORE-10, YP-CORE, WHO-5 और Mini-IPIP, स्रोतों के साथ', 1],
  ['.trust-item:nth-child(3)', '<strong>💛 इंसान पहले</strong>यह निदान या आपातकालीन सेवा नहीं है', 1],
  // drawer
  ['#drawer button[onclick="goHome()"]', '<span>🏠</span> होम', 1],
  ['#drawer button[onclick="showAssessmentIntro()"]', '<span>🧠</span> AMSA जाँच', 1],
  ['#drawer button[onclick="showSection(\'dashboard\')"]', '<span>📊</span> रोज़ का डैशबोर्ड', 1],
  ['#drawer button[onclick="showSection(\'support\')"]', '<span>🩺</span> विशेषज्ञ से बात करें', 1],
  ['#drawer button[onclick="showSection(\'org\')"]', '<span>🏫</span> संस्थानों के लिए AMSA', 1],
  ['#drawer button[onclick="showSection(\'tests\')"]', '<span>🪞</span> खुद को जानें', 1],
  ['#drawer button[onclick="showSection(\'insights\')"]', '<span>📖</span> आज का विचार', 1],
  ['#drawer button[onclick="openAmy();closeDrawer()"]', '<span>💬</span> Amy से बात करें', 1],
  ['#drawer button[onclick="openHelp();closeDrawer()"]', '<span>🆘</span> अभी मदद लें', 1],
  ['.menu-note', 'AMSA आपको बताता है कि आप कैसे हैं। यह कोई मेडिकल निदान नहीं है।'],
  // dashboard
  ['#dashboardSection .section-hero .badge', 'आपका रोज़ का डैशबोर्ड'],
  ['#remindersCard h3', '🔔 रिमाइंडर'],
  ['#remindersCard .sub', 'एक छोटी याद दिलाने से आदत बनी रहती है'],
  ['button[onclick="downloadCalendar()"]', '📅 मेरे कैलेंडर में जोड़ें'],
  ['#moodCardTitle', 'मूड और ऊर्जा'], ['#moodCardSub', 'रोज़ के चेक-इन, पिछले 30 दिन'], ['#checkinCardTitle', 'आज का चेक-इन'],
  ['label[for="energyIn"]', 'ऊर्जा <b id="energyVal">3</b>/5', 1],
  ['label[for="stressIn"]', 'तनाव <b id="stressVal">3</b>/5', 1],
  ['label[for="sleepIn"]', 'नींद (घंटे)'],
  ['button[onclick="saveCheckin()"]', 'आज का चेक-इन सेव करें'],
  ['button[onclick="downloadPeriodReport(7)"]', '📄 7 दिन की रिपोर्ट (PDF)'],
  ['button[onclick="downloadPeriodReport(30)"]', '📄 30 दिन की रिपोर्ट (PDF)'],
  // auth
  ['#tabLogin', 'साइन इन'],
  ['#tabSignup', 'खाता बनाएँ'],
  ['label[for="loginEmail"]', 'ईमेल'], ['label[for="loginPassword"]', 'पासवर्ड'], ['#loginBtn', 'साइन इन करें'],
  ['label[for="suName"]', 'पूरा नाम'], ['label[for="suDob"]', 'जन्म तिथि'], ['label[for="suEmail"]', 'ईमेल'],
  ['label[for="suPassword"]', 'पासवर्ड'], ['label[for="suConfirm"]', 'पासवर्ड दोबारा लिखें'], ['#signupBtn', 'मेरा खाता बनाएँ'],
  ['.auth-hero h2', 'हर दिन, खुद से जुड़ें।'],
  ['.auth-hero > p', '5 मिनट की जाँच, जिसमें मान्य प्रश्नावली के साथ चेहरे के भाव और आवाज़ का विश्लेषण शामिल है। आपका निजी डैशबोर्ड समय के साथ आपकी स्थिति दिखाता है।'],
  ['.auth-alt .linkish', 'बिना खाते के आगे बढ़ें →'],
  ['.auth-alt small', 'गेस्ट डेटा सिर्फ़ इसी डिवाइस पर रहता है।'],
  // assessment
  ['#agePanel > h2', 'शुरू करने से पहले'],
  ['.how-to h3', '🎙 जवाब कैसे दें'],
  ['.how-to ol', '<li><b>सवाल ज़ोर से पढ़ें।</b></li><li><b>पाँचों विकल्प ज़ोर से पढ़ें</b>, “Not at all” से “Most or all of the time” तक।</li><li><b>अपना चुना हुआ विकल्प बोलें</b>, जैसे “My answer is: Sometimes”, फिर उस पर टैप करें।</li>', 1],
  ['.how-to p', 'पूरी जाँच के दौरान आपकी आवाज़ अपने-आप रिकॉर्ड होती है, कुछ दबाना नहीं है। शांत कमरे में सामान्य गति से बोलें और चेहरा कैमरे के फ़्रेम में रखें। <b>नोट:</b> प्रश्नावली अंग्रेज़ी में है, क्योंकि यह एक मान्य क्लिनिकल टेस्ट है और इसके आधिकारिक अनुवाद के बिना इसे बदला नहीं जा सकता।', 1],
  ['#continueButton', 'आगे बढ़ें →'],
  ['#backButton', '← पीछे'],
  ['.controls .danger', 'जाँच रोकें'],
  // results
  ['.analysis-header h2', 'जाँच के नतीजे'],
  ['.report-cta button', '📄 अपने डॉक्टर के लिए रिपोर्ट डाउनलोड करें'],
  ['.report-cta span', 'आपके जवाब, स्कोर और संकेतों वाली PDF, जिसमें आपके मनोचिकित्सक या मनोवैज्ञानिक के नोट्स के लिए जगह है।'],
  ['.state-title', 'आपकी भलाई की तस्वीर'],
  ['#safetyAlert h2', '💛 आपको यह अकेले नहीं सहना है'],
  // support / org
  ['#supportSection .section-hero h2', 'आपको सब कुछ अकेले नहीं सुलझाना है।'],
  ['#supportSection .section-hero p', 'काउंसलर के साथ सेशन बुक करें और अपनी AMSA रिपोर्ट साथ ले जाएँ, ताकि पहली बातचीत सही जानकारी से शुरू हो।'],
  ['#orgSection .section-hero h2', 'पूरे कॉलेज या टीम की भलाई के लिए।'],
  ['#helpModal h2', 'अभी मदद लें'],
  // coins & rocket, calm corner, mind games, IQ test
  ['#funTitle', 'बेहतर महसूस करें, मज़े करें'],
  ['.feature-card.space h3', 'मेरा रॉकेट और<br>AMSA सिक्के', 1],
  ['.feature-card.space p', 'हर दिन चेक-इन करके सिक्के कमाएँ। अपना रॉकेट बनाएँ, उसका केबिन सजाएँ और नए ग्रहों पर उड़ें।'],
  ['.feature-card.mint h3', 'शांति<br>कोना', 1],
  ['.feature-card.mint p', 'गाइडेड साँस, ग्राउंडिंग, मांसपेशियों को आराम, बॉडी स्कैन और शांत आवाज़ें, एक से दस मिनट तक।'],
  ['.feature-card.peach h3', 'माइंड<br>गेम्स', 1],
  ['.feature-card.peach p', 'याददाश्त, ध्यान और एकाग्रता के लिए पाँच हल्के-फुल्के गेम। दिमाग़ के लिए एक अच्छा छोटा ब्रेक।'],
  ['.feature-card.lilac h3', 'IQ<br>टेस्ट', 1],
  ['.feature-card.lilac p', '18 अनुकूल पहेलियाँ: पैटर्न, संख्याएँ और आकृतियाँ। एक ईमानदार सीमा के साथ अनुमानित IQ पाएँ।'],
  ['#drawer button[onclick="showSection(\'space\')"]', '<span>🚀</span> मेरा रॉकेट और सिक्के', 1],
  ['#drawer button[onclick="showSection(\'calm\')"]', '<span>🌿</span> शांति कोना', 1],
  ['#drawer button[onclick="showSection(\'games\')"]', '<span>🎮</span> माइंड गेम्स', 1],
  ['#drawer button[onclick="showSection(\'iq\')"]', '<span>🧩</span> IQ टेस्ट', 1],
  ['.space-hero h2', 'अपना रॉकेट बनाएँ। आकाशगंगा घूमें।'],
  ['.space-hero p', 'अपना ख़याल रखने वाला हर दिन आपको AMSA सिक्के देता है। इन्हें अपने रॉकेट और उसके केबिन पर खर्च करें, और चेक-इन के दिन बढ़ने पर नए ग्रह पर उड़ें।'],
  ['.space-wallet small', 'AMSA सिक्के'],
  ['#spTabs button[data-tab="rocket"] span', 'रॉकेट'], ['#spTabs button[data-tab="cabin"] span', 'केबिन'], ['#spTabs button[data-tab="map"] span', 'तारों का नक्शा'],
  ['#spTabs button[data-tab="shop"] span', 'दुकान'], ['#spTabs button[data-tab="earn"] span', 'सिक्के कमाएँ'],
  ['.calm-hero h2', 'एक गहरी साँस लें। आप कर सकते हैं।'],
  ['.calm-hero p', 'छोटे अभ्यास जो शरीर को शांत और मन को स्थिर करते हैं। पहले और बाद में अपनी स्थिति बताएँ ताकि पता चले कि आपको क्या मदद करता है। हर पूरा अभ्यास 5 AMSA सिक्के देता है (दिन में 3 तक)।'],
  ['.games-hero h2', 'आपके दिमाग़ के लिए हल्की कसरत।'],
  ['.games-hero p', 'याददाश्त, ध्यान और एकाग्रता के छोटे गेम। ये मज़े और अच्छे ब्रेक के लिए हैं, टेस्ट या निदान नहीं। हर पूरा गेम 2 AMSA सिक्के देता है (दिन में 5 तक)।'],
  ['.iq-hero h2', 'आप कैसे सोचते हैं?'],
  ['.iq-hero p', 'मौलिक पहेलियों वाला अनुकूल तर्क-क्षमता टेस्ट: पैटर्न, संख्याएँ और आकृतियाँ। आपको एक ईमानदार सीमा के साथ अनुमानित IQ और पहेली के प्रकार के हिसाब से विवरण मिलता है। 16 साल और उससे ऊपर के लिए।'],
  ['footer', 'AMSA © 2026 · मेडिकल डिवाइस नहीं · <a href="#" onclick="openHelp();return false" style="color:inherit">अभी मदद लें</a>', 1]
];

let LANG = (() => { try { return localStorage.getItem('amsa.lang') || 'en'; } catch (e) { return 'en'; } })();
function applyLang() {
  document.documentElement.lang = LANG === 'hi' ? 'hi' : 'en';
  for (const [sel, hi, html] of I18N) {
    document.querySelectorAll(sel).forEach(el => {
      if (el.dataset.en === undefined) el.dataset.en = html ? el.innerHTML : el.textContent;
      const v = LANG === 'hi' ? hi : el.dataset.en;
      if (html) el.innerHTML = v; else el.textContent = v;
    });
  }
  const b = document.getElementById('langBtn'); if (b) b.textContent = LANG === 'hi' ? 'EN' : 'हिं';
}
function toggleLang() {
  LANG = LANG === 'hi' ? 'en' : 'hi';
  try { localStorage.setItem('amsa.lang', LANG); } catch (e) { }
  applyLang(); if (typeof personaliseHome === 'function' && typeof Auth !== 'undefined' && Auth.mode) personaliseHome();
  if (typeof renderFeature === 'function' && typeof SECTIONS !== 'undefined') { const cur = Object.keys(SECTIONS).find(k => document.getElementById(SECTIONS[k])?.style.display === 'block'); if (cur) renderFeature(cur); }
  toast(LANG === 'hi' ? 'भाषा: हिन्दी (प्रश्नावली अंग्रेज़ी में रहेगी)' : 'Language: English');
}
document.addEventListener('DOMContentLoaded', applyLang);
if (document.readyState !== 'loading') applyLang();

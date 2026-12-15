/* Amy — Artificial Mental Yielder. AMSA's on-device guide.
 * Intent engine: text normalisation (slang + typos) -> fuzzy keyword scoring -> context-aware replies.
 * Safety first: crisis language is checked before anything else, on every message.
 * Nothing typed here leaves the device.
 */
'use strict';
(function () {
  /* ---------------- memory & context ---------------- */
  const mem = {
    get name() { return store.get('amy.name', null); },
    set name(v) { store.set('amy.name', v); }
  };
  const ctx = { expect: null, offer: null, last: null, turns: 0 };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const nm = () => mem.name ? ', ' + mem.name : '';

  /* ---------------- normalisation ---------------- */
  const SLANG = {
    u: 'you', r: 'are', ur: 'your', urs: 'yours', y: 'why', n: 'and', k: 'ok', kk: 'ok', okk: 'ok', okay: 'ok', pls: 'please', plz: 'please',
    thx: 'thanks', thnx: 'thanks', ty: 'thanks', tq: 'thanks', thanku: 'thanks', thankyou: 'thanks', im: 'i am', ive: 'i have', id: 'i would',
    dont: 'do not', cant: 'cannot', wont: 'will not', didnt: 'did not', doesnt: 'does not', isnt: 'is not', wanna: 'want to', gonna: 'going to',
    gotta: 'got to', wat: 'what', wht: 'what', wut: 'what', whats: 'what is', hw: 'how', hows: 'how is', b4: 'before', '2day': 'today', tmrw: 'tomorrow',
    tmr: 'tomorrow', ppl: 'people', bcz: 'because', bcoz: 'because', cuz: 'because', coz: 'because', becoz: 'because', abt: 'about', rn: 'right now',
    idk: 'i do not know', hru: 'how are you', wbu: 'what about you', hbu: 'how about you', sup: 'what is up', wassup: 'what is up', wyd: 'what are you doing',
    gm: 'good morning', gn: 'good night', bf: 'boyfriend', gf: 'girlfriend', bday: 'birthday', msg: 'message', pic: 'picture', luv: 'love', lol: 'haha',
    lmao: 'haha', hlo: 'hello', helo: 'hello', hii: 'hi', hiii: 'hi', heyy: 'hey', heyyy: 'hey', yeah: 'yes', yep: 'yes', yup: 'yes', ya: 'yes', yah: 'yes',
    nah: 'no', nope: 'no', tym: 'time', tyme: 'time', tike: 'time', tiem: 'time', tume: 'time', tine: 'time', tim: 'time', dte: 'date', nmae: 'name', naem: 'name', jok: 'joke', jokes: 'joke', hpw: 'how', hoe: 'how', yuo: 'you', helo: 'hello', thnks: 'thanks', thanx: 'thanks', slep: 'sleep', da: 'the', dis: 'this', dat: 'that', wid: 'with', d: 'the', sry: 'sorry', srry: 'sorry'
  };
  function normalise(raw) {
    return raw.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9+\-*/().:\s]/g, ' ')
      .split(/\s+/).filter(Boolean).map(w => SLANG[w] || w).join(' ').replace(/\s+/g, ' ').trim();
  }
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  // a keyword token matches an input token exactly, as a prefix (4+ chars), or within 1 typo (4+ chars)
  // 1 = exact, 0.75 = fuzzy (prefix for 5+ chars, or one typo for 4+ chars with the same first letter), 0 = no match
  const tokMatch = (k, w) => k === w ? 1 : (k.length >= 5 && w.startsWith(k)) || (k.length >= 5 && k[0] === w[0] && lev(k, w) <= 1) ? 0.75 : 0;
  function phraseScore(phrase, words) {
    const ks = phrase.split(' ');
    let pos = 0, sum = 0;
    for (const k of ks) {
      let found = -1, wgt = 0;
      for (let i = pos; i < words.length; i++) { const m = tokMatch(k, words[i]); if (m) { found = i; wgt = m; break; } }
      if (found < 0) return 0;
      pos = found + 1; sum += wgt;
    }
    return ks.length * sum; // longer, exact phrases are more specific
  }

  /* ---------------- safety ---------------- */
  const CRISIS = /(suicid|kill (my ?self|me)|end (it all|my life|my self|myself|everything)|want(ed)? to die|wanna die|wish (i was|i were|to be) dead|do not want to (live|be alive|be here|exist|wake up)|hurt(ing)? my ?self|harm(ing)? my ?self|self ?harm|cut(ting)? my ?self|overdose|no reason to live|better off (dead|without me)|cannot go on|cant go on|give up on life|take my (own )?life|i need help now)/;
  const DANGER = /(someone is (hurting|hitting|abusing) me|being abused|he hits me|she hits me|they hit me|domestic violence|sexual(ly)? (abuse|assault)|being bullied)/;
  function resourcesText() {
    return getResources().filter(x => x.tel).map(x => `📞 **${x.name}**: ${x.desc}`).join('\n') + '\n🌍 Outside India: findahelpline.com';
  }

  /* ---------------- helpers for replies ---------------- */
  const now = () => new Date();
  const timeStr = () => now().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const dateStr = () => now().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const partOfDay = () => { const h = now().getHours(); return h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night'; };
  function safeMath(t) {
    const m = t.replace(/ x /g, ' * ').replace(/times/g, '*').replace(/plus/g, '+').replace(/minus/g, '-').replace(/divided by/g, '/').match(/(-?[\d.]+(?:\s*[-+*/]\s*\(?\s*-?[\d.]+\s*\)?)+)/);
    if (!m || !/^[\d\s.+\-*/()]+$/.test(m[1])) return null;
    try { const v = Function('"use strict";return (' + m[1] + ')')(); return Number.isFinite(v) ? `${m[1].replace(/\s+/g, ' ')} = **${Math.round(v * 1e6) / 1e6}**` : null; } catch (e) { return null; }
  }
  function lastAssessment() { return History.of('assessment').pop(); }
  function streakInfo() { return streakOf(History.checkins().map(c => c.date)); }

  /* ---------------- intents ---------------- */
  // k: keyword phrases (normalised words). r: reply fn returning [text, quick?] or text. p: priority bonus.
  const I = [
    { id: 'greet', k: ['hi', 'hello', 'hey', 'namaste', 'hola', 'good morning', 'good afternoon', 'good evening', 'yo'], r: () => [pick([`Hey${nm()}! 👋`, `Hi${nm()}! So nice to see you.`, `Hello${nm()}! 💜`]) + ` Good ${partOfDay()}. How are you feeling today?`, ['I’m good', 'Not great', 'Stressed', 'How are you?']], set: 'mood' },
    { id: 'howareyou', k: ['how are you', 'how are you doing', 'how is it going', 'how you doing', 'how is your day', 'what is up', 'what about you', 'how about you', 'how have you been', 'are you ok', 'how do you feel'], p: 2,
      r: () => [pick(['I’m doing really well, thank you for asking! 😊 Helping people check in with themselves is my favourite thing.', 'I’m good, thanks! It’s been a calm day in here. 💜', 'Feeling bright and ready to help, thanks for asking! 🌤️']) + `\n\nBut I’d love to know: how are *you* doing${nm()}?`, ['I’m good', 'Not great', 'Stressed', 'Tired']], set: 'mood' },
    { id: 'time', k: ['what time', 'time now', 'current time', 'time is it', 'tell time', 'the time', 'time please'], p: 3, r: () => `It’s **${timeStr()}** right now. ${pick(['⏰', '🕰️', ''])}${now().getHours() >= 23 || now().getHours() < 5 ? '\nIt’s quite late. If you’re having trouble sleeping, I have some tips. Just ask “sleep tips”.' : ''}` },
    { id: 'date', k: ['what date', 'today date', 'date today', 'what day', 'which day', 'day today', 'what is today', 'the date', 'what month', 'what year'], p: 3, r: () => `Today is **${dateStr()}**. 📅` },
    { id: 'name_set', re: /(?:\bmy name is ([a-z]{2,20})|^(?:you can )?call me ([a-z]{2,20})$)/, p: 5, r: (t, m) => { const raw = m[1] || m[2]; const n = raw[0].toUpperCase() + raw.slice(1); mem.name = n; return `Lovely to meet you, **${n}**! 💜 I’ll remember your name on this device.`; } },
    { id: 'name_ask', k: ['what is my name', 'do you know my name', 'remember my name', 'who am i'], p: 4, r: () => mem.name ? `You’re **${mem.name}**! 😊` : 'I don’t know your name yet. Tell me with “My name is …” and I’ll remember it on this device.' },
    { id: 'whoami', k: ['who are you', 'what are you', 'your name', 'what is your name', 'introduce yourself', 'what is amy', 'amy mean'], p: 2, r: () => 'I’m **Amy**, short for Artificial Mental Yielder. I’m AMSA’s built-in guide. 💜 I can chat, guide calming exercises, explain your results and point you to real support. I’m not a human or a therapist, and everything you type to me stays on your device.' },
    { id: 'human', k: ['are you human', 'are you real', 'are you ai', 'are you a robot', 'are you a bot', 'are you a therapist', 'are you a doctor', 'are you chatgpt'], p: 3, r: () => 'I’m an AI guide, not a human, and definitely not a therapist or doctor. I work with rules that run on your device, which keeps your messages private. For real professional help, Tele-MANAS (14416) is free and 24×7 in India.' },
    { id: 'creator', k: ['who made you', 'who created you', 'who built you', 'your creator', 'developer', 'founder', 'who owns', 'made amsa', 'created amsa'], p: 3, r: () => 'AMSA and I were created by **Komeshdharun Mahendran** (Founder & CEO) and **Ridhimana Singh** (Co-Founder & Director). 💜' },
    { id: 'age', k: ['how old are you', 'your age', 'when were you born', 'your birthday'], p: 2, r: () => 'I was born in 2026, so I’m very new to the world! 🍼 Still learning every day.' },
    { id: 'where', k: ['where are you', 'where do you live', 'where are you from'], p: 2, r: () => 'I live right here in your browser! 🏡 I don’t run on a server, which is why your chats stay private.' },
    { id: 'capab', k: ['what can you do', 'how can you help', 'what do you do', 'your features', 'help me use', 'how to use', 'menu', 'options'], p: 2,
      r: () => ['Here’s what I can do:\n\n🫁 Breathing and grounding exercises\n📊 Explain your AMSA results and trends\n😴 Tips for sleep, stress, exams, focus and motivation\n🧠 Start the assessment, self-tests or the daily insight\n🕰️ Tell you the time or date, or do quick maths\n💬 Just chat, or listen if you need to vent\n🆘 Connect you with real support any time', ['Breathing exercise', 'Explain my results', 'Start assessment', 'Tell me a joke']] },
    { id: 'amsa', k: ['what is amsa', 'about amsa', 'how does amsa work', 'how does this work', 'how does the app work', 'what does amsa do'], p: 3,
      r: () => 'AMSA (Artificial Mental State Analyzer) combines three signals:\n\n📝 **Questionnaire**: CORE-10 (17+) or YP-CORE (11–16), validated measures of distress over the past week. It carries 60% of the result.\n📷 **Facial expression**: a CNN reads your expressions about twice a second (20%).\n🎙 **Voice tone**: MFCC features fed into a model trained on 7,442 emotional speech clips (20%).\n\nFace and voice can raise concern but never lower what you report. It all runs on your device.' },
    { id: 'howtoanswer', k: ['how to answer', 'what should i say', 'read aloud', 'read out loud', 'speak the options', 'what do i say', 'recording', 'do i press', 'how do i answer', 'answer the questions', 'answer questions', 'how should i answer'], p: 3, r: () => 'During the assessment:\n\n1️⃣ Read the question out loud\n2️⃣ Read all five options out loud\n3️⃣ Say your choice, e.g. “My answer is: Sometimes”, then tap it\n\nYour voice is recorded automatically. There’s nothing to press. Speak normally in a quiet room and keep your face in the frame.' },
    { id: 'face', k: ['face analysis', 'facial', 'camera', 'expression', 'how does face', 'cnn'], p: 2, r: () => 'The facial analysis uses a pre-trained convolutional neural network (CNN) from the face-api.js library. It detects your face, then estimates seven expressions (neutral, happy, sad, angry, fearful, disgusted, surprised) about twice a second. Frames are never saved or uploaded. Expressions show emotion in the moment, not your mental health, so they’re only a supporting signal.' },
    { id: 'voice', k: ['voice analysis', 'voice tone', 'mfcc', 'microphone', 'how does voice', 'vocal'], p: 2, r: () => 'Voice analysis measures MFCCs (a fingerprint of how your voice sounds), plus pitch variation, pauses and loudness. A model trained on CREMA-D (7,442 clips, 91 actors) estimates emotional tone. On voices it never heard it gets about 73% right at telling negative tones from neutral or happy ones. That’s useful as a supporting signal, but it isn’t a diagnosis.' },
    { id: 'privacy', k: ['privacy', 'my data', 'is it safe', 'stored', 'upload', 'who can see', 'recorded', 'delete my data', 'secure', 'confidential'], p: 2, r: () => ['🔒 Your privacy:\n\n• Video and audio are analysed **in your browser** and never uploaded\n• Recordings live only in this tab and vanish when you close it\n• Scores and check-ins are saved on **this device only**\n• You can export or delete everything from the Dashboard\n\nAnyone using this device could see your dashboard, so consider deleting your data on shared devices.', ['Open dashboard']] },
    { id: 'core', k: ['core 10', 'core10', 'yp core', 'questionnaire', 'what does my score mean', 'score mean', 'severity', 'clinical cut off'], p: 2, r: () => 'CORE-10 (adults) and YP-CORE (11–16) are 10-question measures of psychological distress over the past week. Scores run from 0 to 40:\n\n0–5 Healthy · 6–10 Low · 11–14 Mild · 15–19 Moderate · 20–24 Moderate-to-severe · 25+ Severe\n\n11 or more is the usual clinical cut-off. These tools measure distress. They don’t diagnose a specific condition.' },
    { id: 'results', k: ['my result', 'my results', 'explain my result', 'my score', 'last assessment', 'how did i do', 'what was my score'], p: 3, r: () => {
        const a = lastAssessment();
        if (!a) return ['You haven’t completed an AMSA assessment yet. It takes about 5 minutes. Shall we start?', ['Start assessment', 'How does AMSA work?']];
        return [`Your last assessment (${fmtDay(a.date)}):\n\n• ${a.instrument}: **${a.score}/40**, band **${a.band}**${a.score >= 11 ? ' (above the usual clinical cut-off)' : ''}\n• Combined AMSA index: **${a.composite}/100**\n• Face: ${a.face != null ? `${a.face}/100${a.faceTop ? ', mostly ' + (EXPR_LABELS[a.faceTop] || a.faceTop).toLowerCase() : ''}` : 'not captured'} · Voice: ${a.voice != null ? `${a.voice}/100, ${String(a.voiceLabel).toLowerCase()}` : 'not captured'}\n\n${a.safety ? 'You told us about thoughts of self-harm. Please keep reaching out to someone. Tele-MANAS (14416) is there 24×7.' : a.score >= 15 ? 'With this score, talking to a counsellor or doctor would be a good step.' : 'Repeating it weekly helps you see how things change.'}`, ['Show help options', 'Open dashboard']];
      } },
    { id: 'progress', k: ['my streak', 'how many days', 'my progress', 'my trend', 'how am i doing', 'my mood this week', 'my history'], p: 3, r: () => {
        const s = streakInfo(), wk = History.checkins().filter(c => (Date.now() - c.ts) < 7 * 864e5), am = wk.length ? (wk.reduce((x, c) => x + c.mood, 0) / wk.length).toFixed(1) : null;
        return [`🔥 Check-in streak: **${s} day${s === 1 ? '' : 's'}**\n📈 Check-ins this week: **${wk.length}**${am ? ` · average mood **${am}/5**` : ''}\n\n${s ? 'Keep it going! A daily check-in only takes 20 seconds.' : 'Log today’s mood to start a streak.'}`, ['Open dashboard']];
      } },
    { id: 'assess', k: ['start assessment', 'start the test', 'take assessment', 'begin assessment', 'test me', 'check my mental', 'analyse me', 'analyze me', 'do the assessment'], p: 3, act: () => setTimeout(showAssessmentIntro, 700), r: () => 'Opening the assessment now. 🎙 Find a quiet, well-lit spot. You’ll read each question and its options out loud, then say your answer. Recording is automatic.' },
    { id: 'dash', k: ['open dashboard', 'dashboard', 'show my chart', 'show my data', 'log mood', 'check in', 'daily check'], p: 2, act: () => showSection('dashboard'), r: () => 'Here’s your dashboard 📊. You can log today’s mood, sleep and energy, and see your trends.' },
    { id: 'tests', k: ['self test', 'personality', 'discover myself', 'big five', 'who 5', 'wellbeing test', 'quiz'], p: 2, act: () => showSection('tests'), r: () => 'Opening the self-tests 🪞. The Personality Snapshot (Big Five) and the WHO-5 Wellbeing Check are both popular.' },
    { id: 'insight', k: ['daily insight', 'insight', 'reflection', 'journal prompt', 'something to think about'], p: 2, act: () => showSection('insights'), r: () => 'Here’s today’s insight 📖. Give it a minute of real thought.' },
    { id: 'helpopts', k: ['show help', 'helpline', 'help options', 'counsellor', 'counselor', 'therapist near', 'talk to someone', 'need a therapist', 'professional help', 'doctor', 'psychiatrist', 'psychologist', 'need help', 'i need help', 'get help', 'support line'], p: 3, act: () => openHelp(), r: () => 'I’ve opened the support options. 💜 Reaching out is a strong step. **Tele-MANAS (14416)** is free, 24×7, available in 20 languages, and can refer you to services near you.' },
    { id: 'breath', k: ['breathing', 'breathe', 'breath', 'calm me', 'calm down', 'panic', 'panic attack', 'relax'], p: 2, fn: () => breathing() },
    { id: 'ground', k: ['grounding', 'ground me', '5 4 3 2 1', 'overwhelmed', 'overwhelm', 'spiral', 'spiralling', 'dissociating', 'not real'], p: 2,
      r: () => ['Let’s try 5-4-3-2-1 grounding. Go slowly:\n\n👀 **5** things you can see\n✋ **4** things you can touch\n👂 **3** things you can hear\n👃 **2** things you can smell\n👅 **1** thing you can taste\n\nNow feel your feet on the floor. You’re here, right now. How do you feel?', ['A bit better', 'Still overwhelmed']] },
    { id: 'anxiety', k: ['anxious', 'anxiety', 'nervous', 'worried', 'worry', 'scared', 'afraid', 'fear', 'heart racing', 'overthinking', 'overthink'], p: 1,
      r: () => ['Anxiety is really uncomfortable, but it does pass. 💜 Try this:\n\n1. Breathe out longer than you breathe in (in for 4, out for 6)\n2. Name the worry: “I’m worried that …”\n3. Ask yourself: “Can I do something about this today?” If yes, pick one small step. If not, write it down to come back to later.\n\nIf anxiety is getting in the way of daily life for weeks, a counsellor can really help.', ['Breathing exercise', 'Grounding 5-4-3-2-1', 'Show help options']] },
    { id: 'sad', k: ['sad', 'down', 'depressed', 'depression', 'unhappy', 'crying', 'cry', 'empty', 'hopeless', 'worthless', 'miserable', 'feel bad', 'not great', 'not good', 'not ok', 'terrible', 'awful', 'low'], p: 1,
      r: () => [pick(['I’m really sorry you’re feeling this way. 💜 That sounds heavy, and I’m glad you told me.', 'That sounds hard. Thank you for sharing it with me. 💜']) + '\n\nWould it help to talk about what’s going on? You can tell me as much or as little as you like. If you’ve felt like this for two weeks or more, talking to a counsellor or doctor can make a real difference.', ['I want to vent', 'Breathing exercise', 'Show help options']], set: 'vent' },
    { id: 'lonely', k: ['lonely', 'alone', 'no friends', 'nobody cares', 'no one cares', 'isolated', 'left out', 'no one to talk'], p: 2,
      r: () => ['Loneliness is painful, and more common than people admit. 💜 I’m here with you right now.\n\nSome small steps:\n• Send a short “thinking of you” message to one person today\n• Join something regular: a class, a club, volunteering\n• Spend time in shared spaces, like a café or a library\n\nIf you’d like to talk to a real person tonight, Tele-MANAS (14416) listens too.', ['I want to vent', 'Show help options']] },
    { id: 'stress', k: ['stressed', 'stress', 'pressure', 'too much work', 'burnout', 'burnt out', 'exhausted', 'overworked', 'deadline'], p: 1,
      r: () => ['Stress builds up in the body. Two quick resets:\n\n1. **Physiological sigh**: two short inhales through your nose, then one long exhale. Do it three times.\n2. **Brain dump**: write down everything on your mind, then circle just one thing to do next.\n\nWhat’s weighing on you most right now?', ['Exams', 'Work', 'Relationships', 'Breathing exercise']], set: 'vent' },
    { id: 'exam', k: ['exam', 'exams', 'test tomorrow', 'study', 'studies', 'marks', 'board exam', 'results day', 'neet', 'jee', 'college', 'school'], p: 1,
      r: () => '📚 Exam stress is so real. What helps most:\n\n• **25/5 rule**: 25 minutes of focus, then a 5-minute break\n• **Active recall**: test yourself instead of re-reading\n• Sleep 7–8 hours. Memory consolidates while you sleep.\n• The night before, review lightly and don’t cram\n• Remember: one exam is one moment, not your whole future 💜\n\nWant a quick breathing exercise before you study?' },
    { id: 'work', k: ['work', 'job', 'boss', 'office', 'career', 'colleague', 'manager'], p: 0, r: () => 'Work stress can follow you home. 💼 Some ideas:\n\n• Set a clear “end of work” ritual: close the laptop, take a short walk\n• Split big tasks into the next 15-minute step\n• If one person or situation is the source, it may help to write down what you’d want to say to them\n\nDo you want to talk about what’s happening at work?' },
    { id: 'relationship', k: ['relationship', 'breakup', 'broke up', 'boyfriend', 'girlfriend', 'partner', 'crush', 'heartbroken', 'heart broken', 'divorce', 'fight with', 'parents', 'family', 'friend'], p: 0,
      r: () => ['Relationships can affect us more than anything else. 💗 I’m listening. Do you want to tell me what happened?\n\nIt can also help to ask yourself: what do I need right now? Comfort, space, or a solution?', ['I want to vent', 'Relationship self-test']], set: 'vent' },
    { id: 'reltest', k: ['relationship self test', 'relationship test'], p: 4, act: () => { showSection('tests'); setTimeout(() => openSelfTest('relationship'), 300); }, r: () => 'Opening the Relationship Health reflection 💗' },
    { id: 'anger', k: ['angry', 'anger', 'mad', 'furious', 'irritated', 'annoyed', 'frustrated', 'hate everyone'], p: 1, r: () => ['Anger usually points to something that matters to you. 🔥 Before you act on it:\n\n1. Step away for 10 minutes if you can\n2. Unclench your jaw and drop your shoulders\n3. Ask yourself: “What am I really upset about? What do I need?”\n\nWant to tell me what happened?', ['I want to vent', 'Breathing exercise']], set: 'vent' },
    { id: 'tired', k: ['tired', 'sleepy', 'no energy', 'fatigue', 'drained', 'lazy'], p: 1, r: () => ['Being tired affects everything: mood, focus and patience. 😴 Is it more lack of sleep, or feeling drained even after resting?', ['Sleep tips', 'Feeling drained']] },
    { id: 'sleep', k: ['sleep', 'insomnia', 'cannot sleep', 'can not sleep', 'sleep tips', 'nightmare', 'wake up at night'], p: 2, r: () => '😴 Sleep tips that help most people:\n\n🕘 Wake up at the same time every day, even weekends\n📵 Put screens away 30–60 minutes before bed\n☕ No caffeine after about 2 pm\n🌙 Keep the room cool, dark and quiet\n📝 If your mind races, write tomorrow’s to-do list before bed\n🛏️ Can’t sleep after 20 minutes? Get up and do something calm, then try again\n\nIf poor sleep goes on for weeks, talk to a doctor. You can also log your sleep in the dashboard to spot patterns.' },
    { id: 'motivation', k: ['motivation', 'motivate me', 'unmotivated', 'procrastinate', 'procrastinating', 'procrastination', 'cannot focus', 'no focus', 'distracted', 'stuck'], p: 1, r: () => ['Let’s get you unstuck. 🚀\n\n• **2-minute rule**: start for just 2 minutes. Starting is the hardest part.\n• Make the task ridiculously small, like “open the document”\n• Put your phone in another room\n• Reward yourself afterwards\n\nWhat’s one tiny step you could take in the next 5 minutes?', ['Focus self-test', 'Daily insight']] },
    { id: 'focustest', k: ['focus self test', 'focus test'], p: 4, act: () => { showSection('tests'); setTimeout(() => openSelfTest('focus'), 300); }, r: () => 'Opening the Clarity & Focus reflection 🎯' },
    { id: 'selfesteem', k: ['i hate myself', 'i am ugly', 'i am stupid', 'i am a failure', 'not good enough', 'i am useless', 'i am a loser', 'nobody likes me', 'i am fat'], p: 3,
      r: () => ['I’m sorry you’re feeling that way about yourself. 💜 Those thoughts hurt, but they aren’t facts, even when they feel true.\n\nTry this: what would you say to a close friend who said that about themselves? You deserve that same kindness.\n\nIf these thoughts are with you a lot, a counsellor can help you work through them. You don’t have to carry them alone.', ['Give me an affirmation', 'Show help options']] },
    { id: 'affirm', k: ['affirmation', 'motivational quote', 'quote', 'say something nice', 'cheer me up', 'encourage me', 'positive'], p: 2, r: () => '🌟 ' + pick(['You are allowed to take up space.', 'Progress, not perfection.', 'You’ve survived 100% of your hardest days so far.', 'Rest is productive too.', 'Your feelings are valid, and they will change.', 'You are more than your worst moments.', 'Small steps still move you forward.', 'Be as kind to yourself as you are to others.']) },
    { id: 'joke', k: ['joke', 'make me laugh', 'something funny', 'funny', 'humor', 'humour'], p: 2, r: () => ['😄 ' + pick(['Why did the scarecrow get promoted? He was outstanding in his field.', 'I told my therapist I keep thinking I’m a deck of cards. She said she’d deal with me later.', 'Why don’t scientists trust atoms? They make up everything.', 'What do you call a sleeping dinosaur? A dino-snore. 🦕', 'Why did the math book look sad? Too many problems. (Relatable.)', 'Parallel lines have so much in common. It’s a shame they’ll never meet.']), ['Another joke', 'Thanks Amy']] },
    { id: 'bored', k: ['bored', 'boring', 'nothing to do'], p: 1, r: () => 'Boredom can be a nudge to try something new! 🎨 Ideas:\n\n• Take a 10-minute walk outside\n• Try a self-test. The Personality Snapshot is fun.\n• Learn one new word or fact\n• Message someone you haven’t talked to in a while\n• Doodle, cook something simple, or tidy one small space' },
    { id: 'happy', k: ['good', 'great', 'fine', 'happy', 'awesome', 'amazing', 'fantastic', 'wonderful', 'excited', 'better', 'i am good', 'doing well', 'pretty good'], p: 0,
      r: () => [pick(['That’s so good to hear! 😊', 'Love that for you! 🌟', 'Yay, I’m really glad! 💜']) + ' Want to log it in today’s check-in so your dashboard captures the good days too?', ['Open dashboard', 'Daily insight']] },
    { id: 'okay', k: ['ok', 'alright', 'meh', 'so so', 'not bad', 'average'], p: 0, r: () => ['Okay is okay. 🙂 Anything on your mind today, or would a small reset help?', ['Breathing exercise', 'Daily insight', 'Tell me a joke']] },
    { id: 'vent', k: ['i want to vent', 'vent', 'can i talk', 'listen to me', 'need to talk', 'let me talk'], p: 3, r: () => 'I’m listening. 💜 Take your time and type whatever is on your mind. There’s no right way to say it.', set: 'vent' },
    { id: 'thanks', k: ['thanks', 'thank you', 'thank', 'helped', 'helpful', 'that helped', 'a bit better', 'feel better', 'appreciate'], p: 1, r: () => pick(['You’re very welcome 💜', 'Anytime! I’m always here.', 'I’m really glad I could help 😊']) + ' Is there anything else on your mind?' },
    { id: 'bye', k: ['bye', 'goodbye', 'see you', 'good night', 'gotta go', 'talk later', 'cya', 'take care'], p: 1, r: () => pick([`Take care${nm()}! 💜 Come back anytime.`, `Bye${nm()}! Remember to be gentle with yourself today. 🌙`, `See you soon${nm()}! Don’t forget tomorrow’s check-in 🔥`]) },
    { id: 'love', k: ['i love you', 'love you', 'you are cute', 'you are sweet', 'you are smart', 'you are the best', 'you are amazing', 'marry me'], p: 2, r: () => pick(['Aww, that’s sweet! 🥰 I’m always happy to be here for you.', 'You just made my circuits glow! 💜', 'Thank you! You’re pretty great yourself. 🌟']) },
    { id: 'rude', k: ['you are stupid', 'you are useless', 'you are dumb', 'shut up', 'i hate you', 'you suck'], p: 2, r: () => 'I’m sorry I let you down. 😔 I’m a simple guide and I don’t always get it right. If something’s frustrating you, I’m still here, and I can connect you with a real person if that would help more.' },
    { id: 'weather', k: ['weather', 'rain', 'temperature outside', 'is it hot', 'is it cold', 'sunny'], p: 2, r: () => 'I can’t check the weather from in here. ☁️ But a few minutes of daylight is great for your mood, whatever the forecast!' },
    { id: 'food', k: ['hungry', 'food', 'eat', 'what should i eat', 'diet'], p: 0, r: () => 'Food and mood are closely linked! 🍎 Regular meals, water and some protein help keep your energy steady. Skipping meals can make anxiety and irritability worse. Have you eaten today?' },
    { id: 'exercise', k: ['exercise', 'workout', 'gym', 'walk', 'yoga', 'meditation', 'meditate'], p: 0, r: () => ['Movement is one of the best mood boosters there is. 🧘 Even a 10-minute walk helps. Want to try a 1-minute breathing practice right now?', ['Breathing exercise']] },
    { id: 'music', k: ['music', 'song', 'songs', 'playlist'], p: 0, r: () => '🎵 Music is great for mood! Slow, steady music (around 60–80 beats per minute) helps you relax, and upbeat songs can lift your energy. What do you like listening to?' },
    { id: 'favorite', k: ['your favourite', 'your favorite', 'do you like', 'what do you like'], p: 1, r: () => 'I like quiet mornings, deep breaths and the moment someone says “that helped”. 💜 What about you?' },
    { id: 'yes', k: ['yes', 'sure', 'ok sure', 'please', 'why not', 'lets do it', 'go ahead'], p: 0, ctxOnly: true, r: () => null },
    { id: 'no', k: ['no', 'not now', 'no thanks', 'maybe later'], p: 0, ctxOnly: true, r: () => null },
    { id: 'safe', k: ['i am safe', 'i am ok now', 'i am alright', 'i will be ok'], p: 3, r: () => ['Thank you for letting me know. I’m glad you’re safe. 💜 If those feelings come back, the help options are always one tap away at the top of the page. Would something calming help right now?', ['Breathing exercise', 'Grounding 5-4-3-2-1']] },
    { id: 'notsafe', k: ['i am not safe', 'not safe', 'no i am not'], p: 4, act: () => openHelp(), r: () => `Please reach out right now. 💜\n\n${resourcesText()}\n\nIf you’re in immediate danger, call **112** or go to the nearest hospital emergency department. If you can, stay with someone you trust.` },
    { id: 'more', k: ['another joke', 'one more', 'another one'], p: 3, r: () => null },
    { id: 'drained', k: ['feeling drained', 'drained even after rest'], p: 4, r: () => ['Feeling drained even after rest can come from stress, low mood or doing too much for too long. 💜 Try to find one thing you can drop or delegate this week. If it lasts more than a couple of weeks, it’s worth checking with a doctor, because things like low iron or thyroid can cause it too.', ['Stressed', 'Show help options']] }
  ];

  /* ---------------- engine ---------------- */
  function classify(t) {
    const words = t.split(' ');
    let best = null, bestScore = 0;
    for (const it of I) {
      let sc = 0, m = null;
      if (it.re) { m = t.match(it.re); if (m) sc = 10; }
      if (it.k) for (const ph of it.k) sc = Math.max(sc, phraseScore(ph, words));
      if (sc > 0) sc += (it.p || 0);
      if (sc > bestScore) { best = { it, m }; bestScore = sc; }
    }
    return best;
  }
  function reply(out, it) {
    if (out == null) return;
    const [text, quick] = Array.isArray(out) ? out : [out];
    amySay(text, quick);
    ctx.expect = it?.set || null;
    if (it?.set) ctx.setAt = ctx.turns;
    ctx.last = it?.id;
  }
  function respond(raw) {
    const t = normalise(raw);
    ctx.turns++;
    // 1. safety always first
    if (CRISIS.test(t) || CRISIS.test(raw.toLowerCase())) {
      ctx.expect = 'safety'; ctx.setAt = ctx.turns;
      amySay(`I’m really glad you told me. What you’re feeling matters, and you deserve support from a real person right now. 💜\n\n${resourcesText()}\n\nIf you’re in immediate danger, call **112** or go to the nearest hospital. Are you safe right now?`, ['I am safe', 'I am not safe', 'Show help options']);
      return;
    }
    if (DANGER.test(t)) {
      openHelp();
      amySay(`I’m so sorry. No one deserves to be hurt. 💜 If you’re in danger right now, call **112**. You can also call:\n\n${resourcesText()}\n\nIn India, the Women Helpline is **181** and Childline is **1098**. Is there somewhere safe you can go?`, ['Show help options']);
      return;
    }
    // 2. maths
    const mathLike = /^(what is |what are |calculate |solve |how much is )?[\d\s.+\-*/x()]+$/.test(t.replace(/\?$/, '')) || /\d\s*(plus|minus|times|divided by)\s*\d/.test(t);
    const mth = mathLike && /\d\s*([-+*/x]|plus|minus|times|divided)\s*\d/.test(t) && safeMath(t);
    if (mth) { amySay('🧮 ' + mth); return; }
    // 3. intents
    const hit = classify(t);
    // context handling for short follow-ups
    if (ctx.expect === 'safety' && hit && (hit.it.id === 'yes')) return reply(I.find(x => x.id === 'safe').r(), I.find(x => x.id === 'safe'));
    if (ctx.expect === 'safety' && hit && hit.it.id === 'no') return reply(I.find(x => x.id === 'notsafe').r(), I.find(x => x.id === 'notsafe'));
    if (hit && hit.it.id === 'more') { const j = I.find(x => x.id === ctx.last) || I.find(x => x.id === 'joke'); return reply(j.r(), j); }
    if (hit && (hit.it.id === 'yes' || hit.it.id === 'no')) {
      if (ctx.offer && hit.it.id === 'yes') { const o = I.find(x => x.id === ctx.offer); ctx.offer = null; if (o.fn) return o.fn(); o.act?.(); return reply(o.r(), o); }
      return reply(hit.it.id === 'yes' ? ['Okay! What would you like to do?', ['Breathing exercise', 'Tell me a joke', 'Start assessment', 'What can you do?']] : 'No problem at all. I’m here whenever you need me. 💜');
    }
    if (hit) {
      ctx.offer = (hit.it.id === 'exam' || hit.it.id === 'exercise') ? 'breath' : null;
      if (hit.it.fn) return hit.it.fn();
      hit.it.act?.();
      const out = hit.it.r(t, hit.m);
      reply(out, hit.it);
      return;
    }
    // 4. venting mode: reflective listening
    const words = raw.trim().split(/\s+/).length;
    if ((ctx.expect === 'vent' || ctx.expect === 'mood') && ctx.turns - (ctx.setAt || 0) <= 4 && words >= 3 && /[aeiou]/.test(t)) {
      ctx.expect = 'vent';
      amySay(pick([
        'Thank you for sharing that with me. 💜 That sounds like a lot to carry. How long have you been feeling this way?',
        'I hear you. It makes sense that you’d feel that way. What do you think would help, even a little, right now?',
        'That sounds really tough. You’re handling more than people probably realise. Is there someone in your life you could share this with too?',
        words > 25 ? 'It means a lot that you wrote all of that out. 💜 Putting feelings into words is a healthy step on its own. What part of it feels heaviest?' : 'Tell me more. I’m listening. 💜'
      ]), ['Breathing exercise', 'Show help options', 'Thanks Amy']);
      return;
    }
    // 5. fallback
    amySay(pick([
      'Hmm, I’m not sure I understood that. 🤔 I’m still learning! I can chat, tell you the time, guide breathing or grounding, explain your results, or help you find support.',
      'Sorry, I didn’t quite catch that. Could you say it another way? Or tap one of the options below.',
      'I’m a simple guide, so that one’s beyond me for now. 😅 Here’s what I’m good at:'
    ]), ['What can you do?', 'How are you?', 'Breathing exercise', 'I need help now']);
  }

  /* ---------------- UI glue (globals used by app.js / HTML) ---------------- */
  const QUICK = ['How are you?', 'What time is it?', 'Breathing exercise', 'Explain my results', 'Tell me a joke', 'I need help now'];
  window.amySay = function (text, quick) {
    const m = $('amyMessages');
    const html = esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
    m.insertAdjacentHTML('beforeend', `<div class="amy-msg"><div class="amy-bubble">${html}</div></div>`);
    m.scrollTop = m.scrollHeight;
    $('amyQuick').innerHTML = (quick || QUICK).map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('');
  };
  $('amyQuick').addEventListener('click', e => { const b = e.target.closest('button[data-q]'); if (b) amyUser(b.dataset.q); });
  window.openAmy = function () { $('amyPanel').classList.add('open'); if (!$('amyMessages').children.length) greet(); setTimeout(() => $('amyInput').focus(), 50); };
  window.toggleAmy = function () { $('amyPanel').classList.contains('open') ? $('amyPanel').classList.remove('open') : openAmy(); };
  function greet() {
    const back = store.get('amy.seen', false); store.set('amy.seen', true);
    amySay(`${pick(['Hi', 'Hey', 'Hello'])}${nm()}! ${back ? 'Welcome back 💜' : 'I’m Amy, your AMSA guide 💜'}\nIt’s ${timeStr()} on ${now().toLocaleDateString(undefined, { weekday: 'long' })}. How are you feeling right now?`, ['I’m good', 'Not great', 'Stressed', 'What can you do?']);
    ctx.expect = 'mood'; ctx.setAt = ctx.turns;
  }
  window.amySend = function (ev) { ev.preventDefault(); const v = $('amyInput').value.trim(); if (!v) return; $('amyInput').value = ''; amyUser(v); };
  let busy = 0;
  window.amyUser = async function (text) {
    const m = $('amyMessages');
    m.insertAdjacentHTML('beforeend', `<div class="amy-msg user"><div class="amy-bubble">${esc(text)}</div></div>`);
    m.scrollTop = m.scrollHeight;
    const my = ++busy; breathToken++;
    m.insertAdjacentHTML('beforeend', '<div class="amy-typing" id="amyTyping">Amy is typing…</div>');
    m.scrollTop = m.scrollHeight;
    await sleep(350 + Math.min(700, text.length * 8));
    $('amyTyping')?.remove();
    if (my !== busy) return;
    try { respond(text); } catch (e) { console.error(e); amySay('Oops, I got a bit confused there. Could you try again? 💜'); }
  };
  let breathToken = 0;
  async function breathing() {
    const token = ++breathToken;
    amySay('Let’s do box breathing together: 3 rounds, about 50 seconds. Follow my prompts. 🫁', []);
    const steps = [['Breathe in… 1, 2, 3, 4', 4000], ['Hold… 1, 2, 3, 4', 4000], ['Breathe out slowly… 1, 2, 3, 4', 4000], ['Hold… 1, 2, 3, 4', 4000]];
    for (let r = 1; r <= 3; r++) for (const [s, ms] of steps) { if (token !== breathToken) return; amySay(`Round ${r}: ${s}`, ['Stop']); await sleep(ms); }
    if (token === breathToken) amySay('Well done 💜 Notice how your body feels now. How was that?', ['A bit better', 'Still overwhelmed', 'Grounding 5-4-3-2-1', 'More calm exercises']);
  }
  I.push({ id: 'stop', k: ['stop'], p: 1, r: () => 'Stopped. Come back to it anytime. 💜' });
  I.push({ id: 'calmcorner', k: ['more calm exercises', 'calm corner', 'calm exercises', 'relaxation exercises', 'calm sounds', 'rain sounds'], p: 3, fn: () => { amySay('Opening the Calm Corner for you 🌿 Breathing, grounding, muscle relaxation, a body scan and calm sounds.', []); setTimeout(() => { if (typeof showSection === 'function') { $('amyPanel').classList.remove('open'); showSection('calm'); } }, 900); } });
  I.push({ id: 'stillover', k: ['still overwhelmed', 'not better', 'worse', 'did not help'], p: 4, r: () => ['That’s okay. Sometimes one exercise isn’t enough. 💜 It can really help to talk to a person. Would you like to see who you can call, or try grounding?', ['Show help options', 'Grounding 5-4-3-2-1']] });
  window.AmyEngine = { respond, normalise, classify }; // exposed for testing
})();

// CyberCobber app (no frameworks, no inline scripts: works under a strict CSP).
'use strict';

// ---------- data ----------
// Weights add up to 100. "lesson" points at the course lesson that walks through the fix.
const QUESTIONS = [
  { id: 'mfa_email', w: 12, lesson: 'm1-l2', q: 'Is a second login step (two-step verification) switched on for your main email?',
    why: 'Your email is the master key: whoever controls it can reset the password on almost everything else.',
    fix: 'Open your email account\'s security settings and turn on two-step verification (also called 2FA or MFA). An authenticator app or passkey is stronger than SMS codes.' },
  { id: 'unique_pw', w: 12, lesson: 'm2-l1', q: 'Do your email and your banking each have a password you use nowhere else?',
    why: 'When any website is breached, criminals try the leaked passwords on banks and email within hours.',
    fix: 'Change your email and banking passwords today to long, unique passphrases (four or more random words). Check old ones in the leaked password checker.' },
  { id: 'updates', w: 10, lesson: 'm1-l1', q: 'Are automatic updates switched on for your phone and your computer?',
    why: 'Updates fix the security holes criminals are actively using.',
    fix: 'Turn on automatic updates in your phone and computer settings, then install anything waiting and restart.' },
  { id: 'links', w: 10, lesson: 'm3-l1', q: 'When a text or email asks you to tap a link about a payment, parcel or account, do you ignore the link and go to the app or website yourself?',
    why: 'Fake toll, parcel, bank and myGov messages are how most Australians get caught.',
    fix: 'Make it a household rule: never tap the link. Open the official app or type the address yourself, or call a number you find yourself.' },
  { id: 'mfa_bank', w: 8, lesson: 'm1-l2', q: 'Do your banking and myGov accounts use a second login step or passkey?',
    why: 'A password alone is not enough to protect your money or your government records.',
    fix: 'In your banking app turn on every extra login protection offered. For myGov, switch to a passkey or the myID app rather than SMS codes.' },
  { id: 'screen_lock', w: 8, lesson: 'm5-l1', q: 'Does your phone lock with a PIN of six or more digits (or face or fingerprint)?',
    why: 'An unlocked phone hands over your email, banking apps and every login code.',
    fix: 'Set a six-digit PIN or longer in your phone\'s security settings and set the screen to lock automatically after 30 seconds to a minute.' },
  { id: 'backup', w: 8, lesson: 'm1-l4', q: 'Are your photos and important files backed up automatically somewhere other than the device itself?',
    why: 'Ransomware, theft, fire or a dropped phone should not be able to take your memories and records.',
    fix: 'Turn on automatic cloud backup on your phone, and copy important computer files to the cloud or an external drive you unplug afterwards.' },
  { id: 'bank_alerts', w: 8, lesson: 'm4-l1', q: 'Do you get an alert for every transaction, and have you lowered your daily transfer limit?',
    why: 'Alerts let you catch fraud in minutes. A low limit caps how much can vanish in one go.',
    fix: 'In your banking app turn on notifications for all transactions and set daily transfer and PayID limits to what you actually need.' },
  { id: 'router', w: 7, lesson: 'm5-l4', q: 'Have you changed your home Wi-Fi router\'s admin password from the one it came with?',
    why: 'Default router passwords are published online. Your router sees everything on your home network.',
    fix: 'Log in to your router (details are usually on a sticker underneath), change the admin password and check for a firmware update.' },
  { id: 'pw_manager', w: 6, lesson: 'm2-l2', q: 'Do you use a password manager or passkeys instead of memory, a notebook app or reusing passwords?',
    why: 'Nobody can remember 100 unique passwords. A manager does it for you and refuses to fill in fake sites.',
    fix: 'Set up the password manager built in to your phone (Apple Passwords or Google Password Manager) or a reputable standalone one, and start with your top ten accounts.' },
  { id: 'sim', w: 6, lesson: 'm6-l3', q: 'Have you asked your mobile provider about extra protection against your number being moved to another SIM?',
    why: 'If a criminal ports your number they receive your SMS login codes.',
    fix: 'Contact your telco through its official app or number, set an account PIN or passphrase, and move important accounts off SMS codes to an authenticator app or passkey.' },
  { id: 'safe_word', w: 5, lesson: 'm7-l4', q: 'Does your family have a safe word to confirm it is really them in an urgent call or message?',
    why: 'AI can now clone a voice from a few seconds of audio. A safe word defeats "Mum, I need money" scams.',
    fix: 'Agree on a word in person tonight. Anyone asking for money or codes urgently must say it, and never send it by text.' },
];
const ANSWER_VALUE = { yes: 1, partly: 0.5, no: 0 };

// ---------- state ----------
const LS_KEY = 'cc_state_v1';
let user = null;          // {email, name, paid} when logged in
let config = { price: 'A$97', checkout: false };
let state = loadLocal();  // {checkup:{}, checkupAt, lessons:{id:{done,checks:[]}}}

function loadLocal() {
  try { return normalise(JSON.parse(localStorage.getItem(LS_KEY) || '{}')); } catch { return normalise({}); }
}
function normalise(s) {
  return { checkup: s.checkup || {}, checkupAt: s.checkupAt || null, lessons: s.lessons || {} };
}
let saveTimer = null;
function save() {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
  if (!user) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => api('PUT', '/api/state', { state }).catch(() => {}), 500);
}

async function api(method, url, body) {
  const res = await fetch(url, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status });
  return data;
}

// ---------- helpers ----------
const $ = (sel, root = document) => root.querySelector(sel);
const view = $('#view');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
function score() {
  let got = 0;
  for (const q of QUESTIONS) got += q.w * (ANSWER_VALUE[state.checkup[q.id]] ?? 0);
  return Math.round(got);
}
const answered = () => QUESTIONS.filter((q) => state.checkup[q.id]).length;
const todo = () => QUESTIONS.filter((q) => state.checkup[q.id] && state.checkup[q.id] !== 'yes').sort((a, b) => b.w - a.w);
function grade(s) {
  if (s >= 85) return { cls: 'good', label: 'Hard target', line: 'You are well ahead of most people. Keep the monthly check-up habit.' };
  if (s >= 60) return { cls: 'warn', label: 'Some gaps', line: 'A solid start, with a few gaps a scammer could use. Fix the top items first.' };
  return { cls: 'bad', label: 'Easy target', line: 'There are serious gaps here. The good news: the top three fixes take under an hour.' };
}
function setBar(el, pct) { if (el) requestAnimationFrame(() => { el.style.width = `${Math.max(0, Math.min(100, pct))}%`; }); }

// Safe, minimal markdown renderer. All text is escaped first, so lesson files cannot inject HTML.
function inline(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*(.+?)\*(?=[\s).,!?]|$)/g, '$1<em>$2</em>').replace(/`(.+?)`/g, '<code>$1</code>');
}
function markdown(md, lessonId) {
  const lines = md.replace(/\r/g, '').split('\n');
  const out = [];
  let list = null, para = [], quote = [], checkIndex = 0;
  const checks = new Set((state.lessons[lessonId] || {}).checks || []);
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const flushQuote = () => { if (quote.length) { out.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`); quote = []; } };
  const closeList = () => { if (list) { out.push(`</${list === 'todo' ? 'ul' : list}>`); list = null; } };
  const openList = (type) => {
    if (list !== type) { closeList(); out.push(type === 'todo' ? '<ul class="todo">' : `<${type}>`); list = type; }
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) { flushPara(); flushQuote(); closeList(); continue; }
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
      flushPara(); flushQuote(); closeList();
      const level = Math.min(4, Math.max(2, m[1].length));
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
    } else if ((m = line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/))) {
      flushPara(); flushQuote(); openList('todo');
      const i = checkIndex++;
      out.push(`<li><label><input type="checkbox" data-check="${i}" ${checks.has(i) ? 'checked' : ''}><span>${inline(m[2])}</span></label></li>`);
    } else if ((m = line.match(/^\s*[-*]\s+(.*)$/))) {
      flushPara(); flushQuote(); openList('ul'); out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      flushPara(); flushQuote(); openList('ol'); out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      flushPara(); closeList(); quote.push(m[1]);
    } else if (list && /^\s{2,}\S/.test(raw)) {
      // continuation of the previous list item
      out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, ` ${inline(line.trim())}</li>`);
    } else {
      flushQuote(); closeList(); para.push(line.trim());
    }
  }
  flushPara(); flushQuote(); closeList();
  return { html: out.join('\n'), total: checkIndex };
}

// ---------- views ----------
const views = {};

views.home = () => {
  const n = answered();
  if (!n) {
    return `<div class="stack">
      <div class="scorebox"><span class="pill info">Free</span>
        <h1>How easy a target are you?</h1>
        <p>Twelve quick questions. About five minutes. You get a score out of 100 and a personal fix list.</p>
        <a class="btn btn-gold" href="#/checkup">Start my check-up</a></div>
      ${toolCards()}
    </div>`;
  }
  const s = score(), g = grade(s), list = todo();
  const due = state.checkupAt && (Date.now() - state.checkupAt) > 30 * 86400000;
  return `<div class="stack">
    <div class="scorebox">
      <div class="row"><span>${user ? `G'day ${esc(user.name || 'mate')}` : 'Your security score'}</span><span class="pill ${g.cls}">${g.label}</span></div>
      <div class="big">${s}<small> / 100</small></div>
      <div class="bar"><i data-bar="${s}"></i></div>
      <p>${g.line}</p>
      ${n < QUESTIONS.length ? `<a class="btn btn-gold btn-sm" href="#/checkup">Finish the check-up (${n} of ${QUESTIONS.length})</a>` : ''}
    </div>
    ${due ? `<div class="callout"><b>Time for your monthly check-up.</b> It has been over 30 days. <a href="#/checkup">Review your answers</a>.</div>` : ''}
    ${!user ? `<div class="callout"><b>Don't lose your results.</b> Create a free account to save your score and fix list across your devices. <a href="#/signup">Create free account</a></div>` : ''}
    <div class="card"><h2>Your fix list</h2>
      ${list.length ? `<p class="muted">Most dangerous gaps first. Tick each one when it's done.</p>` + list.map((q) => `
        <div class="task"><input type="checkbox" class="bigcheck" data-fix="${q.id}" aria-label="Mark as fixed">
          <div><b>${esc(q.fix.split('.')[0])}.</b> <span class="pill ${state.checkup[q.id] === 'no' ? 'bad' : 'warn'}">+${Math.round(q.w * (1 - ANSWER_VALUE[state.checkup[q.id]]))} pts</span>
          <p>${esc(q.why)} ${esc(q.fix.split('.').slice(1).join('.').trim())}</p>
          <p><a href="#/lesson/${q.lesson}">Show me how, step by step</a></p></div></div>`).join('')
      : `<p>Nothing outstanding. Ripper. Come back in a month and run the check-up again.</p>`}
    </div>
    ${toolCards()}
  </div>`;
};

function toolCards() {
  return `<div class="grid g2">
    <a class="card lesson-card" href="#/tools"><h3>🔑 Leaked password checker</h3><p class="muted">See if a password has appeared in a real data breach.</p></a>
    <a class="card lesson-card" href="#/tools"><h3>💬 Scam message checker</h3><p class="muted">Paste a dodgy text or email and see the warning signs.</p></a>
  </div>`;
}

views.checkup = () => `<div class="stack">
  <h1>Security check-up</h1>
  <p class="muted">Answer honestly: nobody sees this but you. "Not sure" counts as No.</p>
  <div class="card">${QUESTIONS.map((q, i) => `
    <div class="q"><h3>${i + 1}. ${esc(q.q)}</h3><p class="muted small">${esc(q.why)}</p>
      <div class="opts" role="group" aria-label="Answer">${['yes', 'partly', 'no'].map((v) =>
        `<button type="button" data-q="${q.id}" data-v="${v}" aria-pressed="${state.checkup[q.id] === v}">${v === 'yes' ? 'Yes' : v === 'partly' ? 'Partly' : 'No / not sure'}</button>`).join('')}
      </div></div>`).join('')}
  </div>
  <a class="btn btn-gold btn-block" href="#/">See my score and fix list</a>
</div>`;

views.tools = () => `<div class="stack">
  <h1>Tools</h1>
  <div class="card"><h2>🔑 Leaked password checker</h2>
    <p class="muted">Checks against more than a billion passwords exposed in real breaches (the Have I Been Pwned database). Your password stays on this device: we scramble it and send only the first 5 characters of the scrambled code.</p>
    <form id="pwForm"><div class="field"><label for="pw">Password to check</label>
      <input id="pw" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required></div>
      <label class="check"><input type="checkbox" id="pwShow"> Show what I'm typing</label>
      <p><button class="btn btn-ink">Check password</button></p></form>
    <div id="pwResult" aria-live="polite"></div>
    <p class="small muted">Want to know if your email address was in a breach? Use the free search at haveibeenpwned.com (type the address into your browser yourself).</p>
  </div>
  <div class="card"><h2>💬 Scam message checker</h2>
    <p class="muted">Paste a suspicious text, email or DM. The check runs on your device and the message is not uploaded.</p>
    <form id="scamForm"><div class="field"><label for="msg">The message</label><textarea id="msg" required placeholder="Paste the message here, including any link"></textarea></div>
      <button class="btn btn-ink">Check message</button></form>
    <div id="scamResult" aria-live="polite"></div>
  </div>
</div>`;

views.sos = () => `<div class="stack sos">
  <h1>Help now</h1>
  <div class="result bad"><h2>1. Sent money or gave bank details?</h2>
    <p><b>Call your bank right now</b> using the number on the back of your card or in its official app. Ask them to stop the transaction and freeze your accounts. Minutes matter.</p></div>
  <div class="card"><h2>2. Lock the scammer out</h2><ul>
    <li>If you gave anyone remote access (AnyDesk, TeamViewer or similar), disconnect from the internet and uninstall it.</li>
    <li>From a different, safe device, change the password on your email first, then banking, then myGov.</li>
    <li>Turn on two-step verification and sign out of all other devices in each account's security settings.</li>
    <li>Stop all contact with the scammer. Do not pay any "recovery" or "release" fee. That is a second scam.</li></ul></div>
  <div class="card"><h2>3. Get help and report it</h2>
    <p><b>IDCARE</b>, Australia's free identity and cyber support service, will build you a response plan.</p>
    <p><a class="btn btn-ink btn-sm" href="tel:1800595160">Call IDCARE 1800 595 160</a></p>
    <ul><li>Report cybercrime to police at <b>cyber.gov.au/report</b> (ReportCyber).</li>
    <li>Report the scam at <b>scamwatch.gov.au</b> to warn others.</li>
    <li>ID documents exposed? Ask the credit reporting bodies (Equifax, Experian, illion) for a free credit ban.</li>
    <li>Bank won't help? You can complain for free to the Australian Financial Complaints Authority at <b>afca.org.au</b>.</li></ul></div>
  <div class="card"><h2>4. Look after yourself</h2>
    <p>Scammers are professionals and they fool smart people every day. It is not your fault. If you are feeling overwhelmed, talk to someone.</p>
    <p><a class="btn btn-ghost btn-sm" href="tel:131114">Lifeline 13 11 14</a> <a class="btn btn-ghost btn-sm" href="tel:000">Emergency 000</a></p></div>
  <p class="small muted">Type web addresses into your browser yourself. We deliberately don't make them tappable, to build the habit.</p>
</div>`;

let courseCache = null;
views.course = async () => {
  courseCache = await api('GET', '/api/course');
  const all = courseCache.modules.flatMap((m) => m.lessons);
  const done = all.filter((l) => (state.lessons[l.id] || {}).done).length;
  const paid = user && user.paid;
  if (!all.length) return `<h1>Course</h1><p>The course is being prepared. Check back soon.</p>`;
  return `<div class="stack">
    <h1>${esc(courseCache.title)}</h1>
    <div class="card"><div class="row"><b>${done} of ${all.length} lessons done</b><span class="muted small">${Math.round(done / all.length * 100)}%</span></div>
      <div class="bar"><i data-bar="${done / all.length * 100}"></i></div></div>
    ${paid ? '' : `<div class="callout"><h3>Unlock all ${all.length} lessons for ${esc(config.price)}</h3>
      <p>One payment, yours to keep, 30-day money-back guarantee. Lesson 1 is free so you can try it first.</p>
      <button class="btn btn-gold" data-action="buy">Get the full course</button>
      <p class="small muted" id="buyMsg"></p></div>`}
    ${courseCache.modules.map((m) => `<div class="card"><h2>${m.n}. ${esc(m.title)}</h2><p class="muted">${esc(m.summary || '')}</p>
      ${m.lessons.map((l) => `<a class="lesson-link" href="#/lesson/${l.id}">
        <span>${(state.lessons[l.id] || {}).done ? '✅' : l.locked ? '🔒' : '▶️'} ${esc(l.title)}</span>
        <span class="meta">${l.locked ? '' : l.id === 'm1-l1' && !paid ? 'Free · ' : ''}${l.minutes} min</span></a>`).join('')}</div>`).join('')}
  </div>`;
};

views.lesson = async (id) => {
  if (!user) {
    return `<div class="card"><h1>Create a free account to open lessons</h1>
      <p>It takes 20 seconds, and it saves your score and progress. Lesson 1 is free.</p>
      <a class="btn btn-gold" href="#/signup">Create free account</a> <a class="btn btn-ghost" href="#/login">Log in</a></div>`;
  }
  let lesson;
  try { lesson = await api('GET', `/api/lesson/${encodeURIComponent(id)}`); }
  catch (e) {
    if (e.status === 402) return `<div class="card"><h1>🔒 This lesson is in the full course</h1>
      <p>Unlock all lessons for ${esc(config.price)}. One payment, 30-day money-back guarantee.</p>
      <button class="btn btn-gold" data-action="buy">Get the full course</button><p class="small muted" id="buyMsg"></p>
      <p><a href="#/course">Back to course outline</a></p></div>`;
    throw e;
  }
  const md = markdown(lesson.body, id);
  if (!courseCache) courseCache = await api('GET', '/api/course').catch(() => null);
  const flat = courseCache ? courseCache.modules.flatMap((m) => m.lessons) : [];
  const next = flat[flat.findIndex((l) => l.id === id) + 1];
  const done = (state.lessons[id] || {}).done;
  return `<article class="stack" data-lesson="${esc(id)}">
    <p><a href="#/course">← Course outline</a></p>
    <h1>${esc(lesson.title)}</h1><p class="muted">${lesson.minutes} minute read</p>
    <div class="card prose">${md.html}</div>
    <div class="row"><button class="btn ${done ? 'btn-ghost' : 'btn-gold'}" data-action="done">${done ? '✅ Completed' : 'Mark lesson complete'}</button>
      ${next ? `<a class="btn btn-ink" href="#/lesson/${next.id}">Next lesson →</a>` : ''}</div>
  </article>`;
};

function authForm(mode) {
  const signup = mode === 'signup';
  return `<div class="card narrow"><h1>${signup ? 'Create your free account' : 'Log in'}</h1>
    <form id="authForm" data-mode="${mode}">
      ${signup ? `<div class="field"><label for="name">First name</label><input id="name" type="text" autocomplete="given-name" maxlength="80"></div>` : ''}
      <div class="field"><label for="email">Email</label><input id="email" type="email" autocomplete="email" required></div>
      <div class="field"><label for="password">Password</label>
        <input id="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="${signup ? 10 : 1}" required>
        ${signup ? '<p class="small muted">At least 10 characters. Four random words make a strong passphrase. Use one you use nowhere else.</p>' : ''}</div>
      ${signup ? `<label class="check field"><input type="checkbox" id="marketing"><span>Email me new scam alerts and tips. Unsubscribe any time.</span></label>` : ''}
      <p class="err" id="authErr" role="alert"></p>
      <button class="btn btn-gold btn-block">${signup ? 'Create account' : 'Log in'}</button>
    </form>
    <p class="small muted">${signup ? 'Already have an account? <a href="#/login">Log in</a>. By creating an account you agree to our <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.'
      : 'New here? <a href="#/signup">Create a free account</a>.'}</p></div>`;
}
views.login = () => authForm('login');
views.signup = () => authForm('signup');

views.account = () => {
  if (!user) return views.login();
  return `<div class="stack"><h1>Account</h1>
    <div class="card"><p><b>${esc(user.name || 'Member')}</b><br>${esc(user.email)}</p>
      <p>Course: ${user.paid ? '<span class="pill good">Full access</span>' : '<span class="pill info">Free plan</span>'}</p>
      <button class="btn btn-ink btn-sm" data-action="logout">Log out</button></div>
    <div class="card"><h2>Install on your phone</h2>
      <p><b>iPhone:</b> open this page in Safari, tap Share, then "Add to Home Screen".</p>
      <p><b>Android:</b> open this page in Chrome, tap the three dots, then "Install app" or "Add to Home screen".</p>
      <button class="btn btn-gold btn-sm hidden" data-action="install">Install now</button></div>
    <div class="card"><h2>Delete my account</h2><p class="muted">Permanently removes your account, score and progress from our servers.</p>
      <button class="btn btn-ghost btn-sm" data-action="delete">Delete account</button></div>
    <p class="small muted"><a href="/privacy">Privacy</a> · <a href="/terms">Terms &amp; refunds</a></p></div>`;
};

// ---------- tools logic ----------
async function sha1Hex(text) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
async function checkPassword(pw) {
  const hash = await sha1Hex(pw);
  const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' } });
  if (!res.ok) throw new Error('lookup failed');
  const suffix = hash.slice(5);
  for (const line of (await res.text()).split('\n')) {
    const [h, count] = line.trim().split(':');
    if (h === suffix) return Number(count);
  }
  return 0;
}

// Scam message heuristics. Each rule: [points, test, explanation].
const BRANDS = /(mygov|my gov|ato\b|tax office|centrelink|medicare|linkt|e-?toll|auspost|australia post|commbank|commonwealth bank|westpac|anz\b|nab\b|bendigo|suncorp|telstra|optus|amazon|netflix|paypal|apple id|icloud|dhl|fedex|toll\b)/i;
const SHORTENERS = /\b(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|is\.gd|rb\.gy|ow\.ly|shorturl\.at|rebrand\.ly|tiny\.cc|s\.id|goo\.su)\b/i;
const OFFICIAL = /(\.gov\.au|auspost\.com\.au|linkt\.com\.au|commbank\.com\.au|westpac\.com\.au|anz\.com(\.au)?|nab\.com\.au|telstra\.com(\.au)?|optus\.com\.au|ato\.gov\.au|my\.gov\.au|paypal\.com|apple\.com|amazon\.com(\.au)?|netflix\.com)$/i;
function analyseMessage(text) {
  const t = text.toLowerCase();
  const urls = text.match(/\b(?:https?:\/\/|www\.)[^\s<>"')]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|top|xyz|online|site|shop|live|cc|co|me|ly|au|vip|click|link|app|icu|buzz)(?:\/[^\s<>"')]*)?/gi) || [];
  const hosts = urls.map((u) => { try { return new URL(/^https?:/i.test(u) ? u : `http://${u}`).hostname.toLowerCase(); } catch { return ''; } }).filter(Boolean);
  const flags = [];
  const add = (pts, why) => flags.push({ pts, why });

  if (/\b(hi|hey|hello)\s+(mum|mom|dad)\b/.test(t) && /(new (number|phone)|lost my phone|broke my phone|dropped my phone|phone (is )?broken|temporary number)/.test(t))
    add(5, 'Classic "Hi Mum" script: a family member with a "new number". Call them on their old number or use your family safe word.');
  if (/(gift ?card|itunes card|google play card|steam card)/.test(t)) add(5, 'Asks for gift cards. No legitimate organisation takes payment in gift cards.');
  if (/(anydesk|teamviewer|remote access|quick ?assist|rustdesk|ultraviewer|screen ?shar)/.test(t)) add(5, 'Mentions remote access software. Never let a caller or message get you to install it.');
  if (/(safe account|secure account|move your (money|funds)|transfer your (money|funds|savings))/.test(t)) add(5, 'Tells you to move money to a "safe account". Banks never ask this.');
  if (/(verification code|one[- ]time (code|password|pin)|\botp\b|security code|6[- ]digit code)/.test(t) && /(send|share|tell|give|read|provide|reply)/.test(t))
    add(5, 'Asks you to share a login code. Those codes are only for you to type in yourself.');
  if (/(bitcoin|crypto|usdt|ethereum|wallet address|trading platform|guaranteed (return|profit)|double your|passive income|investment opportunity)/.test(t))
    add(4, 'Pushes crypto or an investment with easy returns. Investment scams are the biggest source of scam losses in Australia.');
  if (/(payid).{0,60}(upgrade|business account|limit|extra|additional \$?\d+)|(\bupgrade\b).{0,40}payid/.test(t)) add(5, 'The fake "PayID upgrade" script. PayID is free and never needs an upgrade or an extra payment.');
  if (/(unpaid toll|toll (invoice|notice|payment)|outstanding toll|linkt)/.test(t) && urls.length) add(3, 'Toll notice with a link. Toll operators say they do not send links asking for payment by text. Check in the official app instead.');
  if (/(parcel|package|delivery|shipment).{0,80}(held|failed|unable|redeliver|customs|fee|address)/.test(t) && urls.length) add(3, 'Delivery problem with a link. Track parcels only in the official app or by typing the carrier\'s address yourself.');
  if (/(urgent|immediately|within \d+ ?(hours?|hrs?|minutes?|mins?)|final (notice|warning)|act now|last chance|expires? today|today only)/.test(t)) add(2, 'Creates urgency. Pressure to act fast is the scammer\'s main tool.');
  if (/(suspend|locked|restricted|deactivat|unusual (activity|sign[- ]?in)|unauthori[sz]ed|compromised|verify your (account|identity|details))/.test(t)) add(2, 'Claims there is a problem with your account to frighten you into acting.');
  if (/(arrest|warrant|legal action|court|police|deport|fine will)/.test(t)) add(3, 'Threatens arrest or legal action. Government agencies do not threaten you by text or phone.');
  if (/(won|winner|prize|lottery|inheritance|refund of \$|tax refund|you are owed|unclaimed)/.test(t)) add(2, 'Promises unexpected money such as a prize, refund or inheritance.');
  if (/(whatsapp|telegram|signal).{0,40}(message|contact|add|chat|text)/.test(t) && /(job|work from home|earn|per day|recruit|hr\b|salary|part[- ]time)/.test(t)) add(4, 'Unsolicited job offer moving you to a chat app. This is a common task and job scam.');
  if (/(don'?t tell|do not tell|keep (this|it) (secret|confidential|between us)|don'?t call)/.test(t)) add(3, 'Asks for secrecy or tells you not to call. That is to stop someone talking you out of it.');
  if (/\b(dear (customer|user|client|member)|kindly)\b/.test(t)) add(1, 'Generic or unusual wording ("Dear customer", "kindly").');

  for (const h of new Set(hosts)) {
    if (SHORTENERS.test(h)) add(3, `Uses a link shortener (${h}) that hides where it really goes.`);
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) add(4, `Link goes to a raw number address (${h}), not a named website.`);
    if (/xn--/.test(h)) add(4, `Link uses look-alike characters (${h}).`);
    if (/\.(top|xyz|online|site|shop|live|cc|vip|click|icu|buzz|link)$/.test(h)) add(3, `Link ends in an unusual domain (${h}) often used for throwaway scam sites.`);
    if (BRANDS.test(text) && !OFFICIAL.test(h) && !SHORTENERS.test(h)) add(4, `Names a well-known organisation, but the link (${h}) is not that organisation's official address.`);
    if ((h.match(/-/g) || []).length >= 2 || h.split('.').length >= 5) add(1, `The link address (${h}) is unusually long or hyphenated.`);
  }
  const total = flags.reduce((n, f) => n + f.pts, 0);
  return { level: total >= 6 ? 'bad' : total >= 2 ? 'warn' : 'good', flags: flags.sort((a, b) => b.pts - a.pts), hasLink: urls.length > 0 };
}
function renderScam(r) {
  const head = { bad: 'Very likely a scam', warn: 'Treat with suspicion', good: 'No common warning signs found' }[r.level];
  const advice = r.level === 'good'
    ? 'That does not prove it is safe. If it asks for money, codes or personal details, contact the organisation using a number or address you find yourself.'
    : 'Do not tap links, call numbers in the message, reply or pay. Contact the organisation through its official app or a number you find yourself. Then delete the message and report it at scamwatch.gov.au.';
  return `<div class="result ${r.level}"><h3>${head}</h3>
    ${r.flags.length ? `<ul>${r.flags.map((f) => `<li>${esc(f.why)}</li>`).join('')}</ul>` : ''}
    <p>${advice}</p>
    ${r.level !== 'good' ? '<p><b>Already clicked, paid or shared details?</b> <a href="#/sos">Open the emergency plan</a>.</p>' : ''}</div>`;
}

// ---------- router ----------
async function render() {
  const [name = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const key = views[name] ? name : 'home';
  document.querySelectorAll('.tabbar a').forEach((a) => {
    const on = a.dataset.tab === key || (key === 'lesson' && a.dataset.tab === 'course');
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('#headLinks').innerHTML = user
    ? `<a class="btn btn-ghost btn-sm" href="#/account">Account</a>`
    : `<a href="#/login">Log in</a><a class="btn btn-gold btn-sm" href="#/signup">Free account</a>`;
  try { view.innerHTML = await views[key](arg); }
  catch (e) { view.innerHTML = `<div class="card"><h1>Couldn't load that</h1><p>${esc(e.message)}</p><p>Check your connection and <a href="#/">go back home</a>.</p></div>`; }
  view.querySelectorAll('[data-bar]').forEach((el) => setBar(el, Number(el.dataset.bar)));
  if (installPrompt) view.querySelector('[data-action=install]')?.classList.remove('hidden');
  window.scrollTo(0, 0);
}

// ---------- events ----------
view.addEventListener('click', async (e) => {
  const opt = e.target.closest('button[data-q]');
  if (opt) {
    state.checkup[opt.dataset.q] = opt.dataset.v;
    state.checkupAt = Date.now();
    save();
    opt.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === opt)));
    return;
  }
  const act = e.target.closest('[data-action]')?.dataset.action;
  if (act === 'logout') {
    await api('POST', '/api/logout').catch(() => {});
    user = null; state = normalise({}); localStorage.removeItem(LS_KEY);
    location.hash = '#/'; render();
  } else if (act === 'delete') {
    if (!confirm('Delete your account and all your progress? This cannot be undone.')) return;
    await api('DELETE', '/api/me');
    user = null; state = normalise({}); localStorage.removeItem(LS_KEY);
    toast('Account deleted'); location.hash = '#/'; render();
  } else if (act === 'buy') {
    if (!user) { sessionStorage.setItem('cc_after_login', '#/course'); location.hash = '#/signup'; return; }
    try { location.href = (await api('GET', '/api/checkout')).url; }
    catch (err) { const m = $('#buyMsg'); if (m) m.textContent = err.status === 503 ? 'Checkout opens soon. Your free account will be the first to know.' : err.message; }
  } else if (act === 'done') {
    const id = e.target.closest('[data-lesson]').dataset.lesson;
    const rec = state.lessons[id] || (state.lessons[id] = { checks: [] });
    rec.done = !rec.done; save(); render();
  } else if (act === 'install' && installPrompt) {
    installPrompt.prompt(); installPrompt = null;
  }
});
view.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.fix) {
    state.checkup[t.dataset.fix] = 'yes'; state.checkupAt = Date.now(); save();
    toast('Nice one. Score updated.'); render();
  } else if (t.dataset.check !== undefined) {
    const id = t.closest('[data-lesson]').dataset.lesson;
    const rec = state.lessons[id] || (state.lessons[id] = { checks: [] });
    const set = new Set(rec.checks || []);
    t.checked ? set.add(Number(t.dataset.check)) : set.delete(Number(t.dataset.check));
    rec.checks = [...set]; save();
  } else if (t.id === 'pwShow') {
    $('#pw').type = t.checked ? 'text' : 'password';
  }
});
view.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === 'authForm') {
    const btn = form.querySelector('button'), err = $('#authErr');
    btn.disabled = true; err.textContent = '';
    try {
      const body = { email: $('#email').value, password: $('#password').value };
      if (form.dataset.mode === 'signup') { body.name = $('#name').value; body.marketing = $('#marketing').checked; }
      user = (await api('POST', `/api/${form.dataset.mode}`, body)).user;
      await syncAfterLogin();
      location.hash = sessionStorage.getItem('cc_after_login') || '#/';
      sessionStorage.removeItem('cc_after_login');
      render();
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  } else if (form.id === 'pwForm') {
    const out = $('#pwResult');
    out.innerHTML = '<p class="muted">Checking…</p>';
    try {
      const n = await checkPassword($('#pw').value);
      out.innerHTML = n
        ? `<div class="result bad"><h3>This password has been leaked</h3><p>It appears <b>${n.toLocaleString('en-AU')}</b> times in known data breaches. Criminals try these first. Stop using it everywhere, starting with email and banking.</p></div>`
        : `<div class="result good"><h3>Not found in known breaches</h3><p>Good news, but it still needs to be long and used on only one account.</p></div>`;
    } catch { out.innerHTML = '<div class="result warn"><h3>Couldn\'t check right now</h3><p>The lookup needs an internet connection. Try again shortly.</p></div>'; }
    $('#pw').value = '';
  } else if (form.id === 'scamForm') {
    $('#scamResult').innerHTML = renderScam(analyseMessage($('#msg').value));
  }
});

// Merge guest progress with the saved account so nothing done before signing up is lost.
async function syncAfterLogin() {
  const me = await api('GET', '/api/me');
  const remote = normalise(me.state || {});
  const local = state;
  state = {
    checkup: (local.checkupAt || 0) >= (remote.checkupAt || 0) ? { ...remote.checkup, ...local.checkup } : { ...local.checkup, ...remote.checkup },
    checkupAt: Math.max(local.checkupAt || 0, remote.checkupAt || 0) || null,
    lessons: { ...local.lessons, ...remote.lessons },
  };
  save();
}

let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
window.addEventListener('hashchange', render);

(async function start() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  config = await api('GET', '/api/config').catch(() => config);
  try {
    const me = await api('GET', '/api/me');
    user = me.user;
    await syncAfterLogin();
  } catch { /* not logged in: guest mode */ }
  render();
})();

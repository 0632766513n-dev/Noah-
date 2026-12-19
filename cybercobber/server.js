// CyberCobber server: zero dependencies, needs Node 22.5+ (built-in SQLite).
// Run: node server.js   (see README.md for environment variables)
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3000);
const PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const COURSE_DIR = path.join(__dirname, 'course');
const STRIPE_PAYMENT_LINK = process.env.STRIPE_PAYMENT_LINK || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const PRICE_LABEL = process.env.PRICE_LABEL || 'A$97';
const FREE_LESSONS = new Set(['m1-l1']);
const SESSION_DAYS = 30;

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'cybercobber.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    pass TEXT NOT NULL,
    paid INTEGER NOT NULL DEFAULT 0,
    marketing INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS purchases (
    event_id TEXT PRIMARY KEY,
    email TEXT,
    user_id INTEGER,
    created_at INTEGER NOT NULL
  );
`);

// ---------- helpers ----------
const now = () => Math.floor(Date.now() / 1000);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const normEmail = (e) => String(e || '').trim().toLowerCase();
const validEmail = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
function verifyPassword(password, stored) {
  const [, saltHex, keyHex] = String(stored).split('$');
  if (!saltHex || !keyHex) return false;
  const key = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(keyHex, 'hex');
  return key.length === want.length && crypto.timingSafeEqual(key, want);
}

function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  const data = isObj ? JSON.stringify(body) : body;
  res.writeHead(status, {
    'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(data);
}

function readBody(req, limit = 200_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
    throw Object.assign(new Error('JSON required'), { status: 415 });
  }
  const raw = await readBody(req);
  try { return JSON.parse(raw.toString('utf8') || '{}'); }
  catch { throw Object.assign(new Error('Bad JSON'), { status: 400 }); }
}

function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function sessionCookie(token, maxAge) {
  return `cc_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${PROD ? '; Secure' : ''}`;
}
function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)')
    .run(sha256(token), userId, now() + SESSION_DAYS * 86400);
  return token;
}
function currentUser(req) {
  const token = cookies(req).cc_session;
  if (!token) return null;
  const row = db.prepare(
    'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?'
  ).get(sha256(token), now());
  return row || null;
}
const publicUser = (u) => ({ email: u.email, name: u.name, paid: !!u.paid });

// Same-origin check for state-changing requests (defence in depth on top of SameSite=Lax).
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser clients / same-origin GET-style navigations
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

// Tiny in-memory rate limiter: max `limit` hits per `windowSec` per key.
const hits = new Map();
function limited(key, limit, windowSec) {
  const t = now();
  const list = (hits.get(key) || []).filter((x) => x > t - windowSec);
  list.push(t);
  hits.set(key, list);
  return list.length > limit;
}
setInterval(() => {
  const t = now();
  for (const [k, list] of hits) if (!list.some((x) => x > t - 3600)) hits.delete(k);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(t);
}, 600_000).unref();

const clientIp = (req) =>
  (PROD && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';

// ---------- course ----------
function loadCourse() {
  try { return JSON.parse(fs.readFileSync(path.join(COURSE_DIR, 'course.json'), 'utf8')); }
  catch { return { title: 'The CyberCobber Lockdown', modules: [] }; }
}
function loadLesson(id) {
  if (!/^m\d+-l\d+$/.test(id)) return null;
  let raw;
  try { raw = fs.readFileSync(path.join(COURSE_DIR, `${id}.md`), 'utf8'); } catch { return null; }
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  if (m) for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"(.*)"$/, '$1');
  }
  return { id, title: meta.title || id, minutes: Number(meta.minutes) || 0, body: m ? m[2].trim() : raw };
}

// ---------- Stripe webhook ----------
function verifyStripe(rawBody, header) {
  if (!STRIPE_WEBHOOK_SECRET) return false;
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.split('=')));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(now() - Number(parts.t)) > 300) return false; // replay window
  const expected = crypto.createHmac('sha256', STRIPE_WEBHOOK_SECRET).update(`${parts.t}.${rawBody}`).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(parts.v1);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- API ----------
async function api(req, res, url) {
  const route = `${req.method} ${url.pathname}`;

  if (route === 'POST /api/stripe/webhook') {
    const raw = (await readBody(req, 1_000_000)).toString('utf8');
    if (!verifyStripe(raw, req.headers['stripe-signature'])) return send(res, 400, { error: 'Bad signature' });
    const event = JSON.parse(raw);
    if (event.type === 'checkout.session.completed' && event.data?.object?.payment_status === 'paid') {
      const s = event.data.object;
      const email = normEmail(s.customer_details?.email || s.customer_email);
      const refId = Number(s.client_reference_id) || null;
      const user = (refId && db.prepare('SELECT id FROM users WHERE id = ?').get(refId))
        || (email && db.prepare('SELECT id FROM users WHERE email = ?').get(email));
      db.prepare('INSERT OR IGNORE INTO purchases (event_id, email, user_id, created_at) VALUES (?,?,?,?)')
        .run(event.id, email, user ? user.id : null, now());
      if (user) db.prepare('UPDATE users SET paid = 1 WHERE id = ?').run(user.id);
    }
    return send(res, 200, { received: true });
  }

  if (req.method !== 'GET' && !sameOrigin(req)) return send(res, 403, { error: 'Cross-site request blocked' });

  if (route === 'GET /api/config') {
    return send(res, 200, { price: PRICE_LABEL, checkout: !!STRIPE_PAYMENT_LINK });
  }

  if (route === 'POST /api/signup') {
    if (limited(`signup:${clientIp(req)}`, 10, 3600)) return send(res, 429, { error: 'Too many attempts. Try again later.' });
    const b = await readJson(req);
    const email = normEmail(b.email);
    const password = String(b.password || '');
    const name = String(b.name || '').trim().slice(0, 80);
    if (!validEmail(email)) return send(res, 400, { error: 'Please enter a valid email address.' });
    if (password.length < 10 || password.length > 200) return send(res, 400, { error: 'Use a password of at least 10 characters. A passphrase of four random words works well.' });
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return send(res, 409, { error: 'An account with that email already exists. Try logging in.' });
    const info = db.prepare('INSERT INTO users (email, name, pass, marketing, created_at) VALUES (?,?,?,?,?)')
      .run(email, name, hashPassword(password), b.marketing ? 1 : 0, now());
    const userId = Number(info.lastInsertRowid);
    // If they bought before creating an account, unlock the course now.
    if (db.prepare('SELECT 1 FROM purchases WHERE email = ?').get(email)) {
      db.prepare('UPDATE users SET paid = 1 WHERE id = ?').run(userId);
      db.prepare('UPDATE purchases SET user_id = ? WHERE email = ? AND user_id IS NULL').run(userId, email);
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return send(res, 200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(createSession(userId), SESSION_DAYS * 86400) });
  }

  if (route === 'POST /api/login') {
    const b = await readJson(req);
    const email = normEmail(b.email);
    if (limited(`login:${clientIp(req)}`, 20, 900) || limited(`login:${email}`, 8, 900)) {
      return send(res, 429, { error: 'Too many attempts. Please wait 15 minutes and try again.' });
    }
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    // Always run a hash comparison so response time doesn't reveal whether the email exists.
    const ok = verifyPassword(String(b.password || ''), user ? user.pass : hashPassword('x'));
    if (!user || !ok) return send(res, 401, { error: 'Email or password is incorrect.' });
    return send(res, 200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(createSession(user.id), SESSION_DAYS * 86400) });
  }

  if (route === 'POST /api/logout') {
    const token = cookies(req).cc_session;
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
  }

  if (route === 'GET /api/course') {
    const user = currentUser(req);
    const course = loadCourse();
    for (const m of course.modules) for (const l of m.lessons) l.locked = !(user?.paid || FREE_LESSONS.has(l.id));
    return send(res, 200, course);
  }

  // Everything below needs a logged-in user.
  const user = currentUser(req);
  if (!user) return send(res, 401, { error: 'Please log in.' });

  if (route === 'GET /api/me') {
    let state = {};
    try { state = JSON.parse(user.state); } catch {}
    return send(res, 200, { user: publicUser(user), state });
  }

  if (route === 'PUT /api/state') {
    const b = await readJson(req);
    const json = JSON.stringify(b.state ?? {});
    if (json.length > 100_000) return send(res, 413, { error: 'Too much data.' });
    db.prepare('UPDATE users SET state = ? WHERE id = ?').run(json, user.id);
    return send(res, 200, { ok: true });
  }

  if (req.method === 'GET' && url.pathname.startsWith('/api/lesson/')) {
    const id = url.pathname.slice('/api/lesson/'.length);
    const lesson = loadLesson(id);
    if (!lesson) return send(res, 404, { error: 'Lesson not found.' });
    if (!user.paid && !FREE_LESSONS.has(id)) return send(res, 402, { error: 'This lesson is part of the full course.' });
    return send(res, 200, lesson);
  }

  if (route === 'GET /api/checkout') {
    if (!STRIPE_PAYMENT_LINK) return send(res, 503, { error: 'Checkout is not open yet.' });
    const link = new URL(STRIPE_PAYMENT_LINK);
    link.searchParams.set('client_reference_id', String(user.id));
    link.searchParams.set('prefilled_email', user.email);
    return send(res, 200, { url: link.toString() });
  }

  if (route === 'DELETE /api/me') {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
  }

  return send(res, 404, { error: 'Not found' });
}

// ---------- static ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy':
    "default-src 'self'; connect-src 'self' https://api.pwnedpasswords.com; img-src 'self' data:; media-src 'self'; " +
    "style-src 'self'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
};

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  if (!path.extname(rel)) rel += '.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, 'Forbidden');
  fs.readFile(file, (err, data) => {
    if (err) {
      return fs.readFile(path.join(PUBLIC_DIR, '404.html'), (e2, page) =>
        send(res, 404, e2 ? 'Not found' : page, e2 ? {} : { 'Content-Type': TYPES['.html'], ...SECURITY_HEADERS }));
    }
    const ext = path.extname(file);
    const longCache = ['.png', '.jpg', '.webp', '.svg', '.mp4', '.mp3'].includes(ext);
    res.writeHead(200, {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Cache-Control': longCache ? 'public, max-age=604800' : 'no-cache',
      ...SECURITY_HEADERS,
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    api(req, res, url).catch((err) => {
      if (!err.status) console.error(err);
      if (!res.headersSent) send(res, err.status || 500, { error: err.status ? err.message : 'Something went wrong.' });
    });
  } else if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(req, res, url);
  } else {
    send(res, 405, 'Method not allowed');
  }
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`CyberCobber running on http://localhost:${PORT}`));
}
module.exports = { server };

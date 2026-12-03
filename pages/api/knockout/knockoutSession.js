// lib/knockoutSession.js
// Short-lived signed sessions for venue organizers using the knockout dashboard.
// Your existing login proves who someone is once (we call its handler server-side); after that, the
// dashboard sends this signed token, which the knockout routes can verify without a database lookup.
// Needs KNOCKOUT_SESSION_SECRET (a random string of 32+ characters) in the server environment.
import crypto from 'crypto';

const secret = () => {
  const s = process.env.KNOCKOUT_SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
};
const mac = (body, s) => crypto.createHmac('sha256', s).update(body).digest('base64url');

export function signSession(org, ttlMs = 12 * 3600 * 1000) {
  const s = secret();
  if (!s) throw new Error('KNOCKOUT_SESSION_SECRET is missing or shorter than 32 characters');
  const body = Buffer.from(JSON.stringify({ sub: String(org.id), name: org.courseName || org.fullName || '', exp: Date.now() + ttlMs })).toString('base64url');
  return `${body}.${mac(body, s)}`;
}

// Returns { sub, name, exp } for a valid, unexpired token, otherwise null.
export function verifySession(token) {
  const s = secret();
  if (!s || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig = ''] = token.split('.');
  const good = Buffer.from(mac(body, s));
  const given = Buffer.from(sig);
  if (given.length !== good.length || !crypto.timingSafeEqual(given, good)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

// Calls an existing Next.js API handler (e.g. your /api/auth/login) in-process and captures its answer.
export async function runHandler(handler, req, overrides = {}) {
  let status = 200;
  let payload;
  const res = {
    setHeader() {}, getHeader() {}, end() { return res; },
    status(s) { status = s; return res; },
    json(p) { payload = p; return res; },
    send(p) { payload = p; return res; },
  };
  await handler({ method: 'POST', headers: req.headers, socket: req.socket, query: {}, cookies: {}, ...overrides }, res);
  return { status, payload };
}

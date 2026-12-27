import crypto from 'crypto';

// Server-only. Checks the x-admin-password header against ADMIN_PASSWORD.
// Fails closed if the variable isn't set.
export function isAdmin(req) {
  const expected = process.env.ADMIN_PASSWORD;
  const given = req.headers['x-admin-password'];
  if (!expected || typeof given !== 'string') return false;
  const hash = (v) => crypto.createHash('sha256').update(v).digest();
  try {
    return crypto.timingSafeEqual(hash(decodeURIComponent(given)), hash(expected));
  } catch {
    return false;
  }
}

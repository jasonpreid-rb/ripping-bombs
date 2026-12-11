import crypto from 'crypto';
import { supabaseAdmin } from '../../../lib/supabaseAdmin';

// Place at: pages/api/entries/evidence.js
// Admin only: mark a drive "more evidence required" (value: true) or clear it (false).
//
// Unlike delete.js, this route checks the admin password on the server. The
// admin panel sends the password it already holds in an x-admin-password header,
// and it is compared with the ADMIN_PASSWORD environment variable (set it in
// Vercel and .env.local). With no ADMIN_PASSWORD set, the route refuses everyone.

function authorised(req) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const given = String(req.headers['x-admin-password'] || '');
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!process.env.ADMIN_PASSWORD) return res.status(503).json({ error: 'ADMIN_PASSWORD is not set on the server' });
  if (!authorised(req)) return res.status(401).json({ error: 'Not authorised' });

  const { id, value } = req.body || {};
  if (!id || typeof value !== 'boolean') return res.status(400).json({ error: 'Need id and a true/false value' });

  try {
    const { error } = await supabaseAdmin.from('entries').update({ evidence_required: value }).eq('id', id);
    if (error) throw error;
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

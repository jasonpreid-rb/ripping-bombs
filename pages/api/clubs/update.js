import crypto from 'crypto';
import { supabaseAdmin } from '../../../lib/supabaseAdmin';

// Place at: pages/api/clubs/update.js
//
// Generic clubs-row update, service-role only. Used by db.updateOrg.
//
// INTERIM protection: privileged columns can only be changed with the admin
// password (ADMIN_PASSWORD env var, sent by db.updateOrg as x-admin-password).
// STILL OPEN: there is no per-user session check yet, so other columns on any
// row can still be edited by anyone who knows its id.

const ADMIN_ONLY = [
  'isPremium', 'status', 'badge', 'is_founding_member', 'accountType',
  'auth_user_id', 'ownerId', 'email',
];
// Never writable through this route, even by an admin.
const NEVER = ['id', 'pw'];

function isAdmin(req) {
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

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { id, fields } = req.body || {};
  if (!id || !fields || typeof fields !== 'object') {
    return res.status(400).json({ error: 'Missing id or fields' });
  }

  const admin = isAdmin(req);
  const safeFields = { ...fields };
  NEVER.forEach((k) => delete safeFields[k]);
  // Dropped rather than rejected, so a profile save that sends the whole
  // record back still works.
  if (!admin) ADMIN_ONLY.forEach((k) => delete safeFields[k]);

  try {
    const { data: current, error: readError } = await supabaseAdmin
      .from('clubs').select('*').eq('id', id).single();
    if (readError) throw readError;

    // The free trial can be started once, not restarted or extended.
    if (!admin && current.display_trial_started_at) delete safeFields.display_trial_started_at;

    let row = current;
    if (Object.keys(safeFields).length > 0) {
      const { data, error } = await supabaseAdmin
        .from('clubs').update(safeFields).eq('id', id).select().single();
      if (error) throw error;
      row = data;
    } else if (Object.keys(fields).length > 0) {
      return res.status(403).json({ error: 'Not allowed to change these fields' });
    }

    const { pw: _pw, ...safe } = row;
    res.status(200).json(safe);
  } catch (err) {
    console.error('CLUB UPDATE ERROR:', err);
    res.status(500).json({ error: 'Update failed' });
  }
}

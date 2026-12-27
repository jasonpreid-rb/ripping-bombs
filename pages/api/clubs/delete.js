import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { isAdmin } from '../../../lib/adminAuth';

// Place at: pages/api/clubs/delete.js
// Service-role delete for a clubs row — admin panel "Delete club" action.
// Also deletes the account's entries first (foreign key), matching the
// self-service delete-account.js route — previously this only deleted
// the clubs row and left that account's drive submissions orphaned in
// the entries table.
//
// Admin only: requires the admin password (see lib/adminAuth.js).

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' });

  const { id } = req.body || {};
  if (!id) return res.status(400).json({ error: 'Missing id' });

  try {
    const { error: entriesErr } = await supabaseAdmin.from('entries').delete().eq('orgId', id);
    if (entriesErr) throw entriesErr;

    const { error: clubErr } = await supabaseAdmin.from('clubs').delete().eq('id', id);
    if (clubErr) throw clubErr;

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('CLUB DELETE ERROR:', err);
    res.status(500).json({ error: 'Delete failed' });
  }
}

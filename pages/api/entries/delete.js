import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { isAdmin } from '../../../lib/adminAuth';

// Place at: pages/api/entries/delete.js
// Service-role delete for an entries row — admin panel "Delete drive" action.
//
// Admin only: requires the admin password (see lib/adminAuth.js).

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' });

  const { id } = req.body || {};
  if (!id) return res.status(400).json({ error: 'Missing id' });

  try {
    const { error } = await supabaseAdmin.from('entries').delete().eq('id', id);
    if (error) throw error;
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('ENTRY DELETE ERROR:', err);
    res.status(500).json({ error: 'Delete failed' });
  }
}

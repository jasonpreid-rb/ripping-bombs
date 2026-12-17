import { supabaseAdmin } from '../../../lib/supabaseAdmin';

// Place at: pages/api/championship/archive.js
// Public, read-only. GET /api/championship/archive?year=2027&index=1
// -> { archive: { frozenAt, standings } }   or   { archive: null } if not frozen yet.

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const year = Number(req.query.year);
  const index = Number(req.query.index);
  if (!year || !index) return res.status(400).json({ error: 'year and index required' });
  try {
    const { data, error } = await supabaseAdmin
      .from('championship_archive').select('frozen_at,standings')
      .eq('season_year', year).eq('championship_index', index).maybeSingle();
    if (error) throw error;
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.status(200).json({ archive: data ? { frozenAt: data.frozen_at, standings: data.standings } : null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

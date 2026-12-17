import { supabaseAdmin } from '../../../lib/supabaseAdmin';

// Place at: pages/api/championship/winners.js
// Public, read-only list of category winners from frozen championships, newest first.
//   GET /api/championship/winners              all winners (trophy page "Past champions")
//   GET /api/championship/winners?org=<clubs.id>   one player's wins (for profile pages)

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  try {
    let q = supabaseAdmin.from('championship_winners')
      .select('season_year,championship_index,category_id,org_id,player_name,country,points,best_dist,wins')
      .order('season_year', { ascending: false })
      .order('championship_index', { ascending: false })
      .order('category_id');
    if (req.query.org) q = q.eq('org_id', String(req.query.org));
    const { data, error } = await q;
    if (error) throw error;
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.status(200).json({ winners: data || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

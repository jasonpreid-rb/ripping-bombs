import { supabaseAdmin } from '../../lib/supabaseAdmin';
import { rosterFromClubs } from '../../lib/standingsBuild';

// Place at: pages/api/standings-roster.js
//
// Public, read-only list of registered player accounts for the 2027 standings
// page, so players who haven't scored yet can be shown on 0 points.
//
// Privacy: date of birth never leaves the server. Age is worked out here and
// only the resulting category id is returned, along with the same public
// fields the standings page already shows (name, country, Instagram handle).

// Set to true to list only players who switched on their public profile page
// (clubs.profileConsent). Left off so every registered player is listed.
const ONLY_WITH_PROFILE_CONSENT = false;

// Also used by pages/api/championship/standings.js
export async function loadRoster() {
  const cols = 'id,fullName,courseName,country,instagram,gender,dob' + (ONLY_WITH_PROFILE_CONSENT ? ',profileConsent' : '');
  let all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from('clubs').select(cols)
      .eq('accountType', 'simulator').eq('status', 'approved')
      .order('id').range(from, from + 999);
    if (error) throw error;
    all = all.concat(data || []);
    if (!data || data.length < 1000) break;
  }
  return rosterFromClubs(all, { onlyWithProfileConsent: ONLY_WITH_PROFILE_CONSENT });
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  try {
    const players = await loadRoster();
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.status(200).json({ players });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

import { supabase } from '../../../lib/supabaseClient';
import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { buildChampionships } from '../../../lib/championship';
import { buildStandingsByCategory, freezeStandings } from '../../../lib/standingsBuild';
import { loadRoster } from '../standings-roster';

// Place at: pages/api/championship/standings.js
// GET /api/championship/standings?year=2027&index=1
// -> { standings, handles, frozenAt }

// Only what the scoring code reads. Photos are fetched separately, web links only.
const ENTRY_COLS = 'orgId,player,dist,date,age,hcp,gender,is_simulator,eventId,evidence_required';

async function fetchAll(query) {
  let all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query().range(from, from + 999);
    if (error) throw error;
    all = all.concat(data || []);
    if (!data || data.length < 1000) return all;
  }
}

const entryQuery = cols => () => supabase.from('entries').select(cols)
  .eq('is_simulator', true).order('date').order('orgId').order('player').order('dist');
const entryKey = e => `${e.orgId}|${e.player}|${e.date}|${e.dist}`;

async function liveStandings(championships, index) {
  const [entries, photos, clubRows, roster] = await Promise.all([
    fetchAll(entryQuery(ENTRY_COLS)),
    fetchAll(() => entryQuery('orgId,player,dist,date,photo')().like('photo', 'http%')),
    fetchAll(() => supabase.from('clubs').select('id,courseName,fullName,country,instagram').order('id')),
    loadRoster().catch(() => []), // non-critical, as before
  ]);
  const photoBy = new Map(photos.map(p => [entryKey(p), p.photo]));
  entries.forEach(e => { e.photo = photoBy.get(entryKey(e)) || ''; });
  const clubs = clubRows.map(c => ({ id: c.id, name: c.courseName || c.fullName || '', country: c.country || '' }));
  const byCat = buildStandingsByCategory({ entries, clubs, roster, championships, championshipIndex: index });
  return { standings: freezeStandings(byCat), clubRows };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const year = Number(req.query.year);
  const index = Number(req.query.index);
  const championships = year ? buildChampionships(year) : [];
  const champ = championships.find(c => c.index === index);
  if (!champ) return res.status(400).json({ error: 'year and index required' });

  try {
    let standings, clubRows, frozenAt = null;
    if (Date.now() > champ.end) {
      const { data } = await supabaseAdmin
        .from('championship_archive').select('frozen_at,standings')
        .eq('season_year', year).eq('championship_index', index).maybeSingle();
      if (data) {
        standings = data.standings;
        frozenAt = data.frozen_at;
        clubRows = await fetchAll(() => supabase.from('clubs').select('id,instagram').order('id'));
      }
    }
    if (!standings) ({ standings, clubRows } = await liveStandings(championships, index));

    // Instagram handles, only for players who appear in these standings
    const shown = new Set(Object.values(standings).flat().map(r => String(r.orgId)));
    const handles = {};
    clubRows.forEach(c => { if (c.instagram && shown.has(String(c.id))) handles[c.id] = c.instagram; });

    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
    res.status(200).json({ standings, handles, frozenAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

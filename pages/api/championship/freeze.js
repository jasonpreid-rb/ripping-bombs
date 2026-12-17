import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { SEASON_YEAR, buildChampionships } from '../../../lib/championship';
import { rosterFromClubs, buildStandingsByCategory, freezeStandings } from '../../../lib/standingsBuild';

// Place at: pages/api/championship/freeze.js
//
// Saves the FINAL standings of finished championships into championship_archive
// and records each category winner in championship_winners.
//
// Protected: send  Authorization: Bearer <CRON_SECRET>  (set CRON_SECRET in your
// environment; Vercel Cron sends this header automatically when it is set).
//
//   GET/POST /api/championship/freeze                       freeze every finished, not-yet-archived championship of the season
//   GET/POST /api/championship/freeze?index=1               just championship 1
//   GET/POST /api/championship/freeze?index=1&force=1       re-freeze (overwrites), e.g. after a late evidence decision
//   add &year=2027 to target a specific season (defaults to SEASON_YEAR)
//
// A championship is only frozen GRACE_DAYS after it ends, so late evidence
// decisions on the last drives are in before the result is locked.

const GRACE_DAYS = 2;
const DAY = 86400000;

async function fetchAll(table, cols, order = 'id') {
  let all = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin.from(table).select(cols).order(order).range(from, from + 999);
    if (error) throw error;
    all = all.concat(data || []);
    if (!data || data.length < 1000) break;
  }
  return all;
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).end();
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const year = Number(req.query.year) || SEASON_YEAR;
    const only = Number(req.query.index) || null;
    const force = req.query.force === '1';
    const now = Date.now();
    const champs = buildChampionships(year);

    const { data: existing, error: exErr } = await supabaseAdmin
      .from('championship_archive').select('championship_index').eq('season_year', year);
    if (exErr) throw exErr;
    const done = new Set((existing || []).map(r => r.championship_index));

    const todo = champs.filter(c =>
      (!only || c.index === only) &&
      (force || now > c.end + GRACE_DAYS * DAY) &&
      (force || !done.has(c.index)));
    if (!todo.length) return res.status(200).json({ year, frozen: [], note: 'Nothing to freeze' });

    // Same inputs the standings page uses (only the columns scoring needs; never emails)
    const [entries, clubRows] = await Promise.all([
      fetchAll('entries', 'id,orgId,player,dist,date,gender,age,hcp,is_simulator,eventId,evidence_required,photo'),
      fetchAll('clubs', 'id,courseName,fullName,country,instagram,gender,dob,accountType,status'),
    ]);
    const clubs = clubRows.map(c => ({ id: c.id, name: c.courseName || c.fullName || '', country: c.country || '', instagram: c.instagram || '' }));
    const roster = rosterFromClubs(clubRows.filter(c => c.accountType === 'simulator' && c.status === 'approved'));

    const frozen = [];
    for (const champ of todo) {
      const byCat = buildStandingsByCategory({ entries, clubs, roster, championships: champs, championshipIndex: champ.index });
      const standings = freezeStandings(byCat);
      const frozenAt = new Date().toISOString();

      const up = await supabaseAdmin.from('championship_archive')
        .upsert({ season_year: year, championship_index: champ.index, frozen_at: frozenAt, standings }, { onConflict: 'season_year,championship_index' });
      if (up.error) throw up.error;

      const winners = [];
      Object.keys(standings).forEach(cat => {
        const w = standings[cat].find(r => !r.zero && r.position === 1);
        if (w) winners.push({
          season_year: year, championship_index: champ.index, category_id: cat,
          org_id: String(w.orgId), player_key: w.key, player_name: w.player, country: w.country || null,
          points: w.points, best_dist: w.bestDist, wins: w.wins, frozen_at: frozenAt,
        });
      });
      const del = await supabaseAdmin.from('championship_winners').delete().eq('season_year', year).eq('championship_index', champ.index);
      if (del.error) throw del.error;
      if (winners.length) {
        const ins = await supabaseAdmin.from('championship_winners').insert(winners);
        if (ins.error) throw ins.error;
      }
      frozen.push({ index: champ.index, winners: winners.length, players: Object.values(standings).reduce((n, l) => n + l.length, 0) });
    }
    res.status(200).json({ year, frozen });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

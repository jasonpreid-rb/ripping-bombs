// pages/api/weekly-social-data.js
//
// Weekly results as JSON for the social video/caption script (make_video.py).
//
//   GET /api/weekly-social-data                 -> last full week (default; use on Monday)
//   GET /api/weekly-social-data?week=current    -> the week in progress
//   GET /api/weekly-social-data?week=2026-11-16 -> the week containing that date
//
// Auth: send  Authorization: Bearer <SOCIAL_DATA_TOKEN>  (set that env var in
// Vercel and .env.local). With no token configured the route refuses everyone.
//
// Rules mirror the homepage "Category Leaders" section (pages/index.jsx):
// Monday-start weeks, approved accounts only, one row per player (their best
// drive), top 3 per category. Categories come from lib/categories.js (viewForEntry),
// so they always match the site.
// Differences from the homepage, on purpose:
//   - Weeks are calculated in UTC from the entry's date, so the answer doesn't
//     depend on the time zone of whoever (or whatever) is asking.
//   - Demo/sample rows (see isSampleId in lib/data.js) are left out.
//   - Drives flagged "more evidence required" by an admin are left out.
//   - Instagram handles are only included for adult player accounts. Never for
//     Youth or 13 & Under, never for under-18s, and never a venue's handle (a club account that
//     submits a drive for someone else would otherwise tag the club, not the player).

import crypto from 'crypto';
import { viewForEntry, playerKeyOf, bestDistByPlayer } from '../../lib/categories';
import { isSampleId } from '../../lib/data';

const DAY_MS = 86400000;
const TAG_MIN_AGE = 18; // keep in step with HANDLE_MIN_AGE in pages/register.jsx
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const NO_TAG = ['youth', 'under13']; // categories where handles are never sent

// Category ids come from viewForEntry in lib/categories.js (the single source of truth).
const CATEGORIES = [
  { key: 'bomb400', label: 'Bomb Squad (400+)',    view: 'bomb400' },
  { key: 'bomb300', label: 'Bomb Squad (300-399)', view: 'bomb300' },
  { key: 'mens',    label: "Men's Open",           view: 'men' },
  { key: 'womens',  label: 'Women',                view: 'women' },
  { key: 'youth',   label: 'Youth (14-16)',        view: 'youth' },
  { key: 'under13', label: '13 & Under',           view: 'under12' },
];

function mondayOf(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay(); // 0 = Sun
  d.setUTCDate(d.getUTCDate() + ((day === 0 ? -6 : 1) - day));
  return d;
}

const iso = d => d.toISOString().slice(0, 10);

// One row per player (their best drive). Same key as the homepage.
function bestPerPlayer(list) {
  const best = {};
  list.forEach(e => {
    const k = `${e.orgId}|${String(e.player || '').trim().toLowerCase()}`;
    if (!best[k] || Number(e.dist) > Number(best[k].dist)) best[k] = e;
  });
  return Object.values(best);
}

function cleanHandle(h) {
  let v = String(h || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@+/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : null;
}

function authorised(req) {
  const token = process.env.SOCIAL_DATA_TOKEN;
  if (!token) return false;
  const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  if (!process.env.SOCIAL_DATA_TOKEN) return res.status(503).json({ error: 'SOCIAL_DATA_TOKEN is not set on the server' });
  if (!authorised(req)) return res.status(401).json({ error: 'Unauthorised' });

  const which = String(req.query.week || 'last');
  let start;
  if (/^\d{4}-\d{2}-\d{2}$/.test(which)) {
    const d = new Date(`${which}T00:00:00Z`);
    if (isNaN(d.getTime())) return res.status(400).json({ error: 'Bad date' });
    start = mondayOf(d);
  } else if (which === 'current' || which === 'last') {
    start = mondayOf(new Date());
    if (which === 'last') start = new Date(start.getTime() - 7 * DAY_MS);
  } else {
    return res.status(400).json({ error: 'week must be last, current or YYYY-MM-DD' });
  }
  const end = new Date(start.getTime() + 7 * DAY_MS); // exclusive

  try {
    const { supabase } = await import('../../lib/supabaseClient');

    const { data: entries, error: eErr } = await supabase
      .from('entries')
      .select('id, orgId, player, dist, hcp, age, gender, is_simulator, date, evidence_required')
      .gte('date', iso(start))
      .lt('date', iso(end))
      .order('dist', { ascending: false })
      .limit(5000);
    if (eErr) throw eErr;

    const orgIds = [...new Set((entries || []).map(e => e.orgId).filter(Boolean))];
    let orgs = [];
    if (orgIds.length) {
      const { data, error: oErr } = await supabase
        .from('clubs')
        .select('id, status, accountType, instagram, country')
        .in('id', orgIds)
        .eq('status', 'approved');
      if (oErr) throw oErr;
      orgs = data || [];
    }
    const orgById = new Map(orgs.map(o => [o.id, o]));

    // A man's category (Bomb Squad 400+, 300+ or Men's Open) depends on his LONGEST drive
    // of all time, not this week's, so load every counted drive for these players.
    const allTime = [];
    if (orgs.length) {
      for (let p = 0; p < 50; p++) {
        const { data, error } = await supabase
          .from('entries')
          .select('id, orgId, player, dist, evidence_required')
          .in('orgId', orgs.map(o => o.id))
          .order('id', { ascending: true })
          .range(p * 1000, (p + 1) * 1000 - 1);
        if (error) throw error;
        allTime.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
    }
    const bestMap = bestDistByPlayer(
      allTime.filter(e => !isSampleId(e.id) && !isSampleId(e.orgId) && !e.evidence_required)
    );

    const approved = (entries || []).filter(e => orgById.has(e.orgId) && !isSampleId(e.id) && !isSampleId(e.orgId) && !e.evidence_required);

    const categories = CATEGORIES.map(cat => {
      const top = bestPerPlayer(approved)
        .filter(e => viewForEntry(e, bestMap.get(playerKeyOf(e))).id === cat.view)
        .sort((a, b) => Number(b.dist) - Number(a.dist))
        .slice(0, 3);
      return {
        key: cat.key,
        name: cat.label,
        tagAllowed: !NO_TAG.includes(cat.key),
        leaders: top.map(e => {
          const org = orgById.get(e.orgId);
          const canTag = !NO_TAG.includes(cat.key) && org.accountType !== 'club' && Number(e.age) >= TAG_MIN_AGE;
          return {
            name: String(e.player || '').trim(),
            dist: Number(e.dist),
            instagram: canTag ? cleanHandle(org.instagram) : null,
            country: org.country || null,
          };
        }),
      };
    });

    return res.status(200).json({
      weekLabel: `Week of ${start.getUTCDate()} ${MONTHS[start.getUTCMonth()]}`,
      weekStart: iso(start),
      weekEnd: iso(new Date(end.getTime() - DAY_MS)),
      totalDrives: approved.length,
      categories,
    });
  } catch (err) {
    console.error('weekly-social-data error:', err);
    return res.status(502).json({ error: 'Could not load results' });
  }
}

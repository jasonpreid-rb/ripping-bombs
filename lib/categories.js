// lib/categories.js
//
// Single source of truth for the Ripping Bombs categories.
//
// Every player is in exactly ONE category, worked out automatically:
//   Women            - all ages, all handicaps
//   13 & Under       - age 13 and under
//   Youth            - age 14-16
//   Bomb Squad 400+  - men 17+ whose longest drive is 400 yds or more
//   Bomb Squad 300+  - men 17+ whose longest drive is 300-399 yds
//   Men's Open       - every other man 17+ (any handicap, any age)
//
// Women and juniors stay in their own categories at any distance.
// Bomb Squad is earned: it is based on the player's LONGEST drive, so a man who
// hits 308 stays in Bomb Squad 300+ even if his next drive is 292.
// All distances are in yards, which is how drives are stored.
//
// History: the High Handicap split (cutoff 20, then 15) and the Senior (55+)
// category were retired in Dec 2026 when Bomb Squad was introduced.
// HIGH_HCP_THRESHOLD is kept because the handicap filter and the
// /longest-drive-high-handicap page still use it.
//
// Plain ES module with no dependencies, so it works in both the Next.js
// pages and the edge-runtime OG image routes.

export const HIGH_HCP_THRESHOLD = 15;

export const BOMB_SQUAD_MIN = 300;    // Bomb Squad 300+ starts here (yds)
export const BOMB_SQUAD_ELITE = 400;  // Bomb Squad 400+ starts here (yds)
export const ADULT_MIN_AGE = 17;      // men 17 and over are Bomb Squad / Men's Open
// URL filter value for "17 and over" (the leaderboard's custom age format).
export const ADULT_AGE_QUERY = 'age:17-110';

export function playerKeyOf(e) {
  return `${e.orgId}::${String(e.player || '').trim().toLowerCase()}`;
}

// Longest drive per player: Map of playerKey -> best distance (yds).
// Pass only the drives that should count (approved, no evidence_required).
export function bestDistByPlayer(list) {
  const best = new Map();
  for (const e of list || []) {
    const d = Number(e.dist);
    if (!Number.isFinite(d)) continue;
    const k = playerKeyOf(e);
    if (!best.has(k) || d > best.get(k)) best.set(k, d);
  }
  return best;
}

// Which Bomb Squad band a best distance falls in: '400+', '300-399' or 'u300'.
export function bestBand(dist) {
  const d = Number(dist);
  if (d >= BOMB_SQUAD_ELITE) return '400+';
  if (d >= BOMB_SQUAD_MIN) return '300-399';
  return 'u300';
}

// ---------------------------------------------------------------------------
// Leaderboard "views": the category a drive belongs to, expressed as the same
// URL filters the leaderboard page reads (gender / age / best). Used after a
// submission to rank the player and to send them to the right leaderboard.
//
// `best` is the player's longest drive (yds). Pass it whenever you know it -
// a man whose best is 310 is Bomb Squad even if THIS drive was 280. If it is
// left out, the drive's own distance is used.
// ---------------------------------------------------------------------------
export function viewForEntry(e, best) {
  const age = Number(e.age);
  const reach = Math.max(best != null ? Number(best) || 0 : 0, Number(e.dist) || 0);
  if (e.gender === 'female') return { id: 'women', label: "Women's", query: { gender: 'female' } };
  if (age <= 13) return { id: 'under12', label: '13 & Under', query: { age: 'u14' } };
  if (age <= 16) return { id: 'youth', label: 'Youth', query: { age: '14-16' } };
  const band = bestBand(reach);
  if (band === '400+') {
    return { id: 'bomb400', label: 'Bomb Squad 400+', query: { gender: 'male', age: ADULT_AGE_QUERY, best: '400+' } };
  }
  if (band === '300-399') {
    return { id: 'bomb300', label: 'Bomb Squad 300+', query: { gender: 'male', age: ADULT_AGE_QUERY, best: '300-399' } };
  }
  return { id: 'men', label: "Men's Open", query: { gender: 'male', age: ADULT_AGE_QUERY, best: 'u300' } };
}

// Same as viewForEntry, but works out the player's longest drive from the
// full entry list (approved accounts only, evidence-flagged drives ignored).
export function viewForPlayerEntry({ entries, isApproved, entry }) {
  const key = playerKeyOf(entry);
  let best = Number(entry.dist) || 0;
  for (const x of entries || []) {
    if (x.evidence_required) continue;
    if (isApproved && !isApproved(x.orgId)) continue;
    if (playerKeyOf(x) !== key) continue;
    const d = Number(x.dist);
    if (d > best) best = d;
  }
  return viewForEntry(entry, best);
}

// Same matching rules as the leaderboard's own filters for these values.
// `bestOf` (optional) is a Map from bestDistByPlayer or a function e -> best yds;
// without it a drive's own distance stands in for the player's best, which is
// right for one-row-per-player lists such as rankInView's.
export function entryInView(e, q, bestOf) {
  if (q.gender && e.gender !== q.gender) return false;
  if (q.hcp === 'u15' && !(Number(e.hcp) < HIGH_HCP_THRESHOLD)) return false;
  if (q.hcp === 'o15' && !(Number(e.hcp) >= HIGH_HCP_THRESHOLD)) return false;
  if (q.age === 'u16' && !(Number(e.age) < 16)) return false;
  const custom = /^age:(\d{1,3})-(\d{1,3})$/.exec(String(q.age || ''));
  if (custom) {
    const lo = Math.min(Number(custom[1]), Number(custom[2]));
    const hi = Math.max(Number(custom[1]), Number(custom[2]));
    const a = Number(e.age);
    if (!(a >= lo && a <= hi)) return false;
  }
  if (q.age === 'u14' && !(Number(e.age) < 14)) return false;
  if (q.age === '14-16' && !(Number(e.age) >= 14 && Number(e.age) <= 16)) return false;
  if (q.age === '55+' && !(Number(e.age) >= 55)) return false;
  if (q.best) {
    let d;
    if (typeof bestOf === 'function') d = bestOf(e);
    else if (bestOf && typeof bestOf.get === 'function') d = bestOf.get(playerKeyOf(e));
    if (d == null || !Number.isFinite(Number(d))) d = Number(e.dist);
    if (bestBand(d) !== q.best) return false;
  }
  return true;
}

// All-time rank of a player in a view, the way the leaderboard shows it:
// only approved accounts, one row per player (their longest drive), by distance.
export function rankInView({ entries, isApproved, entry, query }) {
  const best = new Map();
  for (const x of entries) {
    if (!isApproved(x.orgId)) continue;
    const k = playerKeyOf(x);
    const cur = best.get(k);
    if (!cur || Number(x.dist) > Number(cur.dist)) best.set(k, x);
  }
  // If the player's longest drive puts them in a different view than the
  // drive just submitted (e.g. a 280 from a man whose best is 310), rank them
  // in the view their longest drive belongs to.
  let q = query;
  const own = best.get(playerKeyOf(entry));
  if (own && !entryInView(own, q)) q = viewForEntry(own).query;
  const rows = [...best.values()]
    .filter(x => entryInView(x, q))
    .sort((a, b) => Number(b.dist) - Number(a.dist));
  const idx = rows.findIndex(x => playerKeyOf(x) === playerKeyOf(entry));
  return { rank: idx + 1, total: rows.length };
}

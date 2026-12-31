// lib/championship.js
// 2027 Golf Simulator League — four 3-month championships. Pure scoring logic. No DB writes, no new tables.
// Everything is computed on the fly from the existing `entries` + `clubs` data.

import { viewForEntry, bestBand } from './categories'

export const SEASON_YEAR = 2027
export const CHAMPIONSHIP_LIVE = Date.now() >= Date.UTC(SEASON_YEAR, 0, 1) // on from 00:00 UTC, 1 Jan
export const DIST_UNIT = 'yds'           // change if entries are stored in metres

export const POINTS_TABLE = [100, 70, 50, 40, 30, 20] // 1st..6th
export const POINTS_FLOOR = 10                          // 7th and below

// Same six categories as lib/categories.js (ids match viewForEntry's ids).
export const CHAMPIONSHIP_CATEGORIES = [
  { id: 'bomb400',  label: 'Bomb Squad 400+' },
  { id: 'bomb300',  label: 'Bomb Squad 300+' },
  { id: 'men',      label: "Men's Open" },
  { id: 'women',    label: 'Women' },
  { id: 'under12',  label: '13 & Under' },
  { id: 'youth',    label: 'Youth' },
]

const DAY = 86400000
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
export const WEEKS_PER_CHAMPIONSHIP = 13

// Four separate championships, one per calendar quarter (UTC):
// 1 Jan–Mar · 2 Apr–Jun · 3 Jul–Sep · 4 Oct–Dec
export function buildChampionships(year = SEASON_YEAR) {
  return [0, 1, 2, 3].map(i => ({
    index: i + 1,
    name: `Championship ${i + 1}`,
    months: `${MONTHS[i * 3]} – ${MONTHS[i * 3 + 2]}`,
    start: Date.UTC(year, i * 3, 1),
    end: Date.UTC(year, i * 3 + 3, 1) - 1,
  }))
}

export function currentChampionshipIndex(list, now = Date.now()) {
  const c = list.find(c => now >= c.start && now <= c.end)
  return c ? c.index : 1
}

// Weeks run Monday–Sunday (UTC). Week 1 is longer: it starts on the championship's
// first day and runs to the first Sunday that gives it at least 7 days. Week 13 ends
// with the quarter, so it is usually short (Comp 1: Mon 29 – Wed 31 Mar 2027).
function weekTwoStart(champ) {
  const earliest = champ.start + 7 * DAY
  const daysToMonday = (8 - new Date(earliest).getUTCDay()) % 7
  return earliest + daysToMonday * DAY
}
export function weekOf(ts, champ) {
  const second = weekTwoStart(champ)
  if (ts < second) return 1
  return Math.min(WEEKS_PER_CHAMPIONSHIP, Math.floor((ts - second) / (7 * DAY)) + 2)
}
export function weekBounds(w, champ) {
  const second = weekTwoStart(champ)
  if (w <= 1) return { start: champ.start, end: second - 1 }
  const start = second + (w - 2) * 7 * DAY
  const end = w >= WEEKS_PER_CHAMPIONSHIP ? champ.end : start + 7 * DAY - 1
  return { start, end }
}

export function pointsForRank(rank) {
  return rank <= POINTS_TABLE.length ? POINTS_TABLE[rank - 1] : POINTS_FLOOR
}

export function parseTs(d) {
  const ts = Date.parse(d)
  return Number.isFinite(ts) ? ts : null
}

export function playerKey(e) {
  return `${e.orgId}|${String(e.player || '').trim().toLowerCase()}`
}

// Category of a single drive, using the shared rules in lib/categories.js: Women
// (any age/handicap), 13 & Under, Youth (14-16), then men 17+ by their LONGEST drive:
// Bomb Squad 400+, Bomb Squad 300+, or Men's Open. `best` is that longest drive in yards;
// without it the drive's own distance is used.
export function categoryOf(e, best) {
  const female = /^(f|w)/i.test(String(e.gender || ''))
  return viewForEntry({ ...e, gender: female ? 'female' : 'male' }, best).id
}

// Men's Open / Bomb Squad are one adult-men group that a player moves up through.
const BAND_TO_CATEGORY = { '400+': 'bomb400', '300-399': 'bomb300', 'u300': 'men' }

// entries: rows from `entries`; clubs: rows from `clubs` (id, name, country)
export function computeStandings({ entries, clubs, championships, championshipIndex, categoryId }) {
  const clubById = {}
  ;(clubs || []).forEach(c => { clubById[c.id] = c })
  const champ = championships.find(c => c.index === championshipIndex)

  // Eligible drives: simulator, not a venue custom event, not flagged "more evidence required", valid distance + date, inside this championship
  const clean = []
  for (const e of entries || []) {
    if (!e.is_simulator || e.eventId || e.evidence_required) continue
    const dist = Number(e.dist)
    const ts = parseTs(e.date)
    if (!(dist > 0) || ts == null || ts < champ.start || ts > champ.end) continue
    clean.push({ ...e, dist, ts, key: playerKey(e) })
  }
  clean.sort((a, b) => a.ts - b.ts)

  // Categories are automatic (no selection step). Women / 13 & Under / Youth are locked
  // from a player's first drive in this championship. Adult men start in Men's Open and
  // move UP to Bomb Squad 300+ / 400+ the week they record a drive that long, never down.
  // The band is worked out from drives inside this championship only, so every championship
  // starts fresh. Points already earned stay in the category they were earned in.
  const lock = {}
  for (const e of clean) if (!lock[e.key]) lock[e.key] = categoryOf(e)
  const base = key => (lock[key] === 'women' || lock[key] === 'under12' || lock[key] === 'youth') ? lock[key] : 'men'

  const byPlayer = {}
  for (const e of clean) (byPlayer[e.key] = byPlayer[e.key] || []).push(e)
  const bestUpTo = (key, ts) => (byPlayer[key] || []).reduce((m, x) => (x.ts <= ts && x.dist > m ? x.dist : m), 0)

  // Group by week, then by player (best drive of the week counts)
  const weeksAll = {}
  for (const e of clean) {
    const w = weekOf(e.ts, champ)
    ;(weeksAll[w] = weeksAll[w] || {})[e.key] = (weeksAll[w][e.key] || []).concat(e)
  }

  // A player's category for a week is set by their longest drive up to the end of that
  // week's drives (so a 310 on Thursday puts the whole week in Bomb Squad). Keep only the
  // players who are in the category being scored.
  const weeks = {}
  for (const w of Object.keys(weeksAll)) {
    for (const [key, list] of Object.entries(weeksAll[w])) {
      const cat = base(key) === 'men'
        ? BAND_TO_CATEGORY[bestBand(bestUpTo(key, Math.max(...list.map(x => x.ts))))]
        : base(key)
      if (cat !== categoryId) continue
      ;(weeks[w] = weeks[w] || {})[key] = list
    }
  }

  const players = {}
  for (const w of Object.keys(weeks).map(Number).sort((a, b) => a - b)) {
    const ranked = Object.entries(weeks[w]).map(([key, list]) => {
      const sorted = [...list].sort((a, b) => b.dist - a.dist || a.ts - b.ts)
      return { key, best: sorted[0], extras: sorted.slice(1) }
    }).sort((a, b) => b.best.dist - a.best.dist || a.best.ts - b.best.ts)

    const bounds = weekBounds(w, champ)
    ranked.forEach((r, i) => {
      const rank = i + 1
      const club = clubById[r.best.orgId] || {}
      const p = players[r.key] = players[r.key] || {
        key: r.key, player: r.best.player, orgId: r.best.orgId,
        venue: club.name || '', country: (club.country || '').toLowerCase(),
        points: 0, ranks: [], bestDist: 0, weeks: [],
      }
      const pts = pointsForRank(rank)
      p.points += pts
      p.ranks.push(rank)
      p.bestDist = Math.max(p.bestDist, r.best.dist)
      p.weeks.push({
        week: w, weekStart: bounds.start, weekEnd: bounds.end,
        rank, points: pts, fieldSize: ranked.length,
        best: r.best, extras: r.extras,
      })
    })
  }

  // F1-style order: points, then countback of 1st/2nd/3rd… finishes, then best drive
  const countback = p => [1, 2, 3, 4, 5, 6].map(n => p.ranks.filter(r => r === n).length)
  const rows = Object.values(players).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    const ca = countback(a), cb = countback(b)
    for (let i = 0; i < ca.length; i++) if (cb[i] !== ca[i]) return cb[i] - ca[i]
    if (b.bestDist !== a.bestDist) return b.bestDist - a.bestDist
    return String(a.player).localeCompare(String(b.player))
  })
  rows.forEach((r, i) => { r.position = i + 1; r.wins = r.ranks.filter(x => x === 1).length })
  return rows
}

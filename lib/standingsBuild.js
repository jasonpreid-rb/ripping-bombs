// lib/standingsBuild.js
//
// Shared by pages/2027-standings.jsx (live view) and pages/api/championship/freeze.js
// (saving final results), so both always produce identical standings.
// Plain ES module, no dependencies beyond ./championship.

import { CHAMPIONSHIP_CATEGORIES, computeStandings, categoryOf, parseTs, playerKey } from './championship'

export function ageFromDob(dob, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || ''))
  if (!m) return null
  let age = now.getUTCFullYear() - Number(m[1])
  const before = (now.getUTCMonth() + 1 - Number(m[2])) || (now.getUTCDate() - Number(m[3]))
  if (before < 0) age -= 1
  return age >= 0 && age < 120 ? age : null
}

// SERVER ONLY (needs date of birth). Turns approved simulator accounts into
// [{ id, name, country, instagram, categoryId }]. Date of birth is never returned.
// Registration has no drives yet, so men are placed in Men's Open ("men"); Bomb Squad is earned
// by a 300+ yard drive inside a championship.
// A missing date of birth also counts as an adult (age 30), so nobody is left off the list.
export function rosterFromClubs(clubRows, { onlyWithProfileConsent = false } = {}) {
  const players = []
  for (const c of clubRows || []) {
    if (onlyWithProfileConsent && !c.profileConsent) continue
    const name = String(c.fullName || c.courseName || '').trim()
    const gender = String(c.gender || '').trim()
    if (!name || !gender) continue
    const female = /^(f|w)/i.test(gender)
    const age = ageFromDob(c.dob)
    players.push({
      id: c.id, name, country: c.country || '', instagram: c.instagram || '',
      categoryId: categoryOf({ gender, age: age ?? 30, hcp: 0 }),
    })
  }
  return players
}

// Standings for every category in one championship. Registered players with no
// scoring drive in it are appended on 0 pts (zero: true, position: null).
export function buildStandingsByCategory({ entries, clubs, roster = [], championships, championshipIndex }) {
  const out = {}
  CHAMPIONSHIP_CATEGORIES.forEach(c => {
    out[c.id] = computeStandings({ entries, clubs, championships, championshipIndex, categoryId: c.id })
  })

  // Most recent simulator drive per account, so a returning player keeps the age / gender
  // category (Women, 13 & Under, Youth) they last submitted in. Adult men always start a
  // championship in Men's Open: Bomb Squad is earned inside each championship.
  const latest = {}
  ;(entries || []).forEach(e => {
    if (!e.is_simulator || !e.orgId) return
    const ts = parseTs(e.date) || 0
    if (!latest[e.orgId] || ts > latest[e.orgId].ts) latest[e.orgId] = { ts, e }
  })

  const champ = championships.find(c => c.index === championshipIndex)
  const scored = new Set()
  Object.values(out).forEach(list => list.forEach(r => scored.add(String(r.orgId))))
  const zero = {}
  roster.forEach(p => {
    if (scored.has(String(p.id))) return
    // Account ids are creation timestamps: don't list someone in a championship that ended before they joined
    const created = Number(p.id)
    if (champ && Number.isFinite(created) && created > champ.end) return
    const last = latest[p.id]
    const catId = last ? categoryOf({ ...last.e, dist: 0 }) : p.categoryId
    if (!catId || !out[catId]) return
    ;(zero[catId] = zero[catId] || []).push({
      key: playerKey({ orgId: p.id, player: p.name }), player: p.name, orgId: p.id, venue: '',
      country: String(p.country || '').toLowerCase(), points: 0, ranks: [], bestDist: 0, weeks: [], wins: 0,
      position: null, zero: true,
    })
  })
  Object.keys(zero).forEach(id => {
    zero[id].sort((a, b) => String(a.player).localeCompare(String(b.player)))
    out[id] = out[id].concat(zero[id])
  })
  return out
}

const safePhoto = p => (typeof p === 'string' && /^https?:/.test(p) ? p : '')

// Trim standings to what the page shows, so nothing private (emails etc.) is ever
// copied into the public archive. Same shape the page already reads.
export function freezeStandings(byCat) {
  const out = {}
  Object.keys(byCat).forEach(id => {
    out[id] = byCat[id].map(r => ({
      key: r.key, player: r.player, orgId: r.orgId, venue: r.venue || '', country: r.country || '',
      points: r.points, ranks: r.ranks || [], bestDist: r.bestDist || 0, wins: r.wins || 0,
      position: r.position ?? null, zero: !!r.zero,
      weeks: (r.weeks || []).map(w => ({
        week: w.week, weekStart: w.weekStart, weekEnd: w.weekEnd, rank: w.rank, points: w.points, fieldSize: w.fieldSize,
        best: { ts: w.best.ts, dist: w.best.dist, photo: safePhoto(w.best.photo) },
        extras: (w.extras || []).map(x => ({ ts: x.ts, dist: x.dist })),
      })),
    }))
  })
  return out
}

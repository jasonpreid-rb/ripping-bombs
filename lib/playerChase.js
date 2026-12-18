// lib/playerChase.js
//
// Turns the league standings into a *personal* chase plan for one player:
// where they stand, who is just above / below them, and — the important bit —
// the smallest drives that would move them up, worked out by re-running the
// weekly scoring with a hypothetical distance.
//
// Pure functions only (no React, no Supabase), so it can be unit-tested and the
// dashboard component stays dumb. It reads the same row shape that
// computeStandings() returns and 2027-standings.jsx already renders:
//
//   row = { key, orgId, player, position, points, bestDist, wins,
//           weeks: [{ week, best: { dist }, rank, fieldSize, points, weekStart, weekEnd }] }
//
// Why simulate instead of just "beat the next rung"? Passing someone in a week
// doesn't only add points to you — it can push them DOWN a points tier, which
// changes the season table twice over. Re-scoring the whole week is the only way
// to say honestly "this drive takes you from P12 to P10".

const DAY = 86400000;
const WEEK = 7 * DAY;

export const toMs = (v) => {
  if (v == null) return NaN;
  if (typeof v === 'number') return v;
  if (v instanceof Date) return v.getTime();
  return new Date(v).getTime();
};
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round1 = (x) => Math.round(x * 10) / 10;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// Smallest distance that STRICTLY beats d on the 1-yard grid (whole numbers) or the
// 0.1 grid (when any distance in play has a decimal). A tie never counts as a pass, so
// every target shown is safe whatever the league's weekly tie rule turns out to be.
const justAbove = (d, whole) => (whole ? Math.floor(d + 1e-9) + 1 : Math.floor(d * 10 + 1e-9) / 10 + 0.1);

export function pointsForRank(rank, table, floor) {
  return rank >= 1 && rank <= table.length ? table[rank - 1] : floor;
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// "Dana Kowalski" -> "Dana K."  (the standings page shows full names; in running
// text a short form reads better and keeps the card compact)
export function shortName(full) {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Another player';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

function findMe(standingsByCat, categories, orgId) {
  let best = null;
  for (const c of categories) {
    const rows = standingsByCat[c.id] || [];
    for (const r of rows) {
      if (String(r.orgId) !== String(orgId)) continue;
      // A player can appear in two categories in one tournament (Men's Open, then Bomb
      // Squad once they hit 300+). Prefer the category of their most recent scored week,
      // i.e. the one they're in now; then the one they've played the most in.
      const lastWeek = (r.weeks || []).reduce((m, w) => Math.max(m, num(w.week)), 0);
      const score = lastWeek * 1e9 + (r.weeks?.length || 0) * 1e6 + num(r.points);
      if (!best || score > best.score) best = { row: r, rows, cat: c, score };
    }
  }
  return best;
}

// The league's "current week" window. Prefer what computeStandings itself
// reports (so we can never disagree with the standings page); only if nobody has
// posted yet this week do we fall back to 7-day blocks from the tournament start.
function findWindow(allRows, champ, now) {
  for (const r of allRows) {
    for (const w of r.weeks || []) {
      const s = toMs(w.weekStart);
      const e = toMs(w.weekEnd);
      if (Number.isFinite(s) && Number.isFinite(e) && now >= s && now <= e) {
        return { startMs: s, endMs: e };
      }
    }
  }
  const idx = Math.max(0, Math.floor((now - champ.start) / WEEK));
  const startMs = champ.start + idx * WEEK;
  return { startMs, endMs: startMs + WEEK - 1 };
}

const weekOf = (row, win) =>
  (row.weeks || []).find((w) => Math.abs(toMs(w.weekStart) - win.startMs) < 12 * 3600 * 1000) || null;
const weekDist = (w) => num(w?.best?.dist ?? w?.dist);

const MOVE_LABEL = {
  place: 'Climb the table',
  points: 'Points jump',
  rung: 'Next rung',
  join: 'Get on the board',
  crown: 'Weekly crown',
};
const MOVE_PRIORITY = ['place', 'points', 'rung', 'join', 'crown'];

export function buildChase({
  standingsByCat,
  categories,
  myOrgId,
  champ: champIn,
  nextChamp: nextIn = null,
  now = Date.now(),
  pointsTable,
  pointsFloor,
}) {
  // Accept numbers or Dates for the tournament window — never string-concatenate a Date.
  const champ = { ...champIn, start: toMs(champIn.start), end: toMs(champIn.end) };
  const nextChamp = nextIn ? { ...nextIn, start: toMs(nextIn.start) } : null;
  const pts = (rank) => pointsForRank(rank, pointsTable, pointsFloor);
  const totalWeeks = Math.max(1, Math.round((champ.end - champ.start) / WEEK));
  const ended = now > champ.end;
  const allRows = Object.values(standingsByCat).flat();

  const base = {
    tournament: { index: champ.index, name: champ.name, months: champ.months, startMs: champ.start, endMs: champ.end },
    nextTournament: nextChamp
      ? { index: nextChamp.index, name: nextChamp.name, months: nextChamp.months, startMs: nextChamp.start }
      : null,
    totalWeeks,
    ended,
    nowMs: now,
    ladder: [...pointsTable, pointsFloor],
  };

  const win = findWindow(allRows, champ, ended ? champ.end : now);
  const curIdx = clamp(Math.round((win.startMs - champ.start) / WEEK), 0, totalWeeks - 1);
  const week = { no: curIdx + 1, total: totalWeeks, startMs: win.startMs, endMs: win.endMs };

  const hit = findMe(standingsByCat, categories, myOrgId);
  if (!hit) return { ...base, status: 'unranked', week };

  const { row: me, rows, cat } = hit;
  const N = rows.length;

  // ── This week's field, in my category ────────────────────────────────────
  const cw = new Map(); // row -> { dist, pts } | null
  rows.forEach((r) => {
    const w = weekOf(r, win);
    cw.set(r, w ? { dist: weekDist(w), pts: num(w.points), rank: num(w.rank) } : null);
  });
  const myW = cw.get(me);
  const posted = !!myW;
  const myDist = posted ? myW.dist : 0;
  const myWeekPts = posted ? myW.pts : 0;
  const others = rows.filter((r) => r !== me);
  const fieldSize = rows.filter((r) => cw.get(r)).length;
  const myWeekRank = posted
    ? (myW.rank > 0 ? myW.rank : 1 + others.filter((o) => (cw.get(o)?.dist || 0) > myDist).length)
    : null;

  // ── Re-score the week with me hitting `d` ────────────────────────────────
  // Everyone else's *other* weeks are untouched, so a player's new total is
  // (their total - their current-week points) + (their re-scored week points).
  function simulate(d) {
    const hasMe = d > 0;
    const field = others
      .map((o) => ({ r: o, dist: cw.get(o)?.dist || 0 }))
      .filter((f) => f.dist > 0);
    // Ties between the others stay as the real engine ranked them; a tie with ME
    // is treated as a loss for me (conservative — see justAbove).
    const rankOther = (dist) => 1 + field.filter((f) => f.dist > dist).length + (hasMe && d > dist ? 1 : 0);
    const myRank = hasMe ? 1 + field.filter((f) => f.dist >= d).length : null;
    const total = new Map();
    rows.forEach((r) => {
      const baseTotal = num(r.points) - (cw.get(r)?.pts || 0);
      if (r === me) { total.set(r, baseTotal + (hasMe ? pts(myRank) : 0)); return; }
      const f = field.find((x) => x.r === r);
      total.set(r, baseTotal + (f ? pts(rankOther(f.dist)) : 0));
    });
    const myTotal = total.get(me);
    // Equal points keep today's order (countback decides them for real; we can't see it).
    const ahead = (o) => total.get(o) > myTotal || (total.get(o) === myTotal && o.position < me.position);
    const position = others.filter(ahead).length + 1;
    const passed = others
      .filter((o) => o.position < me.position && !ahead(o))
      .sort((a, b) => b.position - a.position)
      .map((o) => shortName(o.player));
    return { position, total: myTotal, weekRank: myRank, weekPts: hasMe ? pts(myRank) : 0, passed };
  }

  // ── Candidate drives: "just beat the player ranked N this week" ──────────
  const otherDists = [...new Set(others.map((o) => cw.get(o)?.dist || 0).filter((d) => d > 0))].sort((a, b) => a - b);
  const allInt = otherDists.every(Number.isInteger) && (!posted || Number.isInteger(myDist));
  const step = allInt ? 1 : 0.1;
  const cands = otherDists.filter((d) => d >= myDist).map((d) => round1(justAbove(d, allInt)));

  const merged = new Map(); // needDist -> move
  const addMove = (d, tag, extra = {}) => {
    const key = d == null ? 'any' : String(d);
    if (merged.has(key)) { merged.get(key).tags.add(tag); return; }
    const s = simulate(d == null ? floorDist() : d);
    merged.set(key, {
      tags: new Set([tag]),
      needDist: d,
      addDist: posted && d != null ? round1(d - myDist) : null,
      weekRank: s.weekRank,
      weekPts: s.weekPts,
      gainPts: s.weekPts - myWeekPts,
      position: s.position,
      positionGain: me.position - s.position,
      totalPoints: s.total,
      passed: s.passed.slice(0, 3),
      ...extra,
    });
  };
  // A drive that ranks last in this week's field — i.e. "post anything".
  function floorDist() {
    return otherDists.length ? Math.max(round1(otherDists[0] - step), step) : 1;  // ranks last (or first of one)
  }

  const pb = num(me.bestDist);
  let repeatBest = null;
  if (posted) {
    const evald = cands.map((d) => ({ d, s: simulate(d) }));
    const rung = evald.find((e) => e.s.weekRank < myWeekRank);
    const jump = evald.find((e) => e.s.weekPts > myWeekPts);
    const place = evald.find((e) => e.s.position < me.position);
    if (rung) addMove(rung.d, 'rung');
    if (jump) addMove(jump.d, 'points');
    if (place) addMove(place.d, 'place');
  } else {
    // Not posted yet: a ladder where every step is a genuine improvement on the last
    // (a better table position, or a higher points tier) — never three near-identical rows.
    addMove(null, 'join', { anyDrive: true });
    let last = merged.get('any');
    for (const d of cands) {
      if (merged.size >= 3) break;
      const s = simulate(d);
      if (s.position < last.position) { addMove(d, 'place'); last = merged.get(String(d)); }
      else if (s.weekPts > last.weekPts) { addMove(d, 'points'); last = merged.get(String(d)); }
    }
    // "Just do what you normally do" — the most realistic target for someone who hasn't posted.
    if (pb > 0) {
      const s = simulate(pb);
      repeatBest = {
        needDist: pb, weekRank: s.weekRank, weekPts: s.weekPts, gainPts: s.weekPts,
        position: s.position, positionGain: me.position - s.position, totalPoints: s.total, passed: s.passed.slice(0, 3),
      };
    }
  }

  let moves = [...merged.values()]
    .map((m) => ({ ...m, tags: [...m.tags] }))
    .sort((a, b) => (a.needDist ?? -1) - (b.needDist ?? -1))
    .slice(0, 3)
    .map((m) => ({
      ...m,
      kind: MOVE_PRIORITY.find((t) => m.tags.includes(t)),
    }))
    .map((m) => ({ ...m, label: MOVE_LABEL[m.kind] }));

  // The dream shot — shown separately so nobody mistakes it for the plan.
  let crown = null;
  const topOther = otherDists.length ? otherDists[otherDists.length - 1] : null;
  if (topOther != null && (!posted || myWeekRank > 1)) {
    const d = round1(justAbove(topOther, allInt));
    if (!moves.some((m) => m.needDist === d)) {
      const s = simulate(d);
      crown = {
        needDist: d, addDist: posted ? round1(d - myDist) : null, weekRank: 1, weekPts: s.weekPts,
        gainPts: s.weekPts - myWeekPts, position: s.position, positionGain: me.position - s.position,
        totalPoints: s.total, label: MOVE_LABEL.crown, kind: 'crown', tags: ['crown'], passed: s.passed.slice(0, 3),
      };
    }
  }

  // ── Season context ───────────────────────────────────────────────────────
  const aboveRow = rows.find((r) => r.position === me.position - 1) || null;
  const belowRow = rows.find((r) => r.position === me.position + 1) || null;
  const above = aboveRow ? { player: shortName(aboveRow.player), points: aboveRow.points, gap: aboveRow.points - me.points } : null;
  const below = belowRow ? { player: shortName(belowRow.player), points: belowRow.points, gap: me.points - belowRow.points } : null;
  const lead = !aboveRow && belowRow ? me.points - belowRow.points : null;

  // Where I stood before this week's drives counted (for the ▲/▼ badge).
  let movement = null;
  if (week.no > 1 && !ended) {
    const prev = (r) => num(r.points) - (cw.get(r)?.pts || 0);
    const mePrev = prev(me);
    const prevPos = 1 + others.filter((o) => prev(o) > mePrev || (prev(o) === mePrev && o.position < me.position)).length;
    movement = prevPos - me.position;
  }

  // 13-box season strip.
  const myByIdx = new Map();
  (me.weeks || []).forEach((w) => {
    const i = clamp(Math.round((toMs(w.weekStart) - champ.start) / WEEK), 0, totalWeeks - 1);
    myByIdx.set(i, w);
  });
  const strip = Array.from({ length: totalWeeks }, (_, i) => {
    const w = myByIdx.get(i);
    if (ended) return w ? { week: i + 1, state: 'scored', pts: num(w.points), rank: w.rank } : { week: i + 1, state: 'missed' };
    if (i < curIdx) return w ? { week: i + 1, state: 'scored', pts: num(w.points), rank: w.rank } : { week: i + 1, state: 'missed' };
    if (i === curIdx) return w ? { week: i + 1, state: 'current', pts: num(w.points), rank: w.rank } : { week: i + 1, state: 'open' };
    return { week: i + 1, state: 'upcoming' };
  });
  const missed = strip.filter((s) => s.state === 'missed').length;

  // Best drive from the weeks BEFORE this one — "beat your own best" is the goal
  // that works for everybody, whatever the rest of the field is doing.
  const priorBest = Math.max(0, ...(me.weeks || []).filter((w) => !(posted && weekOf(me, win) === w)).map((w) => weekDist(w)));
  const beatPb = posted && priorBest > 0 && myDist > priorBest;

  // ── Goals: always something within reach ─────────────────────────────────
  const goals = [];
  goals.push({
    id: 'post', done: posted,
    label: posted ? 'Posted this week' : 'Post a drive this week',
    hint: posted ? null : `worth at least ${pointsFloor} pts`,
  });
  if (priorBest > 0) {
    goals.push({
      id: 'pb', done: beatPb,
      label: beatPb ? 'New personal best' : `Beat your best (${priorBest})`,
      hint: beatPb ? `+${round1(myDist - priorBest)}` : posted ? `${round1(priorBest - myDist + step)} to go` : null,
    });
  }
  goals.push({
    id: 'streak', done: missed === 0,
    label: missed === 0 ? 'Scored every week' : 'Score every week from here',
    hint: missed === 0 ? null : `${missed} missed so far`,
  });
  const tiers = [...new Set([Math.ceil(N / 2), 10, 5, 3, 1].filter((t) => t >= 1 && t < N))].sort((a, b) => b - a);
  const nextTier = tiers.find((t) => t < me.position);
  if (nextTier != null) {
    goals.push({ id: 'tier', done: false, label: nextTier === 1 ? 'Take the lead' : `Reach the top ${nextTier}`, hint: `${me.position - nextTier} place${me.position - nextTier === 1 ? '' : 's'} to go` });
  } else if (N > 1) {
    goals.push({ id: 'tier', done: true, label: 'Leading the table', hint: null });
  }
  if (movement != null) {
    goals.push({ id: 'climb', done: movement > 0, label: movement > 0 ? `Up ${movement} this week` : 'Climb a place this week', hint: null });
  }

  return {
    ...base,
    status: ended ? 'final' : 'ranked',
    week,
    category: { id: cat.id, label: cat.label },
    player: { key: me.key, name: me.player },
    position: me.position,
    fieldSize: N,
    points: me.points,
    wins: me.wins ?? 0,
    topPct: N >= 5 ? Math.max(1, Math.ceil((me.position / N) * 100)) : null,
    aheadOf: N - me.position,
    movement,
    above, below, lead,
    thisWeek: { posted, dist: posted ? myDist : null, rank: myWeekRank, pts: myWeekPts, fieldSize, leaderDist: Math.max(myDist, otherDists.length ? otherDists[otherDists.length - 1] : 0) || null },
    personalBest: { tournament: pb || null, prior: priorBest || null, beaten: beatPb },
    moves: ended ? [] : moves,
    repeatBest: ended ? null : repeatBest,
    crown: ended ? null : crown,
    strip,
    goals: ended ? [] : goals,
  };
}

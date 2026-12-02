// lib/knockoutStandings.js
// Pure functions. Works with the output of generateDraw() and with rows loaded
// from the knockout_* tables (it accepts `group` or `group_label` on players and matches).
//
// Typical flow in an API route:
//   1. applyResult(match, attemptsA, attemptsB, { lowerWins, attemptsPerPlayer, scoringRule })
//        -> fields to save on that match (attempts_a/b, score_a/b, winner, status)
//   2. load players + all matches for the event, apply the saved result in memory
//   3. refreshEvent({...}) -> updated knockout rows, standings, tie warnings, event status
//   4. upsert the returned knockoutMatches (on event_id + key) and update the event status
//
// "Score" is whatever the organizer measures per match (e.g. best drive in metres).
// With several attempts per player, scoringRule turns them into one match score.
// Higher wins unless lowerWins is true.

const grp = (x) => x.group ?? x.group_label;

export function matchOutcome(scoreA, scoreB, lowerWins = false) {
  if (scoreA == null || scoreB == null) return null;
  const a = Number(scoreA);
  const b = Number(scoreB);
  if (a === b) return 'draw';
  return (a > b) !== lowerWins ? 'a' : 'b';
}

export const SCORING_RULES = ['best', 'sum', 'average'];

const round2 = (n) => Math.round(n * 100) / 100;

// Turns a player's attempts into the single match score.
export function scoreFromAttempts(attempts, rule = 'best', lowerWins = false) {
  if (rule === 'sum') return attempts.reduce((t, v) => t + v, 0);
  if (rule === 'average') return attempts.reduce((t, v) => t + v, 0) / attempts.length;
  return lowerWins ? Math.min(...attempts) : Math.max(...attempts);
}

function cleanAttempts(value, expected, label) {
  const list = Array.isArray(value) ? value : [value];
  if (list.length !== expected) {
    throw new Error(`${label}: expected ${expected} attempt${expected === 1 ? '' : 's'}`);
  }
  return list.map((v) => {
    if (v === null || v === undefined || v === '') throw new Error(`${label}: every attempt needs a score`);
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`${label}: scores must be numbers`);
    return n;
  });
}

// Tiebreak for the 'best' rule: compare next-best attempts until one differs.
function countback(a, b, lowerWins) {
  const order = (x, y) => (lowerWins ? x - y : y - x);
  const sa = [...a].sort(order);
  const sb = [...b].sort(order);
  for (let i = 0; i < sa.length; i++) {
    if (sa[i] !== sb[i]) return sa[i] > sb[i] !== lowerWins ? 'a' : 'b';
  }
  return 'draw';
}

// Validates a result and returns the fields to save on the match row.
// attemptsA / attemptsB: an array of scores (one per attempt), or a single number when
// attemptsPerPlayer is 1. Every attempt must be entered; for events where lower is better,
// enter a penalty value for a foul or miss.
// opts: { lowerWins, attemptsPerPlayer (default 1), scoringRule: 'best' | 'sum' | 'average' }
export function applyResult(match, attemptsA, attemptsB, opts = {}) {
  const { lowerWins = false, attemptsPerPlayer = 1, scoringRule = 'best' } = opts;
  if (!SCORING_RULES.includes(scoringRule)) throw new Error(`Unknown scoring rule: ${scoringRule}`);
  if (!match.player_a || !match.player_b) throw new Error('Both players must be set before entering a result');

  const a = cleanAttempts(attemptsA, attemptsPerPlayer, 'Player A');
  const b = cleanAttempts(attemptsB, attemptsPerPlayer, 'Player B');
  const score_a = round2(scoreFromAttempts(a, scoringRule, lowerWins));
  const score_b = round2(scoreFromAttempts(b, scoringRule, lowerWins));

  let outcome = matchOutcome(score_a, score_b, lowerWins);
  if (outcome === 'draw' && match.stage === 'knockout' && scoringRule === 'best' && attemptsPerPlayer > 1) {
    outcome = countback(a, b, lowerWins);
  }
  if (outcome === 'draw' && match.stage === 'knockout') {
    throw new Error('Knockout matches cannot be drawn. Check the scores or add a tiebreak attempt');
  }

  return {
    attempts_a: a,
    attempts_b: b,
    score_a,
    score_b,
    winner: outcome === 'a' ? match.player_a : outcome === 'b' ? match.player_b : null,
    status: 'complete',
  };
}

// Standings for one group.
// Order: points, head-to-head (only when exactly two are level), score difference,
// total score, then the organizer's tiebreakOrder (array of player ids).
// Rows that are still level after all of that get tied: true and share a tieGroup.
export function computeStandings(playerIds, poolMatches, opts = {}) {
  const { pointsWin = 3, pointsDraw = 1, lowerWins = false, tiebreakOrder = [] } = opts;
  const s = lowerWins ? -1 : 1;

  const rows = new Map(
    playerIds.map((id) => [
      id,
      { playerId: id, played: 0, won: 0, drawn: 0, lost: 0, scoreFor: 0, scoreAgainst: 0, points: 0 },
    ])
  );
  const h2h = new Map(); // "a|b" -> 1 if a beat b, -1 if lost, 0 if drew

  for (const m of poolMatches) {
    if (m.status !== 'complete') continue;
    const A = rows.get(m.player_a);
    const B = rows.get(m.player_b);
    if (!A || !B) continue;
    const sa = Number(m.score_a);
    const sb = Number(m.score_b);
    A.played++;
    B.played++;
    A.scoreFor += sa;
    A.scoreAgainst += sb;
    B.scoreFor += sb;
    B.scoreAgainst += sa;

    const out = matchOutcome(sa, sb, lowerWins);
    if (out === 'a') {
      A.won++; B.lost++; A.points += pointsWin;
      h2h.set(`${A.playerId}|${B.playerId}`, 1);
      h2h.set(`${B.playerId}|${A.playerId}`, -1);
    } else if (out === 'b') {
      B.won++; A.lost++; B.points += pointsWin;
      h2h.set(`${B.playerId}|${A.playerId}`, 1);
      h2h.set(`${A.playerId}|${B.playerId}`, -1);
    } else {
      A.drawn++; B.drawn++; A.points += pointsDraw; B.points += pointsDraw;
      h2h.set(`${A.playerId}|${B.playerId}`, 0);
      h2h.set(`${B.playerId}|${A.playerId}`, 0);
    }
  }

  const list = [...rows.values()];
  const pointsCount = new Map();
  list.forEach((r) => pointsCount.set(r.points, (pointsCount.get(r.points) || 0) + 1));

  const cmp = (x, y) => {
    if (y.points !== x.points) return y.points - x.points;
    if (pointsCount.get(x.points) === 2) {
      const r = h2h.get(`${x.playerId}|${y.playerId}`);
      if (r) return -r;
    }
    const dx = s * (x.scoreFor - x.scoreAgainst);
    const dy = s * (y.scoreFor - y.scoreAgainst);
    if (dx !== dy) return dy - dx;
    const fx = s * x.scoreFor;
    const fy = s * y.scoreFor;
    if (fx !== fy) return fy - fx;
    const ox = tiebreakOrder.indexOf(x.playerId);
    const oy = tiebreakOrder.indexOf(y.playerId);
    if (ox !== -1 && oy !== -1 && ox !== oy) return ox - oy;
    return 0;
  };

  list.sort(cmp);

  let tieGroup = 0;
  list.forEach((r, i) => {
    if (i > 0 && cmp(list[i - 1], r) !== 0) tieGroup++;
    r.position = i + 1;
    r.tieGroup = tieGroup;
    r.scoreDiff = s * (r.scoreFor - r.scoreAgainst);
  });
  const clusterSize = new Map();
  list.forEach((r) => clusterSize.set(r.tieGroup, (clusterSize.get(r.tieGroup) || 0) + 1));
  list.forEach((r) => {
    r.tied = clusterSize.get(r.tieGroup) > 1;
  });

  return list;
}

// Resolves knockout slots from group positions and earlier winners, and auto-advances byes.
// slotsByGroup: { A: [idOfPos1, idOfPos2, ...] } with null for unresolved/tied positions.
// If a resolved player changes on a match that already has a result (e.g. a pool score was
// corrected), that result is cleared and the key is returned in `invalidated`.
export function fillBracket(knockoutMatches, slotsByGroup) {
  const byKey = new Map();
  const matches = [];
  const invalidated = [];
  const sorted = [...knockoutMatches].sort((a, b) => a.round - b.round || a.slot - b.slot);

  const resolve = (src) => {
    if (!src) return null;
    if (src.type === 'player') return src.id;
    if (src.type === 'group') return slotsByGroup[src.group]?.[src.pos - 1] ?? null;
    if (src.type === 'winner') return byKey.get(src.key)?.winner ?? null;
    return null;
  };

  for (const m of sorted) {
    const pa = resolve(m.source_a);
    const pb = resolve(m.source_b);
    const next = { ...m, player_a: pa, player_b: pb };

    if (!m.source_a || !m.source_b) {
      // Bye: whoever is on the real side goes straight through
      next.status = 'bye';
      next.score_a = null;
      next.score_b = null;
      next.winner = pa ?? pb ?? null;
    } else {
      const changed = (m.player_a ?? null) !== pa || (m.player_b ?? null) !== pb;
      if (m.status === 'complete' && changed) {
        invalidated.push(m.key);
        next.score_a = null;
        next.score_b = null;
        next.winner = null;
        next.status = 'pending';
      } else if (m.status !== 'complete') {
        next.winner = null;
        next.status = 'pending';
      }
    }

    byKey.set(m.key, next);
    matches.push(next);
  }

  return { matches, invalidated };
}

// One call to recompute everything after a result is saved or a tiebreak is set.
export function refreshEvent({
  players,
  poolMatches,
  knockoutMatches,
  advance = 2,
  lowerWins = false,
  pointsWin,
  pointsDraw,
  tiebreakOrder = [],
}) {
  const standingOpts = { lowerWins, tiebreakOrder };
  if (pointsWin !== undefined) standingOpts.pointsWin = pointsWin;
  if (pointsDraw !== undefined) standingOpts.pointsDraw = pointsDraw;

  const labels = [...new Set(players.map(grp))].filter(Boolean).sort();
  const standings = {};
  const slotsByGroup = {};
  const tieWarnings = [];
  let poolsComplete = true;

  for (const label of labels) {
    const ids = players.filter((p) => grp(p) === label).map((p) => p.id);
    const ms = poolMatches.filter((m) => grp(m) === label);
    const rows = computeStandings(ids, ms, standingOpts);
    standings[label] = rows;

    const groupComplete = ms.length > 0 && ms.every((m) => m.status === 'complete');
    if (!groupComplete) {
      poolsComplete = false;
      slotsByGroup[label] = [];
      continue;
    }

    slotsByGroup[label] = rows.map((r) => (r.tied ? null : r.playerId));

    // A tie only matters if it touches a qualifying position
    const clusters = new Map();
    rows.filter((r) => r.tied).forEach((r) => {
      if (!clusters.has(r.tieGroup)) clusters.set(r.tieGroup, []);
      clusters.get(r.tieGroup).push(r);
    });
    for (const cluster of clusters.values()) {
      if (cluster.some((r) => r.position <= advance)) {
        tieWarnings.push({
          group: label,
          positions: cluster.map((r) => r.position),
          playerIds: cluster.map((r) => r.playerId),
        });
      }
    }
  }

  const { matches, invalidated } = fillBracket(knockoutMatches, slotsByGroup);

  const final = matches.find((m) => m.next_key === null || m.next_key === undefined);
  let status = poolsComplete ? 'knockout' : 'pools';
  if (final?.winner) status = 'complete';

  return {
    standings,
    knockoutMatches: matches,
    invalidated,
    tieWarnings,
    poolsComplete,
    status,
    champion: final?.winner ?? null,
  };
}

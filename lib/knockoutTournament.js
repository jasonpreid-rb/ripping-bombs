// lib/knockoutTournament.js
// Pure functions for a tournament made of several location events (qualifiers) that feed a final.
//
// Flow once each qualifier event is complete:
//   1. order = finishingOrder({ players, knockoutMatches, standings, lowerWins, tiebreakOrder })
//      (standings comes from refreshEvent()). order[0] is the champion.
//   2. tieAtCut(order, quota) -> if it returns player ids, the organizer must pick an order
//      between them (pass it back as tiebreakOrder) before qualifiers can be fixed.
//   3. ranked = rankedCandidates(order, players, registrations) for each qualifier event
//   4. { roster, skipped, shortfalls } = buildFinalRoster([{ eventId, quota, ranked }, ...])
//   5. finalRegistrationRows(roster, finalEventId) -> rows for knockout_registrations on the final.
//      Create each player's knockout_players row, set player_id, then run generateDraw with
//      shuffle: false. roster is in seed order, so location winners are spread across the
//      groups as evenly as possible (separated completely when there are at least as many groups as winners).

// Full finishing order for a completed event.
// Rank: how far they got in the knockout, then pool results (points, score difference, total score),
// then the organizer's tiebreakOrder. Players who did not qualify from the pools rank by group position first.
export function finishingOrder({ players, knockoutMatches, standings, lowerWins = false, tiebreakOrder = [] }) {
  const s = lowerWins ? -1 : 1;
  const finalRound = Math.max(...knockoutMatches.map((m) => m.round));
  const finalMatch = knockoutMatches.find((m) => m.round === finalRound);
  const complete = Boolean(finalMatch?.winner);

  const elim = new Map(players.map((p) => [p.id, 0]));
  for (const m of knockoutMatches) {
    if (m.status !== 'complete' || !m.winner) continue;
    const loser = m.winner === m.player_a ? m.player_b : m.player_a;
    if (loser) elim.set(loser, Math.max(elim.get(loser) ?? 0, m.round));
    if (m.round === finalRound) elim.set(m.winner, finalRound + 1);
  }

  const roundNames = new Map(knockoutMatches.map((m) => [m.round, m.roundName]));
  const stats = new Map();
  Object.values(standings).flat().forEach((r) => stats.set(r.playerId, r));

  const rows = players.map((p) => {
    const st = stats.get(p.id) ?? {};
    return {
      playerId: p.id,
      elimRound: elim.get(p.id) ?? 0,
      position: st.position ?? 99,
      points: st.points ?? 0,
      diff: s * ((st.scoreFor ?? 0) - (st.scoreAgainst ?? 0)),
      total: s * (st.scoreFor ?? 0),
    };
  });

  const cmp = (x, y) => {
    if (y.elimRound !== x.elimRound) return y.elimRound - x.elimRound;
    if (x.elimRound === 0 && x.position !== y.position) return x.position - y.position;
    if (y.points !== x.points) return y.points - x.points;
    if (y.diff !== x.diff) return y.diff - x.diff;
    if (y.total !== x.total) return y.total - x.total;
    const ox = tiebreakOrder.indexOf(x.playerId);
    const oy = tiebreakOrder.indexOf(y.playerId);
    if (ox !== -1 && oy !== -1 && ox !== oy) return ox - oy;
    return 0;
  };

  rows.sort(cmp);

  let tieGroup = 0;
  const order = rows.map((r, i) => {
    if (i > 0 && cmp(rows[i - 1], r) !== 0) tieGroup++;
    let stage = 'Pools';
    if (r.elimRound === finalRound + 1) stage = 'Champion';
    else if (r.elimRound === finalRound) stage = 'Runner-up';
    else if (r.elimRound > 0) stage = roundNames.get(r.elimRound) ?? `Round ${r.elimRound}`;
    return { playerId: r.playerId, place: i + 1, stage, tieGroup, tied: false };
  });
  const size = new Map();
  order.forEach((o) => size.set(o.tieGroup, (size.get(o.tieGroup) || 0) + 1));
  order.forEach((o) => {
    o.tied = size.get(o.tieGroup) > 1;
  });

  return { order, complete };
}

// If a tie straddles the cut line (positions quota and quota + 1), returns the player ids
// in that tie so the organizer can decide. Returns [] when the cut is clean.
export function tieAtCut(order, quota) {
  if (quota < 1 || quota >= order.length) return [];
  const above = order[quota - 1];
  const below = order[quota];
  if (above.tieGroup !== below.tieGroup) return [];
  return order.filter((o) => o.tieGroup === above.tieGroup).map((o) => o.playerId);
}

// Finishing order joined with identity details, ready for buildFinalRoster.
// registrations are matched to players through registration.player_id.
export function rankedCandidates(order, players, registrations = []) {
  const playerById = new Map(players.map((p) => [p.id, p]));
  const regByPlayer = new Map(registrations.filter((r) => r.player_id).map((r) => [r.player_id, r]));
  return order.map((o) => {
    const p = playerById.get(o.playerId) ?? {};
    const r = regByPlayer.get(o.playerId) ?? {};
    return {
      playerId: o.playerId,
      place: o.place,
      name: p.name ?? r.name,
      handle: p.handle ?? r.handle ?? null,
      email: r.email ?? null,
      registrationId: r.id ?? null,
      privacy_accepted_at: r.privacy_accepted_at ?? null,
    };
  });
}

function identityKeys(c) {
  const keys = [];
  if (c.email) keys.push(`e:${String(c.email).trim().toLowerCase()}`);
  if (c.handle) keys.push(`h:${String(c.handle).trim().toLowerCase()}`);
  return keys;
}

// events: [{ eventId, quota, ranked }] where ranked is rankedCandidates() output for that event.
// Everyone's first-placed qualifier is taken before anyone's second, so winners keep their spot
// if the same person appears in two events. A person can only take one place in the final
// (matched on email or handle); a repeat is skipped and the next finisher moves up.
// The returned roster is in seed order: all first places, then all second places, and so on.
export function buildFinalRoster(events, { allowDuplicates = false } = {}) {
  const taken = new Set();
  const roster = [];
  const skipped = [];
  const state = events.map(() => ({ got: 0, i: 0 }));
  const maxQuota = Math.max(0, ...events.map((e) => e.quota));

  for (let pass = 1; pass <= maxQuota; pass++) {
    events.forEach((ev, idx) => {
      const st = state[idx];
      if (st.got >= ev.quota) return;
      while (st.i < ev.ranked.length) {
        const c = ev.ranked[st.i++];
        const keys = identityKeys(c);
        if (!allowDuplicates && keys.some((k) => taken.has(k))) {
          skipped.push({ eventId: ev.eventId, playerId: c.playerId, name: c.name, reason: 'Already qualified from another event' });
          continue;
        }
        keys.forEach((k) => taken.add(k));
        st.got++;
        roster.push({ ...c, eventId: ev.eventId, qualifiedPlace: st.got });
        break;
      }
    });
  }

  const shortfalls = events
    .map((ev, idx) => ({ eventId: ev.eventId, wanted: ev.quota, got: state[idx].got }))
    .filter((x) => x.got < x.wanted);

  return { roster, skipped, shortfalls };
}

// Rows to insert into knockout_registrations for the final (approved, paid left for the organizer).
export function finalRegistrationRows(roster, finalEventId) {
  return roster.map((c) => ({
    event_id: finalEventId,
    name: c.name,
    handle: c.handle,
    email: c.email,
    status: 'approved',
    paid: false,
    privacy_accepted_at: c.privacy_accepted_at,
    qualified_from_event_id: c.eventId,
    qualified_place: c.qualifiedPlace,
  }));
}

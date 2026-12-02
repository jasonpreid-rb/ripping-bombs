// POST /api/knockout/save-result
// Auth: Authorization: Bearer <manage token>
// Body: { eventId, matchKey?, attemptsA?, attemptsB?, tiebreakOrder? }
//   matchKey + attemptsA/B : save (or correct) one match result. attempts are arrays of numbers.
//   tiebreakOrder          : array of player ids in the order the organizer decided, to settle a tie.
// Recomputes standings, fills the bracket, advances winners and returns what the organizer needs to see.
import { route, HttpError, requireManager, loadEventState, fromDbMatch, toDbMatch, syncCvEntries } from '../../../lib/knockoutServer';
import { applyResult, refreshEvent } from '../../../lib/knockoutStandings';

export default route('POST', async (req) => {
  const b = req.body || {};
  const { admin, event } = await requireManager(req, b.eventId);

  if (event.status === 'draft') throw new HttpError(409, 'Generate the draw first');
  if (b.matchKey === undefined && b.tiebreakOrder === undefined) throw new HttpError(400, 'Nothing to save');

  const state = await loadEventState(admin, event.id);
  const matches = state.matches.map(fromDbMatch);

  let tiebreakOrder = Array.isArray(event.tiebreak_order) ? event.tiebreak_order : [];
  if (b.tiebreakOrder !== undefined) {
    if (!Array.isArray(b.tiebreakOrder) || !b.tiebreakOrder.every((id) => typeof id === 'string')) {
      throw new HttpError(400, 'tiebreakOrder must be a list of player ids');
    }
    const known = new Set(state.players.map((p) => p.id));
    tiebreakOrder = b.tiebreakOrder.filter((id) => known.has(id));
  }

  let changedPool = null;
  if (b.matchKey !== undefined) {
    const idx = matches.findIndex((m) => m.key === b.matchKey);
    if (idx === -1) throw new HttpError(404, 'Match not found');
    let fields;
    try {
      fields = applyResult(matches[idx], b.attemptsA, b.attemptsB, {
        lowerWins: event.lower_wins,
        attemptsPerPlayer: event.attempts_per_player,
        scoringRule: event.scoring_rule,
      });
    } catch (e) {
      throw new HttpError(400, e.message);
    }
    matches[idx] = { ...matches[idx], ...fields };
    if (matches[idx].stage === 'pool') changedPool = matches[idx];
  }

  const result = refreshEvent({
    players: state.players,
    poolMatches: matches.filter((m) => m.stage === 'pool'),
    knockoutMatches: matches.filter((m) => m.stage === 'knockout'),
    advance: event.advance_per_group,
    lowerWins: event.lower_wins,
    tiebreakOrder,
  });

  if (changedPool) {
    const { error } = await admin
      .from('knockout_matches')
      .update({
        attempts_a: changedPool.attempts_a,
        attempts_b: changedPool.attempts_b,
        score_a: changedPool.score_a,
        score_b: changedPool.score_b,
        winner: changedPool.winner,
        status: 'complete',
      })
      .eq('id', changedPool.id);
    if (error) throw error;
  }

  const koRows = result.knockoutMatches.map((m) => toDbMatch(event.id, m));
  if (koRows.length) {
    const { error } = await admin.from('knockout_matches').upsert(koRows, { onConflict: 'event_id,key' });
    if (error) throw error;
  }

  const { error: evError } = await admin
    .from('knockout_events')
    .update({
      status: result.status,
      completed_at: result.status === 'complete' ? event.completed_at ?? new Date().toISOString() : null,
      tiebreak_order: tiebreakOrder,
    })
    .eq('id', event.id);
  if (evError) throw evError;

  // Publish to (or withdraw from) the main leaderboards automatically. Results are already saved,
  // so a failure here is reported rather than thrown, and the next save retries it.
  let leaderboard = null;
  if (result.status === 'complete' || event.status === 'complete') {
    try {
      leaderboard = await syncCvEntries(admin, { ...event, status: result.status, completed_at: result.status === 'complete' ? event.completed_at ?? new Date().toISOString() : null });
    } catch (err) {
      console.error('CV sync failed:', err);
      leaderboard = { error: 'Results saved, but publishing to the leaderboards failed. Saving any result again will retry.' };
    }
  }

  return {
    ok: true,
    leaderboard,
    status: result.status,
    champion: result.champion,
    tieWarnings: result.tieWarnings,
    invalidated: result.invalidated,
  };
});

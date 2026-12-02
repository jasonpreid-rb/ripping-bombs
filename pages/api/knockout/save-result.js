// POST /api/knockout/save-result
// Auth: Authorization: Bearer <manage token>
// Body: { eventId, categoryId?, matchKey?, attemptsA?, attemptsB?, tiebreakOrder? }
//   matchKey + attemptsA/B : save (or correct) one match result in that category. attempts are arrays of numbers.
//   tiebreakOrder          : player ids in the order the organizer decided, to settle a tie.
// Recomputes that category's standings and bracket, and publishes CV entries when a category completes.
import { route, HttpError, requireManager, requireCategory, loadEventState, fromDbMatch, toDbMatch, rollupEventStatus, syncCvEntries } from '../../../lib/knockoutServer';
import { applyResult, refreshEvent } from '../../../lib/knockoutStandings';

export default route('POST', async (req) => {
  const b = req.body || {};
  const { admin, event } = await requireManager(req, b.eventId);
  const cat = await requireCategory(admin, event.id, b.categoryId);

  if (cat.status === 'draft') throw new HttpError(409, 'Generate the draw first');
  if (b.matchKey === undefined && b.tiebreakOrder === undefined) throw new HttpError(400, 'Nothing to save');

  const state = await loadEventState(admin, event.id, cat.id);
  const matches = state.matches.map(fromDbMatch);

  let tiebreakOrder = Array.isArray(cat.tiebreak_order) ? cat.tiebreak_order : [];
  if (b.tiebreakOrder !== undefined) {
    if (!Array.isArray(b.tiebreakOrder) || !b.tiebreakOrder.every((id) => typeof id === 'string')) throw new HttpError(400, 'tiebreakOrder must be a list of player ids');
    const known = new Set(state.players.map((p) => p.id));
    tiebreakOrder = b.tiebreakOrder.filter((id) => known.has(id));
  }

  let changedPool = null;
  if (b.matchKey !== undefined) {
    const idx = matches.findIndex((m) => m.key === b.matchKey);
    if (idx === -1) throw new HttpError(404, 'Match not found');
    let fields;
    try {
      fields = applyResult(matches[idx], b.attemptsA, b.attemptsB, { lowerWins: event.lower_wins, attemptsPerPlayer: event.attempts_per_player, scoringRule: event.scoring_rule });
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
    advance: cat.advance_per_group ?? event.advance_per_group,
    lowerWins: event.lower_wins,
    tiebreakOrder,
  });

  if (changedPool) {
    const { error } = await admin.from('knockout_matches')
      .update({ attempts_a: changedPool.attempts_a, attempts_b: changedPool.attempts_b, score_a: changedPool.score_a, score_b: changedPool.score_b, winner: changedPool.winner, status: 'complete' })
      .eq('id', changedPool.id);
    if (error) throw error;
  }
  const koRows = result.knockoutMatches.map((m) => toDbMatch(event.id, m, cat.id));
  if (koRows.length) {
    const { error } = await admin.from('knockout_matches').upsert(koRows, { onConflict: 'category_id,key' });
    if (error) throw error;
  }
  const { error: catError } = await admin.from('knockout_categories').update({ status: result.status, tiebreak_order: tiebreakOrder }).eq('id', cat.id);
  if (catError) throw catError;
  const eventStatus = await rollupEventStatus(admin, event);

  // Publish to (or withdraw from) the main leaderboards automatically when this category completes or reopens.
  let leaderboard = null;
  if (result.status === 'complete' || cat.status === 'complete') {
    try {
      leaderboard = await syncCvEntries(admin, { ...event, status: eventStatus });
    } catch (err) {
      console.error('CV sync failed:', err);
      leaderboard = { error: 'Results saved, but publishing to the leaderboards failed. Saving any result again will retry.' };
    }
  }

  return { ok: true, category: cat.name, leaderboard, status: result.status, eventStatus, champion: result.champion, tieWarnings: result.tieWarnings, invalidated: result.invalidated };
});

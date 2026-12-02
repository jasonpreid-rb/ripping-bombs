// POST /api/knockout/create-event
// Auth: Authorization: Bearer <KNOCKOUT_ADMIN_TOKEN>
// Body: { name, clubId?, tournamentId?, stage?, locationName?, timezone?, startsAt?,
//         groupSize?, advancePerGroup?, attemptsPerPlayer?, scoringRule?, lowerWins?,
//         registrationOpen?, registrationClosesAt?, maxPlayers?, entryFeeNote?, qualifiersToFinal? }
// Returns the event and its manage token. The token is shown ONCE; only its hash is stored.
import { getAdmin } from '../../../lib/knockoutAdmin';
import {
  route, HttpError, requireAdminToken, newManageToken, uniqueSlug, intIn, isoDate, isUuid,
} from '../../../lib/knockoutServer';
import { SCORING_RULES } from '../../../lib/knockoutStandings';

const STAGES = ['standalone', 'qualifier', 'final'];

export default route('POST', async (req) => {
  requireAdminToken(req);
  const b = req.body || {};
  const admin = getAdmin();

  const name = String(b.name || '').trim();
  if (name.length < 3 || name.length > 80) throw new HttpError(400, 'Name must be 3 to 80 characters');

  let tournamentId = null;
  if (b.tournamentId) {
    if (!isUuid(b.tournamentId)) throw new HttpError(400, 'tournamentId is not valid');
    const { data, error } = await admin.from('knockout_tournaments').select('id').eq('id', b.tournamentId).maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, 'Tournament not found');
    tournamentId = data.id;
  }

  const stage = b.stage ?? (tournamentId ? 'qualifier' : 'standalone');
  if (!STAGES.includes(stage)) throw new HttpError(400, `stage must be one of: ${STAGES.join(', ')}`);
  if (stage !== 'standalone' && !tournamentId) throw new HttpError(400, 'Qualifier and final events need a tournamentId');

  const scoringRule = b.scoringRule ?? 'best';
  if (!SCORING_RULES.includes(scoringRule)) throw new HttpError(400, `scoringRule must be one of: ${SCORING_RULES.join(', ')}`);

  const row = {
    club_id: b.clubId ? String(b.clubId) : null,
    name,
    slug: await uniqueSlug(admin, 'knockout_events', name),
    status: 'draft',
    group_size: intIn(b.groupSize, 3, 6, 'groupSize', 4),
    advance_per_group: intIn(b.advancePerGroup, 1, 4, 'advancePerGroup', 2),
    attempts_per_player: intIn(b.attemptsPerPlayer, 1, 10, 'attemptsPerPlayer', 1),
    scoring_rule: scoringRule,
    lower_wins: Boolean(b.lowerWins),
    distance_unit: b.distanceUnit === 'm' ? 'm' : 'yd',
    registration_open: Boolean(b.registrationOpen),
    registration_closes_at: isoDate(b.registrationClosesAt, 'registrationClosesAt'),
    max_players: intIn(b.maxPlayers, 3, 128, 'maxPlayers', null),
    entry_fee_note: b.entryFeeNote ? String(b.entryFeeNote).slice(0, 200) : null,
    tournament_id: tournamentId,
    stage,
    location_name: b.locationName ? String(b.locationName).slice(0, 120) : null,
    timezone: b.timezone ? String(b.timezone).slice(0, 60) : null,
    starts_at: isoDate(b.startsAt, 'startsAt'),
    qualifiers_to_final: intIn(b.qualifiersToFinal, 1, 16, 'qualifiersToFinal', 1),
  };

  const { data: event, error } = await admin.from('knockout_events').insert(row).select('id, name, slug, stage, tournament_id').single();
  if (error) throw error;

  const { token, hash } = newManageToken();
  const { error: tokenError } = await admin
    .from('knockout_manage_tokens')
    .insert({ scope: 'event', scope_id: event.id, token_hash: hash });
  if (tokenError) {
    await admin.from('knockout_events').delete().eq('id', event.id);
    throw tokenError;
  }

  return { event, manageToken: token };
});

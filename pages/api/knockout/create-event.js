// POST /api/knockout/create-event
// Auth: Authorization: Bearer <KNOCKOUT_ADMIN_TOKEN>  or a venue session token from /api/knockout/auth/login
// Body: { name, clubId?, tournamentId?, stage?, locationName?, timezone?, startsAt?,
//         groupSize?, advancePerGroup?, attemptsPerPlayer?, scoringRule?, lowerWins?,
//         categories? ([{ name, gender?, min_age?, max_age?, min_hcp?, max_hcp?, max_players? }]) or preset: 'rb',
//         address?, details?,
//         registrationOpen?, registrationClosesAt?, maxPlayers?, entryFeeNote?, qualifiersToFinal? }
// Returns the event and its manage token. The token is shown ONCE; only its hash is stored.
import { getAdmin } from '../../../lib/knockoutAdmin';
import {
  route, HttpError, callerFrom, loadVenue, newManageToken, uniqueSlug, intIn, isoDate, isUuid,
} from '../../../lib/knockoutServer';
import { SCORING_RULES } from '../../../lib/knockoutStandings';
import { normalizeCategories, rbPresets } from '../../../lib/knockoutCategories';
import { HIGH_HCP_THRESHOLD } from '../../../lib/categories';

const STAGES = ['standalone', 'qualifier', 'final'];

export default route('POST', async (req) => {
  const caller = callerFrom(req);
  if (!caller) throw new HttpError(401, 'Unauthorised');
  const isOrg = caller.type === 'org';
  const b = req.body || {};
  const admin = getAdmin();

  // A venue creates events under its own account only, as standalone events, with leaderboard publishing off until approved.
  let venue = null;
  if (isOrg) {
    venue = await loadVenue(admin, caller.id);
    if (!b.startsAt || !b.registrationClosesAt) throw new HttpError(400, 'Event date and registration cut-off are required');
    if (new Date(b.registrationClosesAt) > new Date(b.startsAt)) throw new HttpError(400, 'The registration cut-off must be before the event starts');
    const { count, error: countError } = await admin.from('knockout_events').select('id', { count: 'exact', head: true }).eq('club_id', venue.id);
    if (countError) throw countError;
    if ((count ?? 0) >= 25) throw new HttpError(400, 'You have reached the limit of 25 events. Contact Ripping Bombs for more.');
  }

  const name = String(b.name || '').trim();
  if (name.length < 3 || name.length > 80) throw new HttpError(400, 'Name must be 3 to 80 characters');

  let tournamentId = null;
  if (b.tournamentId && !isOrg) {
    if (!isUuid(b.tournamentId)) throw new HttpError(400, 'tournamentId is not valid');
    const { data, error } = await admin.from('knockout_tournaments').select('id').eq('id', b.tournamentId).maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, 'Tournament not found');
    tournamentId = data.id;
  }

  const stage = isOrg ? 'standalone' : b.stage ?? (tournamentId ? 'qualifier' : 'standalone');
  if (!STAGES.includes(stage)) throw new HttpError(400, `stage must be one of: ${STAGES.join(', ')}`);
  if (stage !== 'standalone' && !tournamentId) throw new HttpError(400, 'Qualifier and final events need a tournamentId');

  const scoringRule = b.scoringRule ?? 'best';
  if (!SCORING_RULES.includes(scoringRule)) throw new HttpError(400, `scoringRule must be one of: ${SCORING_RULES.join(', ')}`);

  let categoryRows;
  try {
    categoryRows = normalizeCategories(b.preset === 'rb' ? rbPresets(HIGH_HCP_THRESHOLD) : b.categories);
  } catch (e) {
    throw new HttpError(400, e.message);
  }

  const row = {
    club_id: isOrg ? String(venue.id) : b.clubId ? String(b.clubId) : null,
    cv_publish: !isOrg && Boolean(b.clubId),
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
    location_name: b.locationName ? String(b.locationName).slice(0, 120) : isOrg ? String(venue.location || venue.courseName || '').slice(0, 120) || null : null,
    address: b.address ? String(b.address).trim().slice(0, 250) : null,
    details: b.details ? String(b.details).trim().slice(0, 1500) : null,
    timezone: b.timezone ? String(b.timezone).slice(0, 60) : null,
    starts_at: isoDate(b.startsAt, 'startsAt'),
    qualifiers_to_final: intIn(b.qualifiersToFinal, 1, 16, 'qualifiersToFinal', 1),
  };

  const { data: event, error } = await admin.from('knockout_events').insert(row).select('id, name, slug, stage, tournament_id').single();
  if (error) throw error;

  const { data: cats, error: catError } = await admin
    .from('knockout_categories')
    .insert(categoryRows.map((c) => ({ ...c, event_id: event.id })))
    .select('id, name, slug');
  if (catError) {
    await admin.from('knockout_events').delete().eq('id', event.id);
    throw catError;
  }

  const { token, hash } = newManageToken();
  const { error: tokenError } = await admin
    .from('knockout_manage_tokens')
    .insert({ scope: 'event', scope_id: event.id, token_hash: hash });
  if (tokenError) {
    await admin.from('knockout_events').delete().eq('id', event.id);
    throw tokenError;
  }

  return { event, categories: cats, manageToken: token };
});

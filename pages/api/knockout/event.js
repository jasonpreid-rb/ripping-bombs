// GET /api/knockout/event?slug=...   or   ?id=...      (public)
// Everything the public event page needs: the event, its tournament (if any), players and matches.
// Emails, payment status and registrations are NOT included; those stay in the private roster.
import { getAdmin } from '../../../lib/knockoutAdmin';
import { route, HttpError, isUuid } from '../../../lib/knockoutServer';

export default route('GET', async (req) => {
  const { slug, id } = req.query;
  const admin = getAdmin();

  let query = admin.from('knockout_events').select('*');
  if (id) {
    if (!isUuid(String(id))) throw new HttpError(400, 'id is not valid');
    query = query.eq('id', String(id));
  } else if (slug) {
    query = query.eq('slug', String(slug));
  } else {
    throw new HttpError(400, 'Provide a slug or an id');
  }

  const { data: event, error } = await query.maybeSingle();
  if (error) throw error;
  if (!event) throw new HttpError(404, 'Event not found');

  const [players, matches, tournament, categories] = await Promise.all([
    admin.from('knockout_players').select('id, name, handle, group_label, country, photo_url, category_id').eq('event_id', event.id),
    admin.from('knockout_matches').select('*').eq('event_id', event.id),
    event.tournament_id
      ? admin.from('knockout_tournaments').select('id, name, slug').eq('id', event.tournament_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    admin.from('knockout_categories').select('*').eq('event_id', event.id).order('sort_order', { ascending: true }),
  ]);
  for (const r of [players, matches, tournament, categories]) if (r.error) throw r.error;

  return { event, tournament: tournament.data, categories: categories.data || [], players: players.data || [], matches: matches.data || [] };
});

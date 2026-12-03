// GET /api/knockout/manage-event?eventId=<uuid>     Auth: venue session token (or a manage token)
// Everything the organizer screen needs for one event, including private registration details.
import { route, requireManager, loadEventState, loadCategories } from '../../../lib/knockoutServer';

export default route('GET', async (req) => {
  const { admin, event } = await requireManager(req, String(req.query.eventId || ''));
  const [state, categories] = await Promise.all([loadEventState(admin, event.id), loadCategories(admin, event.id)]);
  const registrations = [...state.registrations].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  return { event, categories, registrations, players: state.players, matches: state.matches };
});

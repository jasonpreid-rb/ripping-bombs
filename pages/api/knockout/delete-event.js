// POST /api/knockout/delete-event
// Auth: Authorization: Bearer <venue session token>
// Body: { eventId }
// Permanently deletes an event and everything attached to it (matches, registrations, players, categories).
import { route, requireManager } from '../../../lib/knockoutServer';

// Children first so foreign keys never block the delete. If a table has ON DELETE CASCADE this is harmless.
const CHILD_TABLES = ['knockout_matches', 'knockout_registrations', 'knockout_players', 'knockout_categories'];
const MISSING = new Set(['42P01', 'PGRST205']); // table does not exist: skip it

export default route('POST', async (req) => {
  const { admin, event } = await requireManager(req, String((req.body || {}).eventId || ''));
  for (const table of CHILD_TABLES) {
    const { error } = await admin.from(table).delete().eq('event_id', event.id);
    if (error && !MISSING.has(error.code)) throw error;
  }
  const { error } = await admin.from('knockout_events').delete().eq('id', event.id);
  if (error) throw error;
  return { ok: true };
});

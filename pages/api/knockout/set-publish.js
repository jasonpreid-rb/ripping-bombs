// POST /api/knockout/set-publish
// Auth: Authorization: Bearer <KNOCKOUT_ADMIN_TOKEN>
// Body: { eventId, publish: true | false }
//   publish true  : switches leaderboard publishing on and immediately publishes any categories already complete.
//   publish false : switches it off and withdraws this event's results from the main leaderboards.
import { route, HttpError, requireAdminToken, isUuid, syncCvEntries } from '../../../lib/knockoutServer';
import { getAdmin } from '../../../lib/knockoutAdmin';

export default route('POST', async (req) => {
  requireAdminToken(req);
  const { eventId, publish } = req.body || {};
  if (!isUuid(eventId)) throw new HttpError(400, 'A valid eventId is required');
  if (typeof publish !== 'boolean') throw new HttpError(400, 'publish must be true or false');

  const admin = getAdmin();
  const { data: event, error } = await admin.from('knockout_events').select('*').eq('id', eventId).maybeSingle();
  if (error) throw error;
  if (!event) throw new HttpError(404, 'Event not found');

  const { error: updateError } = await admin.from('knockout_events').update({ cv_publish: publish }).eq('id', event.id);
  if (updateError) throw updateError;

  if (publish) {
    let leaderboard;
    try {
      leaderboard = await syncCvEntries(admin, { ...event, cv_publish: true });
    } catch (err) {
      console.error('CV sync failed:', err);
      leaderboard = { error: 'Switched on, but publishing failed. Saving a result in the event will retry.' };
    }
    return { ok: true, cv_publish: true, leaderboard };
  }

  const { data: removed, error: deleteError } = await admin.from('entries').delete().eq('cvEventId', event.id).select('id');
  if (deleteError) throw deleteError;
  return { ok: true, cv_publish: false, withdrawn: (removed || []).length };
});

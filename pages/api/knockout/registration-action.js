// POST /api/knockout/registration-action
// Auth: Authorization: Bearer <manage token>
// Body: { eventId, action: 'approve' | 'reject' | 'paid' | 'unpaid', registrationId }
//    or { eventId, action: 'add', name, handle?, email?, gender, age, hcp, country }   (organizer adds a walk-up, auto-approved)
// approve / reject / add are only allowed before the draw is generated. paid / unpaid any time.
import { route, HttpError, requireManager, isUuid } from '../../../lib/knockoutServer';
import { normalizeHandle, validatePlayerDetails } from '../../../lib/knockoutRegistration';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE_RE = /^[A-Za-z0-9._-]{1,30}$/;

async function createPlayer(admin, eventId, reg) {
  const { data, error } = await admin
    .from('knockout_players')
    .insert({ event_id: eventId, name: reg.name, handle: reg.handle ?? null, country: reg.country ?? null, photo_url: reg.photo_url ?? null })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

export default route('POST', async (req) => {
  const b = req.body || {};
  const { admin, event } = await requireManager(req, b.eventId);
  const action = String(b.action || '');

  const needsDraft = ['approve', 'reject', 'add'].includes(action);
  if (needsDraft && event.status !== 'draft') throw new HttpError(409, 'The draw has been generated, so the roster is locked');

  if (action === 'add') {
    const name = String(b.name || '').replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Enter a name (2 to 60 characters)');
    const handle = normalizeHandle(b.handle);
    if (handle && !HANDLE_RE.test(handle)) throw new HttpError(400, 'That handle has characters we cannot accept');
    const email = String(b.email || '').trim().toLowerCase() || null;
    if (email && !EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address');
    if (!handle && !email) throw new HttpError(400, 'Enter a social handle or an email address');

    if (event.max_players) {
      const { count, error } = await admin
        .from('knockout_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('event_id', event.id)
        .neq('status', 'rejected');
      if (error) throw error;
      if ((count ?? 0) >= event.max_players) throw new HttpError(400, 'This event is full');
    }

    const details = validatePlayerDetails(b);
    if (Object.keys(details.errors).length) throw new HttpError(400, 'Please check the player details', details.errors);
    const playerId = await createPlayer(admin, event.id, { name, handle, country: details.value.country });
    const { error } = await admin.from('knockout_registrations').insert({
      event_id: event.id, name, handle, email, ...details.value, status: 'approved', paid: false, player_id: playerId,
    });
    if (error) throw error;
    return { ok: true };
  }

  if (!isUuid(b.registrationId)) throw new HttpError(400, 'A valid registrationId is required');
  const { data: reg, error: regError } = await admin
    .from('knockout_registrations')
    .select('*')
    .eq('id', b.registrationId)
    .eq('event_id', event.id)
    .maybeSingle();
  if (regError) throw regError;
  if (!reg) throw new HttpError(404, 'Registration not found');

  if (action === 'paid' || action === 'unpaid') {
    const { error } = await admin.from('knockout_registrations').update({ paid: action === 'paid' }).eq('id', reg.id);
    if (error) throw error;
    return { ok: true };
  }

  if (action === 'approve') {
    if (reg.status === 'approved' && reg.player_id) return { ok: true };
    if (event.max_players) {
      const { count, error } = await admin
        .from('knockout_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('event_id', event.id)
        .eq('status', 'approved');
      if (error) throw error;
      if ((count ?? 0) >= event.max_players) throw new HttpError(400, 'This event is full');
    }
    const playerId = reg.player_id || (await createPlayer(admin, event.id, reg));
    const { error } = await admin.from('knockout_registrations').update({ status: 'approved', player_id: playerId }).eq('id', reg.id);
    if (error) throw error;
    return { ok: true };
  }

  if (action === 'reject') {
    if (reg.player_id) {
      const { error } = await admin.from('knockout_players').delete().eq('id', reg.player_id);
      if (error) throw error;
    }
    const { error } = await admin.from('knockout_registrations').update({ status: 'rejected', player_id: null }).eq('id', reg.id);
    if (error) throw error;
    return { ok: true };
  }

  throw new HttpError(400, 'action must be approve, reject, paid, unpaid or add');
});

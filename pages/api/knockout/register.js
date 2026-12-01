// POST /api/knockout/register   (public)
// Body: { eventId, name, handle?, email?, privacyAccepted, website }   ("website" is the hidden honeypot)
// Creates a PENDING registration. The organizer approves it later.
import { getAdmin } from '../../../lib/knockoutAdmin';
import { route, HttpError, isUuid } from '../../../lib/knockoutServer';
import { validateRegistration } from '../../../lib/knockoutRegistration';

export default route('POST', async (req) => {
  const b = req.body || {};
  if (!isUuid(b.eventId)) throw new HttpError(400, 'A valid eventId is required');

  const admin = getAdmin();
  const { data: event, error } = await admin.from('knockout_events').select('*').eq('id', b.eventId).maybeSingle();
  if (error) throw error;
  if (!event) throw new HttpError(404, 'Event not found');
  if (event.status !== 'draft') throw new HttpError(400, 'Registration is closed for this event');

  const { data: existing, error: existingError } = await admin
    .from('knockout_registrations')
    .select('name, handle, email, status')
    .eq('event_id', event.id);
  if (existingError) throw existingError;

  const result = validateRegistration(b, event, existing || []);
  if (result.spam) return { ok: true }; // bots get a normal-looking answer
  if (!result.ok) throw new HttpError(400, 'Please check the form', result.errors);

  const { error: insertError } = await admin.from('knockout_registrations').insert({ event_id: event.id, ...result.value });
  if (insertError) throw insertError;

  return { ok: true };
});

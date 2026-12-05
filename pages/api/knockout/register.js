// POST /api/knockout/register   (public)
// Body: { eventId, categoryIds? (array), categoryId?, name, gender, age, hcp, country, handle?, email?, privacyAccepted, website }
// Creates one PENDING registration per chosen category (a player can enter several). The organizer approves each later.
// categoryIds may be left out when the event has a single category.
import { getAdmin } from '../../../lib/knockoutAdmin';
import { route, HttpError, isUuid, loadCategories } from '../../../lib/knockoutServer';
import { validateRegistration } from '../../../lib/knockoutRegistration';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default route('POST', async (req) => {
  const b = req.body || {};
  if (!isUuid(b.eventId)) throw new HttpError(400, 'A valid eventId is required');

  const admin = getAdmin();
  const { data: event, error } = await admin.from('knockout_events').select('*').eq('id', b.eventId).maybeSingle();
  if (error) throw error;
  if (!event) throw new HttpError(404, 'Event not found');

  const [categories, existingRes] = await Promise.all([
    loadCategories(admin, event.id),
    admin.from('knockout_registrations').select('name, handle, email, status, category_id').eq('event_id', event.id),
  ]);
  if (existingRes.error) throw existingRes.error;

  // No handicap? Everyone plays off 18.
  const body = { ...b, hcp: String(b.hcp ?? '').trim() === '' ? '18' : b.hcp };
  const result = validateRegistration(body, event, existingRes.data || [], new Date(), categories);
  if (result.spam) return { ok: true }; // bots get a normal-looking answer
  const errors = { ...(result.ok ? {} : result.errors) };
  if (!EMAIL_RE.test(String(b.email || '').trim())) errors.email = 'Enter a valid email address';
  if (Object.keys(errors).length) throw new HttpError(400, 'Please check the form', errors);

  const { error: insertError } = await admin.from('knockout_registrations').insert(result.rows.map((row) => ({ event_id: event.id, ...row })));
  if (insertError) throw insertError;
  return { ok: true };
});

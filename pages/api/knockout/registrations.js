// GET /api/knockout/registrations?eventId=...
// Auth: Authorization: Bearer <manage token>
// Organizer view of the private roster (includes emails and payment status).
import { route, requireManager } from '../../../lib/knockoutServer';
import { registrationSummary } from '../../../lib/knockoutRegistration';

export default route('GET', async (req) => {
  const { admin, event } = await requireManager(req, String(req.query.eventId || ''));
  const { data, error } = await admin
    .from('knockout_registrations')
    .select('*')
    .eq('event_id', event.id)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return { registrations: data || [], summary: registrationSummary(data || [], event) };
});

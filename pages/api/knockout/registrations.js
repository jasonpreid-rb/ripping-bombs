// GET /api/knockout/registrations?eventId=...
// Auth: Authorization: Bearer <manage token>
// Organizer view of the private roster (emails, payment status, category) plus the event's categories.
import { route, requireManager, loadCategories } from '../../../lib/knockoutServer';
import { registrationSummary } from '../../../lib/knockoutRegistration';

export default route('GET', async (req) => {
  const { admin, event } = await requireManager(req, String(req.query.eventId || ''));
  const [{ data, error }, categories] = await Promise.all([
    admin.from('knockout_registrations').select('*').eq('event_id', event.id).order('created_at', { ascending: true }),
    loadCategories(admin, event.id),
  ]);
  if (error) throw error;
  const regs = data || [];
  return {
    registrations: regs,
    categories,
    summary: registrationSummary(regs, event),
    byCategory: Object.fromEntries(categories.map((c) => [c.id, registrationSummary(regs.filter((r) => r.category_id === c.id), { max_players: c.max_players })])),
  };
});

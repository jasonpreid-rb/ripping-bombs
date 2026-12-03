// GET /api/knockout/my-events     Auth: venue session token
// The signed-in venue's events with category names and a count of sign-ups.
import { getAdmin } from '../../../lib/knockoutAdmin';
import { route, HttpError, callerFrom } from '../../../lib/knockoutServer';

export default route('GET', async (req) => {
  const c = callerFrom(req);
  if (!c || c.type !== 'org') throw new HttpError(401, 'Please sign in again');
  const admin = getAdmin();
  const { data: events, error } = await admin
    .from('knockout_events')
    .select('id, name, slug, status, starts_at, timezone, location_name, registration_open, registration_closes_at, cv_publish, created_at')
    .eq('club_id', c.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const ids = (events || []).map((e) => e.id);
  let cats = [];
  let regs = [];
  if (ids.length) {
    const [a, b] = await Promise.all([
      admin.from('knockout_categories').select('event_id, name, status').in('event_id', ids),
      admin.from('knockout_registrations').select('event_id, status').in('event_id', ids),
    ]);
    if (a.error) throw a.error;
    if (b.error) throw b.error;
    cats = a.data || [];
    regs = b.data || [];
  }
  return {
    events: (events || []).map((e) => ({
      ...e,
      categories: cats.filter((x) => x.event_id === e.id).map((x) => ({ name: x.name, status: x.status })),
      pending: regs.filter((r) => r.event_id === e.id && r.status === 'pending').length,
      approved: regs.filter((r) => r.event_id === e.id && r.status === 'approved').length,
    })),
  };
});

// GET /api/knockout/admin-events
// Auth: Authorization: Bearer <KNOCKOUT_ADMIN_TOKEN>
// Lists knockout events with their venue and whether leaderboard publishing is switched on.
import { route, requireAdminToken } from '../../../lib/knockoutServer';
import { getAdmin } from '../../../lib/knockoutAdmin';

export default route('GET', async (req) => {
  requireAdminToken(req);
  const admin = getAdmin();

  const { data: events, error } = await admin
    .from('knockout_events')
    .select('id, name, slug, status, cv_publish, club_id, starts_at, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  const list = events || [];

  const clubIds = [...new Set(list.map((e) => e.club_id).filter(Boolean))];
  const venues = {};
  if (clubIds.length) {
    const { data, error: clubError } = await admin.from('clubs').select('id, courseName, fullName').in('id', clubIds);
    if (clubError) throw clubError;
    (data || []).forEach((v) => { venues[String(v.id)] = v.courseName || v.fullName || ''; });
  }

  // How many results each event currently has on the main leaderboards (best effort).
  const published = {};
  if (list.length) {
    const { data } = await admin.from('entries').select('cvEventId').in('cvEventId', list.map((e) => e.id));
    (data || []).forEach((r) => { published[r.cvEventId] = (published[r.cvEventId] || 0) + 1; });
  }

  return { events: list.map((e) => ({ ...e, venue: venues[String(e.club_id)] || '', published: published[e.id] || 0 })) };
});

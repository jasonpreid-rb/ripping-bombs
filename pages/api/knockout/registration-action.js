// POST /api/knockout/registration-action
// Auth: Authorization: Bearer <manage token>
// Body: { eventId, action: 'approve' | 'pending' | 'reject' | 'paid' | 'unpaid', registrationId }
//   ('pending' puts an approved player back to pending, e.g. after a mistake)
//    or { eventId, action: 'move', registrationId, categoryId }   (organizer override of eligibility)
//    or { eventId, action: 'add', categoryId?, name, handle?, email?, gender, age, hcp, country }
// approve / reject / move / add only work while the category's draw has not been made. paid / unpaid any time.
import { route, HttpError, requireManager, requireCategory, loadCategories, isUuid } from '../../../lib/knockoutServer';
import { normalizeHandle, validatePlayerDetails } from '../../../lib/knockoutRegistration';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE_RE = /^[A-Za-z0-9._-]{1,30}$/;

async function createPlayer(admin, eventId, categoryId, reg) {
  const { data, error } = await admin
    .from('knockout_players')
    .insert({ event_id: eventId, category_id: categoryId, name: reg.name, handle: reg.handle ?? null, country: reg.country ?? null, photo_url: reg.photo_url ?? null })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

const needDraft = (cat) => {
  if (cat.status !== 'draft') throw new HttpError(409, `The draw for ${cat.name} has been made, so its roster is locked`);
};

async function countIn(admin, categoryId, statuses) {
  let q = admin.from('knockout_registrations').select('id', { count: 'exact', head: true }).eq('category_id', categoryId);
  q = statuses === 'active' ? q.neq('status', 'rejected') : q.eq('status', statuses);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

export default route('POST', async (req) => {
  const b = req.body || {};
  const { admin, event } = await requireManager(req, b.eventId);
  const action = String(b.action || '');

  if (action === 'add') {
    const cat = await requireCategory(admin, event.id, b.categoryId);
    needDraft(cat);
    const name = String(b.name || '').replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Enter a name (2 to 60 characters)');
    const handle = normalizeHandle(b.handle);
    if (handle && !HANDLE_RE.test(handle)) throw new HttpError(400, 'That handle has characters we cannot accept');
    const email = String(b.email || '').trim().toLowerCase() || null;
    if (email && !EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address');
    if (!email) throw new HttpError(400, 'Enter the player\'s email address');
    const details = validatePlayerDetails({ ...b, hcp: b.hcp === undefined || b.hcp === null || b.hcp === '' ? 18 : b.hcp });
    if (Object.keys(details.errors).length) throw new HttpError(400, 'Please check the player details', details.errors);
    if (cat.max_players && (await countIn(admin, cat.id, 'active')) >= cat.max_players) throw new HttpError(400, 'This category is full');

    const playerId = await createPlayer(admin, event.id, cat.id, { name, handle, country: details.value.country });
    const { error } = await admin.from('knockout_registrations').insert({
      event_id: event.id, category_id: cat.id, name, handle, email, ...details.value, status: 'approved', paid: false, player_id: playerId,
    });
    if (error) throw error;
    return { ok: true };
  }

  if (!isUuid(b.registrationId)) throw new HttpError(400, 'A valid registrationId is required');
  const { data: reg, error: regError } = await admin.from('knockout_registrations').select('*').eq('id', b.registrationId).eq('event_id', event.id).maybeSingle();
  if (regError) throw regError;
  if (!reg) throw new HttpError(404, 'Registration not found');

  if (action === 'paid' || action === 'unpaid') {
    const { error } = await admin.from('knockout_registrations').update({ paid: action === 'paid' }).eq('id', reg.id);
    if (error) throw error;
    return { ok: true };
  }

  const cats = await loadCategories(admin, event.id);
  const cat = cats.find((c) => c.id === reg.category_id);
  if (!cat) throw new HttpError(400, 'This registration has no category');
  needDraft(cat);

  if (action === 'approve') {
    if (reg.status === 'approved' && reg.player_id) return { ok: true };
    if (cat.max_players && (await countIn(admin, cat.id, 'approved')) >= cat.max_players) throw new HttpError(400, 'This category is full');
    const playerId = reg.player_id || (await createPlayer(admin, event.id, cat.id, reg));
    const { error } = await admin.from('knockout_registrations').update({ status: 'approved', player_id: playerId }).eq('id', reg.id);
    if (error) throw error;
    return { ok: true };
  }

  if (action === 'pending') {
    if (reg.status === 'pending') return { ok: true };
    if (reg.player_id) {
      const { error } = await admin.from('knockout_players').delete().eq('id', reg.player_id);
      if (error) throw error;
    }
    const { error } = await admin.from('knockout_registrations').update({ status: 'pending', player_id: null }).eq('id', reg.id);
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

  if (action === 'move') {
    const target = cats.find((c) => c.id === b.categoryId);
    if (!target) throw new HttpError(400, 'Category not found for this event');
    needDraft(target);
    if (target.id === cat.id) return { ok: true };
    if (target.max_players && (await countIn(admin, target.id, 'active')) >= target.max_players) throw new HttpError(400, 'The target category is full');
    const { error } = await admin.from('knockout_registrations').update({ category_id: target.id }).eq('id', reg.id);
    if (error) throw error;
    if (reg.player_id) {
      const { error: pError } = await admin.from('knockout_players').update({ category_id: target.id }).eq('id', reg.player_id);
      if (pError) throw pError;
    }
    return { ok: true };
  }

  throw new HttpError(400, 'action must be approve, pending, reject, move, paid, unpaid or add');
});

// POST /api/knockout/create-tournament
// Auth: Authorization: Bearer <KNOCKOUT_ADMIN_TOKEN>
// Body: { name, clubId? }
// Returns the tournament and its manage token. The token is shown ONCE; only its hash is stored.
import { getAdmin } from '../../../lib/knockoutAdmin';
import { route, HttpError, requireAdminToken, newManageToken, uniqueSlug } from '../../../lib/knockoutServer';

export default route('POST', async (req) => {
  requireAdminToken(req);
  const b = req.body || {};
  const name = String(b.name || '').trim();
  if (name.length < 3 || name.length > 80) throw new HttpError(400, 'Name must be 3 to 80 characters');

  const admin = getAdmin();
  const slug = await uniqueSlug(admin, 'knockout_tournaments', name);
  const { data, error } = await admin
    .from('knockout_tournaments')
    .insert({ club_id: b.clubId ? String(b.clubId) : null, name, slug })
    .select('id, name, slug')
    .single();
  if (error) throw error;

  const { token, hash } = newManageToken();
  const { error: tokenError } = await admin
    .from('knockout_manage_tokens')
    .insert({ scope: 'tournament', scope_id: data.id, token_hash: hash });
  if (tokenError) {
    await admin.from('knockout_tournaments').delete().eq('id', data.id);
    throw tokenError;
  }

  return { tournament: data, manageToken: token };
});

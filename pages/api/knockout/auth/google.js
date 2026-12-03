// POST /api/knockout/auth/google   { accessToken }   (a Supabase session access token from a Google sign-in)
// Verifies it through your existing /api/auth/sync-google handler and returns a knockout session token.
import syncGoogle from '../../auth/sync-google';
import { route, HttpError, sessionFor } from '../../../../lib/knockoutServer';
import { runHandler } from '../../../../lib/knockoutSession';

export default route('POST', async (req) => {
  const { accessToken } = req.body || {};
  if (!accessToken || typeof accessToken !== 'string') throw new HttpError(400, 'accessToken is required');
  const r = await runHandler(syncGoogle, req, { headers: { ...req.headers, authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }, body: {} });
  if (r.status !== 200 || !r.payload?.id) throw new HttpError(401, 'Google sign-in could not be verified');
  return sessionFor(r.payload);
});

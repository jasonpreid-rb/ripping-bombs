// POST /api/knockout/auth/login   { email, password }
// Checks the credentials with your existing /api/auth/login handler, then returns a signed session token
// for the knockout dashboard. Only approved venue accounts get one.
import loginHandler from '../../auth/login';
import { route, HttpError, sessionFor } from '../../../../lib/knockoutServer';
import { runHandler } from '../../../../lib/knockoutSession';

export default route('POST', async (req) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw new HttpError(400, 'Enter your email and password');
  const r = await runHandler(loginHandler, req, { body: { email, pw: password } });
  if (r.status !== 200 || !r.payload?.id) throw new HttpError(r.status === 429 ? 429 : 401, r.payload?.error || 'Invalid credentials');
  return sessionFor(r.payload);
});

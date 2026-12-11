import bcrypt from 'bcryptjs';
import { supabaseAdmin } from '../../../lib/supabaseAdmin';

// Place at: pages/api/leaderboards/create.js
//
// Creates a leaderboard owned by an existing individual (accountType
// 'simulator') account. A leaderboard is a normal `clubs` row with
// accountType 'club', so everything that already works for venues keeps
// working — it just has no email/password of its own and points at its
// owner through ownerId.
//
// The caller proves who they are in one of two ways:
//   - Google accounts: Authorization: Bearer <supabase access token>
//   - Password accounts: { ownerEmail, pw } in the body (there is no
//     server-verifiable session for password logins, so the password is
//     re-checked here, the same way /api/auth/login checks it)
//
// Needs the service-role client: anon/authenticated can't insert into clubs.

const MAX_LEADERBOARDS_PER_OWNER = 10;

function nameToSlug(name) {
  return (name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// ilike treats % and _ as wildcards — escape them for an exact match.
function escapeLike(s) {
  return String(s).trim().replace(/[\\%_]/g, (c) => '\\' + c);
}

async function findOwner(req, body) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (token) {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) return { status: 401, error: 'Invalid or expired session' };
    const { data: owner, error: ownerErr } = await supabaseAdmin
      .from('clubs')
      .select('*')
      .eq('auth_user_id', data.user.id)
      .maybeSingle();
    if (ownerErr) return { status: 500, error: ownerErr.message };
    if (!owner) return { status: 403, error: 'We could not find your account — please reload the page and try again.' };
    return { owner };
  }

  const email = String(body.ownerEmail || '').trim();
  const pw = String(body.pw || '');
  if (!email || !pw) return { status: 401, error: 'Please confirm your password.' };

  const { data: owner, error } = await supabaseAdmin
    .from('clubs')
    .select('*')
    .ilike('email', escapeLike(email))
    .maybeSingle();
  if (error) return { status: 500, error: error.message };
  if (!owner || !owner.pw || owner.claimed === false) return { status: 401, error: 'Incorrect password.' };

  // Same rule as /api/auth/login: bcrypt hash, or a legacy plaintext row.
  const ok = owner.pw.startsWith('$2') ? await bcrypt.compare(pw, owner.pw) : pw === owner.pw;
  if (!ok) return { status: 401, error: 'Incorrect password.' };
  return { owner };
}

// A leaderboard's public page is /clubs/<slug>. Give each new one its own
// customSlug so two "Friday Long Drive" leaderboards never share a URL.
async function uniqueSlug(courseName) {
  const base = nameToSlug(courseName);
  if (!base) return null;

  // Existing venues without a customSlug use a slug derived from their name.
  const { data: sameName } = await supabaseAdmin
    .from('clubs')
    .select('id')
    .ilike('courseName', escapeLike(courseName))
    .limit(1);
  const nameTaken = !!(sameName && sameName.length);

  for (let n = nameTaken ? 2 : 1; n <= 50; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const { data: clash } = await supabaseAdmin
      .from('clubs')
      .select('id')
      .eq('customSlug', candidate)
      .limit(1);
    if (!clash || !clash.length) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const body = req.body || {};
  const courseName = String(body.courseName || '').trim();
  const location = String(body.location || '').trim();
  const country = String(body.country || '').trim().toUpperCase();

  if (courseName.length < 2 || courseName.length > 80) {
    return res.status(400).json({ error: 'Please give your leaderboard a name (2–80 characters).' });
  }
  if (location.length < 2 || location.length > 80) {
    return res.status(400).json({ error: 'Please enter your city or town.' });
  }
  if (!/^[A-Z]{2}$/.test(country)) {
    return res.status(400).json({ error: 'Please select your country.' });
  }

  try {
    const found = await findOwner(req, body);
    if (found.error) return res.status(found.status).json({ error: found.error });
    const owner = found.owner;

    if (owner.status !== 'approved') return res.status(403).json({ error: 'Account not active' });
    if (owner.accountType !== 'simulator' || owner.ownerId) {
      return res.status(403).json({ error: 'Leaderboards can only be created from a personal player account.' });
    }

    const { count, error: countErr } = await supabaseAdmin
      .from('clubs')
      .select('id', { count: 'exact', head: true })
      .eq('ownerId', owner.id);
    if (countErr) return res.status(500).json({ error: countErr.message });
    if ((count || 0) >= MAX_LEADERBOARDS_PER_OWNER) {
      return res.status(400).json({ error: `You can run up to ${MAX_LEADERBOARDS_PER_OWNER} leaderboards from one account.` });
    }

    const customSlug = await uniqueSlug(courseName);
    if (!customSlug) return res.status(400).json({ error: 'Please use some letters or numbers in the name.' });

    const row = {
      id: Date.now().toString(),
      fullName: owner.fullName,
      position: 'Organiser',
      courseName,
      location,
      country,
      email: null,
      pw: null,
      logo: '',
      status: 'approved',
      badge: null,
      accountType: 'club',
      simulator: '',
      customSlug,
      ownerId: owner.id,
      unlisted: true,
    };

    const { data: created, error: insertErr } = await supabaseAdmin
      .from('clubs')
      .insert(row)
      .select()
      .single();
    if (insertErr) return res.status(500).json({ error: insertErr.message });

    const { pw: _pw, ...safe } = created;
    return res.status(200).json(safe);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

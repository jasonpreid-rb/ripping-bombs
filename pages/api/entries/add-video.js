import crypto from 'crypto';
import { supabaseAdmin } from '../../../lib/supabaseAdmin';

// Place at: pages/api/entries/add-video.js
// Lets the player who submitted a drive attach (or remove) a public video
// link afterwards. Ownership is proved with the per-drive edit token that
// doSubmit creates: the browser keeps the token, the database keeps only its
// SHA-256 hash (table entry_edit_tokens, readable by this route only).
//
// Setting a link moves the drive to verification = 'video'. Only an admin can
// set 'verified' (done in Supabase for now). Changing a verified drive's link
// drops it back to 'video' so the check has to be redone.

const ALLOWED_HOSTS = [
  'instagram.com',
  'tiktok.com',
  'youtube.com',
  'youtu.be',
  'x.com',
  'twitter.com',
  'facebook.com',
  'fb.watch',
];

function cleanVideoUrl(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.length > 300) return null;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  if (u.pathname.length < 2) return null; // a profile root isn't a video
  const host = u.hostname.toLowerCase();
  const ok = ALLOWED_HOSTS.some(h => host === h || host.endsWith('.' + h));
  return ok ? u.toString() : null;
}

function sameHash(a, b) {
  const ba = Buffer.from(String(a), 'utf8');
  const bb = Buffer.from(String(b), 'utf8');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { id, token, url } = req.body || {};
  if (typeof id !== 'string' || !id || id.length > 64 ||
      typeof token !== 'string' || token.length < 16 || token.length > 128) {
    return res.status(400).json({ error: 'Missing details' });
  }

  const removing = typeof url === 'string' && url.trim() === '';
  const clean = removing ? null : cleanVideoUrl(url);
  if (!removing && !clean) {
    return res.status(400).json({
      error: 'Please paste a public https link to your video (Instagram, TikTok, YouTube, X or Facebook).',
    });
  }

  try {
    const { data: tokenRow, error: tErr } = await supabaseAdmin
      .from('entry_edit_tokens')
      .select('token_hash')
      .eq('entry_id', id)
      .maybeSingle();
    if (tErr) throw tErr;

    const given = crypto.createHash('sha256').update(token).digest('hex');
    if (!tokenRow || !sameHash(tokenRow.token_hash, given)) {
      return res.status(403).json({ error: "You can't edit this drive." });
    }

    const { data: current, error: cErr } = await supabaseAdmin
      .from('entries')
      .select('id, video_url, verification')
      .eq('id', id)
      .maybeSingle();
    if (cErr) throw cErr;
    if (!current) return res.status(404).json({ error: 'Drive not found' });

    let verification;
    if (!clean) verification = 'standard';
    else if (current.verification === 'verified' && current.video_url === clean) verification = 'verified';
    else verification = 'video';

    const { data: updated, error: uErr } = await supabaseAdmin
      .from('entries')
      .update({ video_url: clean, verification })
      .eq('id', id)
      .select('id, video_url, verification')
      .maybeSingle();
    if (uErr) throw uErr;

    return res.status(200).json({ ok: true, ...updated });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

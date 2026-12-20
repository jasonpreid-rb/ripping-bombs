import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

// Issues one-time signed upload URLs (full size + thumbnail) so the browser can
// upload straight to Supabase Storage and skip Vercel's request body limit.
// Needs SUPABASE_SERVICE_ROLE_KEY in Vercel env vars (server only, never NEXT_PUBLIC).

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const BUCKETS = ['venue-assets', 'entry-photos', 'avatars'];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png' };

// Best-effort rate limit (per serverless instance). Slows abuse, does not stop it.
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 30;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).json({ error: 'too many uploads, try again shortly' });

  const { bucket, folder, contentType } = req.body || {};
  if (!BUCKETS.includes(bucket) || !EXT[contentType]) {
    return res.status(400).json({ error: 'bad request' });
  }

  const safeFolder = String(folder || 'misc').replace(/[^a-z0-9/_-]/gi, '').replace(/^\/+|\/+$/g, '') || 'misc';
  const id = randomUUID();
  const ext = EXT[contentType];
  const path = `${safeFolder}/${id}.${ext}`;
  const thumbPath = `${safeFolder}/${id}_t.${ext}`;

  const [full, thumb] = await Promise.all([
    sb.storage.from(bucket).createSignedUploadUrl(path),
    sb.storage.from(bucket).createSignedUploadUrl(thumbPath),
  ]);
  if (full.error || thumb.error) {
    return res.status(500).json({ error: (full.error || thumb.error).message });
  }

  res.status(200).json({
    path,
    token: full.data.token,
    thumbPath,
    thumbToken: thumb.data.token,
  });
}

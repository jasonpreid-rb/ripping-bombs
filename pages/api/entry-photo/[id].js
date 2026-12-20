import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { getHomepagePhotoEntries } from '../../../lib/homepagePhotos';

// Place at: pages/api/entry-photo/[id].js
// Serves a proof photo as a real image (photos are stored as base64 text in
// entries.photo) so the homepage can use ordinary <img> tags that the browser
// and CDN can cache. It ONLY serves photos that are currently eligible for the
// homepage (see lib/homepagePhotos.js), so it can't be used to browse other
// drives' photos by guessing ids.
//
// CPU notes (Vercel Fluid / Active CPU):
//  - The eligible-id list is cached in memory for 60s instead of being queried
//    on every request. Fluid compute reuses warm instances, so this cache is
//    shared across many requests.
//  - The data URL is split with indexOf/slice instead of a regex over the whole
//    (very large) base64 string, which was the most expensive part per call.
//  - Decoded images are kept in a small in-memory cache so repeat requests skip
//    the Supabase query and the base64 decode entirely.
//  - Eligibility is still checked on EVERY request against the (60s-fresh)
//    list, so hiding a drive stops it being served promptly even if its image
//    is still cached in memory.

const FEATURED_TTL_MS = 60 * 1000;
const PHOTO_TTL_MS = 10 * 60 * 1000;
const PHOTO_CACHE_MAX = 24;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const STORAGE_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos`;

let featuredCache = { ids: null, at: 0, pending: null };
const photoCache = new Map(); // id -> { type, buf, at }

async function getFeaturedIds() {
  const now = Date.now();
  if (featuredCache.ids && now - featuredCache.at < FEATURED_TTL_MS) {
    return featuredCache.ids;
  }
  // Share one in-flight lookup between concurrent requests.
  if (featuredCache.pending) return featuredCache.pending;

  featuredCache.pending = (async () => {
    try {
      const list = await getHomepagePhotoEntries();
      const ids = new Set((list || []).map((e) => String(e.id)));
      featuredCache.ids = ids;
      featuredCache.at = Date.now();
      return ids;
    } finally {
      featuredCache.pending = null;
    }
  })();
  return featuredCache.pending;
}

function decodeDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return null;
  const header = dataUrl.slice(5, comma); // e.g. "image/jpeg;base64"
  const [type, enc] = header.split(';');
  if (enc !== 'base64' || !ALLOWED_TYPES.has(type)) return null;
  return { type, buf: Buffer.from(dataUrl.slice(comma + 1), 'base64') };
}

function remember(id, type, buf) {
  if (photoCache.size >= PHOTO_CACHE_MAX) {
    // Map keeps insertion order, so the first key is the oldest.
    photoCache.delete(photoCache.keys().next().value);
  }
  photoCache.set(id, { type, buf, at: Date.now() });
}

// Photos stored in Supabase Storage are redirected to, not proxied. The
// eligibility check above still runs on every request. ?size=thumb gives the
// 400px thumbnail.
function storageUrl(path, thumb) {
  const p = thumb ? path.replace(/\.(jpg|png)$/, '_t.$1') : path;
  return `${STORAGE_BASE}/${p}`;
}

function notFound(res) {
  // Short cache so repeated probing / stale links don't run the function each time.
  res.setHeader('Cache-Control', 'public, s-maxage=60');
  return res.status(404).end();
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();

  const { id } = req.query;
  if (typeof id !== 'string' || !/^[0-9]{6,20}$/.test(id)) return res.status(400).end();

  try {
    const featured = await getFeaturedIds();
    if (!featured.has(id)) {
      photoCache.delete(id);
      return notFound(res);
    }

    let hit = photoCache.get(id);
    if (hit && Date.now() - hit.at > PHOTO_TTL_MS) {
      photoCache.delete(id);
      hit = null;
    }

    if (!hit) {
      // Ask for the small photo_path column first so Storage-backed entries never
      // pull the (large) legacy base64 text out of the database.
      const { data: pathRow, error: pathErr } = await supabaseAdmin
        .from('entries')
        .select('photo_path')
        .eq('id', id)
        .maybeSingle();
      if (pathErr || !pathRow) return notFound(res);

      if (pathRow.photo_path) {
        res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=60');
        return res.redirect(302, storageUrl(pathRow.photo_path, req.query.size === 'thumb'));
      }

      // Legacy entries: base64 (or an http URL) in entries.photo.
      const { data, error } = await supabaseAdmin
        .from('entries')
        .select('photo')
        .eq('id', id)
        .maybeSingle();
      if (error || !data || !data.photo) return notFound(res);

      if (typeof data.photo === 'string' && /^https?:\/\//.test(data.photo)) {
        res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=60');
        return res.redirect(302, data.photo);
      }

      const decoded = decodeDataUrl(data.photo);
      if (!decoded) return notFound(res);

      remember(id, decoded.type, decoded.buf);
      hit = { type: decoded.type, buf: decoded.buf };
    }

    res.setHeader('Content-Type', hit.type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Short cache so a drive you hide stops being served within minutes.
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=60');
    return res.status(200).send(hit.buf);
  } catch {
    return res.status(500).end();
  }
}

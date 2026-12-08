import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { getHomepagePhotoEntries } from '../../../lib/homepagePhotos';

// Place at: pages/api/entry-photo/[id].js
// Serves a proof photo as a real image (photos are stored as base64 text in
// entries.photo) so the homepage can use ordinary <img> tags that the browser
// and CDN can cache. It ONLY serves photos that are currently eligible for the
// homepage (see lib/homepagePhotos.js), so it can't be used to browse other
// drives' photos by guessing ids.

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();

  const { id } = req.query;
  if (typeof id !== 'string' || !/^[0-9]{6,20}$/.test(id)) return res.status(400).end();

  try {
    const featured = await getHomepagePhotoEntries();
    if (!featured.some(e => e.id === id)) return res.status(404).end();

    const { data, error } = await supabaseAdmin
      .from('entries')
      .select('photo')
      .eq('id', id)
      .maybeSingle();
    if (error || !data || !data.photo) return res.status(404).end();

    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(data.photo);
    if (!m) return res.status(404).end();
    const buf = Buffer.from(m[2], 'base64');

    res.setHeader('Content-Type', m[1]);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Short cache so a drive you hide stops being served within minutes.
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=60');
    return res.status(200).send(buf);
  } catch {
    return res.status(500).end();
  }
}

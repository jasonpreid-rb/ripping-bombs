// lib/homepagePhotos.js
//
// SERVER-SIDE ONLY (used by getStaticProps on the homepage and by the
// /api/entry-photo/[id] route). Decides which proof photos may appear on the
// homepage, in one place, so the list and the image route always agree.
//
// A drive is eligible when:
//   - it has a proof photo,
//   - it belongs to an approved account,
//   - the photo is the player's own upload, not the GPS tracker's generated result card
//     (entries.photo_source = 'gps_card'),
//   - the player is 18 or over,
//   - it has not been hidden (entries.hide_from_homepage = true).
//
// To pull a screenshot off the homepage, set hide_from_homepage = true on that
// row in Supabase; it drops out at the next refresh (within about 10 minutes).

import { supabaseAdmin } from './supabaseAdmin';

const STORAGE_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos`;

export const HOMEPAGE_PHOTO_COUNT = 6;
export const HOMEPAGE_PHOTO_MIN_AGE = 18;

export async function getHomepagePhotoEntries() {
  const { data: clubs, error: cErr } = await supabaseAdmin
    .from('clubs')
    .select('id, country, status')
    .eq('status', 'approved');
  if (cErr) throw cErr;
  const approved = new Map((clubs || []).map(c => [String(c.id), c]));

  // photo itself is NOT selected here (it may be large legacy base64 text).
  // photo_path is: entries stored in Supabase Storage get a direct image URL, and
  // older ones fall back to the /api/entry-photo/[id] route.
  const { data, error } = await supabaseAdmin
    .from('entries')
    .select('id, orgId, dist, hcp, age, gender, date, photo_path')
    .not('photo', 'is', null)
    .neq('photo', '')
    .gte('age', HOMEPAGE_PHOTO_MIN_AGE)
    .eq('hide_from_homepage', false)
    .neq('photo_source', 'gps_card')
    .order('date', { ascending: false })
    .order('id', { ascending: false })
    .limit(60);
  if (error) throw error;

  return (data || [])
    .filter(e => approved.has(String(e.orgId)))
    .slice(0, HOMEPAGE_PHOTO_COUNT)
    .map(e => ({
      id: String(e.id),
      dist: Number(e.dist),
      hcp: Number(e.hcp),
      age: Number(e.age),
      gender: e.gender || 'male',
      date: e.date || '',
      photoUrl: e.photo_path ? `${STORAGE_BASE}/${e.photo_path}` : null,
      country: approved.get(String(e.orgId)).country || '',
    }));
}

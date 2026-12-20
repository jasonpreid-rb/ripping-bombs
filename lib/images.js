// Single place that turns a stored value into a displayable URL.
// Legacy values (full http(s) URLs, data: URLs, /public paths) pass straight
// through, so you can migrate rows gradually without breaking anything.
// To move to another host later (e.g. R2), change BASE here only.

const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public`;

export const BUCKETS = {
  entry: 'entry-photos',
  venue: 'venue-assets',
  avatar: 'avatars',
};

const LEGACY = /^(https?:|data:|\/)/;

export function imageUrl(bucket, path) {
  if (!path) return null;
  if (LEGACY.test(path)) return path;
  return `${BASE}/${bucket}/${path}`;
}

// 400px thumbnail created at upload/migration time. Use it in lists and cards.
export function thumbUrl(bucket, path) {
  if (!path) return null;
  if (LEGACY.test(path)) return path;
  return imageUrl(bucket, path.replace(/\.(jpg|png)$/, '_t.$1'));
}

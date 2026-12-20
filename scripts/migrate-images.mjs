// One-off migration: moves existing images (base64 data URLs or http URLs) into
// Supabase Storage and writes the new path into a *_path column.
// The original column is never modified, so this is safe to re-run and to roll back.
//
// Setup:   npm i sharp @supabase/supabase-js
// Env:     NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. in .env.local)
// Dry run: node --env-file=.env.local scripts/migrate-images.mjs --dry
// Real:    node --env-file=.env.local scripts/migrate-images.mjs
// One only: add --only=entries   (or players)

import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { randomUUID } from 'crypto';

const DRY = process.argv.includes('--dry');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1];

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// Add clubs here once you have confirmed the column names and run the matching ALTER TABLE.
const TARGETS = [
  { name: 'entries', table: 'entries', idCol: 'id', srcCol: 'photo',      dstCol: 'photo_path',  bucket: 'entry-photos', folder: 'entries', format: 'jpeg' },
  { name: 'players', table: 'players', idCol: 'id', srcCol: 'avatar_url', dstCol: 'avatar_path', bucket: 'avatars',      folder: 'players', format: 'jpeg' },
  // { name: 'club-banners', table: 'clubs', idCol: 'id', srcCol: 'banner', dstCol: 'banner_path', bucket: 'venue-assets', folder: 'banners', format: 'jpeg' },
  // { name: 'club-logos',   table: 'clubs', idCol: 'id', srcCol: 'logo',   dstCol: 'logo_path',   bucket: 'venue-assets', folder: 'logos',   format: 'png'  },
];

const BATCH = 25;

async function getBuffer(src) {
  if (src.startsWith('data:')) {
    const comma = src.indexOf(',');
    if (comma < 0) throw new Error('malformed data URL');
    return Buffer.from(src.slice(comma + 1), 'base64');
  }
  if (/^https?:/.test(src)) {
    const r = await fetch(src, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`download failed ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  }
  throw new Error('unrecognised source format');
}

async function encode(buf, side, format) {
  const img = sharp(buf).rotate().resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true });
  return format === 'png' ? img.png({ compressionLevel: 9 }).toBuffer() : img.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
}

async function migrate(t) {
  const ext = t.format === 'png' ? 'png' : 'jpg';
  const mime = t.format === 'png' ? 'image/png' : 'image/jpeg';
  let lastId = null;
  const stats = { done: 0, failed: 0, bytesBefore: 0, bytesAfter: 0 };

  for (;;) {
    let q = sb.from(t.table).select(`${t.idCol}, ${t.srcCol}`)
      .is(t.dstCol, null).not(t.srcCol, 'is', null).neq(t.srcCol, '')
      .order(t.idCol, { ascending: true }).limit(BATCH);
    if (lastId !== null) q = q.gt(t.idCol, lastId);
    const { data, error } = await q;
    if (error) throw new Error(`${t.name}: ${error.message}`);
    if (!data.length) break;

    for (const row of data) {
      lastId = row[t.idCol];
      const src = row[t.srcCol];
      try {
        const original = await getBuffer(src);
        const [full, thumb] = await Promise.all([encode(original, 1600, t.format), encode(original, 400, t.format)]);
        stats.bytesBefore += original.length;
        stats.bytesAfter += full.length + thumb.length;

        if (!DRY) {
          const id = randomUUID();
          const path = `${t.folder}/${id}.${ext}`;
          const thumbPath = `${t.folder}/${id}_t.${ext}`;
          const opts = { contentType: mime, upsert: true, cacheControl: '31536000' };
          const a = await sb.storage.from(t.bucket).upload(path, full, opts);
          if (a.error) throw new Error(a.error.message);
          const b = await sb.storage.from(t.bucket).upload(thumbPath, thumb, opts);
          if (b.error) throw new Error(b.error.message);
          const u = await sb.from(t.table).update({ [t.dstCol]: path }).eq(t.idCol, row[t.idCol]);
          if (u.error) throw new Error(u.error.message);
        }
        stats.done++;
        if (stats.done % 10 === 0) console.log(`  ${t.name}: ${stats.done} done`);
      } catch (e) {
        stats.failed++;
        console.warn(`  ${t.name}: row ${row[t.idCol]} skipped (${e.message})`);
      }
    }
  }

  const mb = (n) => (n / 1048576).toFixed(1);
  console.log(`${t.name}: ${stats.done} ${DRY ? 'would be migrated' : 'migrated'}, ${stats.failed} failed. ` +
    `Size ${mb(stats.bytesBefore)} MB -> ${mb(stats.bytesAfter)} MB`);
}

console.log(DRY ? 'DRY RUN, nothing will be written' : 'LIVE RUN');
for (const t of TARGETS) {
  if (ONLY && t.name !== ONLY) continue;
  try {
    await migrate(t);
  } catch (e) {
    console.warn(`Skipping ${t.name}: ${e.message}`);
  }
}
console.log('Finished. Rows that failed keep their old value and can be retried by running again.');

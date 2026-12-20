// Browser-side helper: resizes the image, uploads full size + 400px thumbnail
// straight to Supabase Storage, and returns the path to save in your DB.
//
// Usage:
//   import { uploadImage } from '../lib/uploadImage';
//   const path = await uploadImage(file, { bucket: 'entry-photos', folder: 'entries' });
//   // save `path` in entries.photo_path
//
// Logos/banners with transparency: pass { format: 'png' }.

// Uses the project's existing client from lib/supabaseClient.
import { supabase as sb } from './supabaseClient';

async function resize(bitmap, maxSide, mime) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process image'))), mime, 0.82)
  );
}

export async function uploadImage(file, { bucket, folder, format = 'jpeg', maxSide = 1600, thumbSide = 400 }) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Please choose an image file');
  if (file.size > 25 * 1024 * 1024) throw new Error('Image is too large');

  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const bitmap = await createImageBitmap(file); // respects EXIF rotation in modern browsers

  const [full, thumb] = await Promise.all([resize(bitmap, maxSide, mime), resize(bitmap, thumbSide, mime)]);
  if (bitmap.close) bitmap.close();

  const r = await fetch('/api/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bucket, folder, contentType: mime }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Upload failed');

  const opts = { contentType: mime, cacheControl: '31536000' };
  const [a, b] = await Promise.all([
    sb.storage.from(bucket).uploadToSignedUrl(j.path, j.token, full, opts),
    sb.storage.from(bucket).uploadToSignedUrl(j.thumbPath, j.thumbToken, thumb, opts),
  ]);
  if (a.error) throw new Error(a.error.message);
  if (b.error) throw new Error(b.error.message);

  return j.path;
}

// Extra photos for a product (back view, lifestyle shots, close-ups).
//
// 1. Put the image files in /public/merch/ in your project.
// 2. Add an entry below: the product name exactly as it appears in Printful (capitals don't matter).
//
// Simple form: a list of images, shown on every colour after the main photo Printful provides.
//   'rb cammo hood': ['/merch/hood-back.jpg'],
//
// Per-colour form: use the colour name exactly as it appears in Printful (capitals don't matter).
// A colour's images show only when that colour is selected, straight after the main photo.
// 'all' (optional) is shown on every colour, after the colour's own images.
//   'rb icon cap': {
//     black: ['/merch/cap-black-back.jpg'],
//     white: ['/merch/cap-white-back.jpg'],
//     all: ['/merch/cap-lifestyle.jpg'],
//   },
const EXTRA_IMAGES = {
};

function entryFor(productName) {
  const key = String(productName || '').trim().toLowerCase();
  const match = Object.keys(EXTRA_IMAGES).find((k) => k.trim().toLowerCase() === key);
  return match ? EXTRA_IMAGES[match] : null;
}

// Photos shown for every colour of a product.
export function extraImagesFor(productName) {
  const entry = entryFor(productName);
  if (!entry) return [];
  return Array.isArray(entry) ? entry : entry.all || [];
}

// Photos that belong to one colour only (the per-colour form above).
export function colourImagesFor(productName, color) {
  const entry = entryFor(productName);
  if (!entry || Array.isArray(entry)) return [];
  const want = String(color || '').trim().toLowerCase();
  const match = Object.keys(entry).find((k) => k !== 'all' && k.trim().toLowerCase() === want);
  return match ? entry[match] : [];
}

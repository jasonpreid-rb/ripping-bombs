// Extra photos for a product (back view, lifestyle shots, close-ups).
//
// 1. Put the image files in /public/merch/ in your project.
// 2. Add a line below: the product name exactly as it appears in Printful (capitals don't matter),
//    followed by the list of image paths.
//
// These photos show on that product for every colour, after the main photo Printful provides.
// Example:
//   'ripping bombs cap': ['/merch/cap-back.jpg', '/merch/cap-lifestyle.jpg'],
const EXTRA_IMAGES = {
};

export function extraImagesFor(productName) {
  const key = String(productName || '').trim().toLowerCase();
  const match = Object.keys(EXTRA_IMAGES).find((k) => k.trim().toLowerCase() === key);
  return match ? EXTRA_IMAGES[match] : [];
}

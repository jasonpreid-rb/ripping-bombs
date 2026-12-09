// Single source of truth for advertising packages.
// The server looks the price up from here by id, so a visitor can never
// change what they are charged from the browser.
// PLACEHOLDER PRICES: edit these to whatever you actually want to charge.

export const AD_PACKAGES = [
  {
    id: 'homepage-banner-4w',
    name: 'Homepage banner, 4 weeks',
    description:
      'Your logo and link in the "Proudly brought to you by" banner on the Ripping Bombs homepage for 4 weeks.',
    amountCents: 9900,
    currency: 'usd',
  },
  {
    id: 'homepage-banner-12w',
    name: 'Homepage banner, 12 weeks',
    description:
      'The same homepage banner placement for 12 weeks, at a lower weekly price.',
    amountCents: 24900,
    currency: 'usd',
  },
];

export function formatPrice(amountCents, currency = 'usd') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 0,
  }).format(amountCents / 100);
}

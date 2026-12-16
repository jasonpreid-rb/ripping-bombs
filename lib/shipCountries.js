// Countries the merch store ships to. Add more as [ISO code, name] pairs.
// A country only works if Printful can quote shipping for it, so test one order per new country.
export const SHIP_COUNTRIES = [
  ['US', 'United States'], ['CA', 'Canada'], ['AU', 'Australia'],
];

export const DEFAULT_COUNTRY = ''; // empty on purpose: the buyer must choose

export function isShipCountry(code) {
  return SHIP_COUNTRIES.some(([c]) => c === code);
}

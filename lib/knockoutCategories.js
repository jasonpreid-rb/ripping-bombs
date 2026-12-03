// lib/knockoutCategories.js
// Event categories: who may enter which bracket. Venues define their own; presets save typing.
// These are separate from the Ripping Bombs leaderboard categories, which are still worked out
// from each entry's gender, age and handicap when results are published.

const slug = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

// The six leaderboard categories as event categories (T = your HIGH_HCP_THRESHOLD)
export function rbPresets(T) {
  return [
    { name: `Men Low Handicap (under ${T})`, gender: 'male', min_age: 16, max_age: 54, max_hcp: T },
    { name: `Men High Handicap (${T}+)`, gender: 'male', min_age: 16, max_age: 54, min_hcp: T },
    { name: `Women Low Handicap (under ${T})`, gender: 'female', min_age: 16, max_age: 54, max_hcp: T },
    { name: `Women High Handicap (${T}+)`, gender: 'female', min_age: 16, max_age: 54, min_hcp: T },
    { name: 'Youth (under 16)', max_age: 15 },
    { name: 'Senior (55+)', min_age: 55 },
  ];
}

// p: { gender, age, hcp }. Empty limits mean "no limit", so a category with none is open to everyone.
export function isEligible(c, p) {
  if (c.gender && c.gender !== 'any' && p.gender !== c.gender) return false;
  if (c.min_age != null && p.age < c.min_age) return false;
  if (c.max_age != null && p.age > c.max_age) return false;
  if (c.min_hcp != null && p.hcp < c.min_hcp) return false;
  if (c.max_hcp != null && p.hcp >= c.max_hcp) return false;
  return true;
}

const num = (v, label) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`${label} must be a number`);
  return n;
};

// Cleans a venue's category list into rows ready to insert. Throws Error with a readable message.
export function normalizeCategories(list) {
  const src = Array.isArray(list) && list.length ? list : [{ name: 'Open' }];
  if (src.length > 20) throw new Error('An event can have at most 20 categories');
  const seen = new Set();
  return src.map((c, i) => {
    const name = String(c?.name || '').trim();
    if (name.length < 2 || name.length > 60) throw new Error('Each category needs a name of 2 to 60 characters');
    const s = slug(name) || `category-${i + 1}`;
    if (seen.has(s)) throw new Error(`Two categories share the name "${name}"`);
    seen.add(s);
    const gender = ['male', 'female'].includes(c.gender) ? c.gender : 'any';
    const row = {
      name, slug: s, gender, sort_order: i,
      min_age: num(c.min_age, 'min_age'), max_age: num(c.max_age, 'max_age'),
      min_hcp: num(c.min_hcp, 'min_hcp'), max_hcp: num(c.max_hcp, 'max_hcp'),
      max_players: num(c.max_players, 'max_players'),
    };
    if (row.min_age != null && row.max_age != null && row.min_age > row.max_age) throw new Error(`${name}: min age is above max age`);
    if (row.min_hcp != null && row.max_hcp != null && row.min_hcp >= row.max_hcp) throw new Error(`${name}: handicap range is empty`);
    return row;
  });
}

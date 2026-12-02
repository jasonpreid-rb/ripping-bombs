// lib/knockoutRegistration.js
// Pure functions for player sign-up. No DB or React.
//
// Flow:
//   Public sign-up route:   validateRegistration(body, event, existingRegistrations)
//                           -> insert the returned `value` into knockout_registrations (status 'pending')
//   Organizer approves:     create a knockout_players row (name + handle only), then set
//                           registration.status = 'approved' and registration.player_id
//   Organizer ticks Paid:   set registration.paid = true
//   Generate draw:          prepareRoster(registrations, { requirePaid }) -> players for generateDraw()
//
// Email is stored on the registration only. It must never be copied to knockout_players,
// which is publicly readable.

import { COUNTRY_CODES } from './countries';
import { isEligible } from './knockoutCategories';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE_RE = /^[A-Za-z0-9._-]{1,30}$/;

// "@Some.Name", "https://instagram.com/some.name/" -> "Some.Name" / "some.name"
export function normalizeHandle(input) {
  if (input === null || input === undefined) return null;
  let h = String(input).trim();
  if (!h) return null;
  h = h.replace(/^https?:\/\/(www\.)?[^/]+\//i, ''); // strip a pasted profile URL
  h = h.split(/[/?#]/)[0]; // drop trailing path or query
  h = h.replace(/^@+/, '').trim();
  return h || null;
}

// "+2" is a plus handicap (better than scratch), stored as -2 like the rest of Ripping Bombs
export function parseHandicap(v) {
  const t = String(v ?? '').trim();
  if (!/^[+-]?\d{1,2}(\.\d)?$/.test(t)) return null;
  const n = t.startsWith('+') ? -Number(t.slice(1)) : Number(t);
  return n >= -10 && n <= 54 ? n : null;
}

// Gender, age, handicap and country: required on every registration (they decide leaderboard category)
export function validatePlayerDetails(input) {
  const errors = {};
  const gender = String(input?.gender ?? '').toLowerCase();
  if (!['male', 'female'].includes(gender)) errors.gender = 'Choose male or female';
  const age = Number(input?.age);
  if (!Number.isInteger(age) || age < 5 || age > 100) errors.age = 'Enter your age';
  const hcp = parseHandicap(input?.hcp);
  if (hcp === null) errors.hcp = 'Enter your handicap from -10 to 54 (use + for a plus handicap)';
  const country = String(input?.country ?? '').toUpperCase();
  if (!COUNTRY_CODES.has(country)) errors.country = 'Choose the country you represent';
  return { errors, value: { gender, age, hcp, country } };
}

export function validateRegistration(input, event, existing = [], now = new Date(), categories = []) {
  // Honeypot: real people never fill the hidden "website" field. Reject silently.
  if (input && input.website) return { ok: false, spam: true, errors: {} };

  if (!event || !event.registration_open) {
    return { ok: false, errors: { form: 'Registration is closed for this event' } };
  }
  if (event.registration_closes_at && now > new Date(event.registration_closes_at)) {
    return { ok: false, errors: { form: 'Registration has closed for this event' } };
  }

  const active = existing.filter((r) => r.status !== 'rejected');
  if (event.max_players && active.length >= event.max_players) {
    return { ok: false, errors: { form: 'This event is full' } };
  }

  const errors = {};

  const name = String(input?.name ?? '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 60) errors.name = 'Enter your name (2-60 characters)';

  const handle = normalizeHandle(input?.handle);
  if (handle && !HANDLE_RE.test(handle)) errors.handle = 'That handle has characters we cannot accept';

  const emailRaw = String(input?.email ?? '').trim().toLowerCase();
  const email = emailRaw || null;
  if (email && (email.length > 254 || !EMAIL_RE.test(email))) errors.email = 'Enter a valid email address';

  if (!handle && !email && !errors.handle && !errors.email) {
    errors.contact = 'Enter a social handle or an email address';
  }

  const details = validatePlayerDetails(input);
  Object.assign(errors, details.errors);

  let category = null;
  if (categories.length) {
    category = categories.find((c) => c.id === input?.categoryId) || (categories.length === 1 && !input?.categoryId ? categories[0] : null);
    if (!category) errors.category = 'Choose a category';
    else if (category.status !== 'draft') errors.category = 'Registration for this category has closed';
    else if (!details.errors.gender && !details.errors.age && !details.errors.hcp && !isEligible(category, details.value)) errors.category = 'You are not eligible for this category';
    else if (category.max_players && active.filter((r) => r.category_id === category.id).length >= category.max_players) errors.category = 'This category is full';
  }

  if (input?.privacyAccepted !== true) errors.privacy = 'Please accept the privacy notice to register';

  if (!errors.handle && handle) {
    if (active.some((r) => r.handle && r.handle.toLowerCase() === handle.toLowerCase())) {
      errors.handle = 'Someone is already registered with that handle';
    }
  }
  if (!errors.email && email) {
    if (active.some((r) => r.email && r.email.toLowerCase() === email)) {
      errors.email = 'That email is already registered for this event';
    }
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const possible_duplicate = active.some((r) => r.name.toLowerCase() === name.toLowerCase());

  return {
    ok: true,
    value: {
      name,
      handle,
      email,
      ...details.value,
      category_id: category ? category.id : null,
      status: 'pending',
      paid: false,
      privacy_accepted_at: now.toISOString(),
      possible_duplicate, // same name as someone else: show the organizer a hint, do not block
    },
  };
}

export function registrationSummary(registrations, event = {}) {
  const count = (fn) => registrations.filter(fn).length;
  const pending = count((r) => r.status === 'pending');
  const approved = count((r) => r.status === 'approved');
  const rejected = count((r) => r.status === 'rejected');
  return {
    pending,
    approved,
    rejected,
    paid: count((r) => r.status === 'approved' && r.paid),
    unpaid: count((r) => r.status === 'approved' && !r.paid),
    spotsLeft: event.max_players ? Math.max(0, event.max_players - (pending + approved)) : null,
  };
}

// Turns approved registrations into the player list for generateDraw().
// Ids are the knockout_players ids created when each registration was approved.
export function prepareRoster(registrations, { requirePaid = false, minPlayers = 3 } = {}) {
  const approved = registrations.filter((r) => r.status === 'approved');
  const errors = [];

  if (approved.length < minPlayers) errors.push(`Need at least ${minPlayers} approved players`);
  if (approved.some((r) => !r.player_id)) errors.push('An approved registration has no player record');

  const unpaid = approved.filter((r) => !r.paid);
  if (requirePaid && unpaid.length) {
    errors.push(`${unpaid.length} approved player${unpaid.length === 1 ? ' has' : 's have'} not paid`);
  }

  return {
    ok: errors.length === 0,
    errors,
    unpaidRegistrationIds: unpaid.map((r) => r.id),
    players: approved.map((r) => ({ id: r.player_id, name: r.name, handle: r.handle })),
  };
}

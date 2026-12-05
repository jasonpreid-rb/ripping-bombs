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

// One person can enter several categories in the same event. They send `categoryIds` (an array);
// a single `categoryId` is still accepted. The result holds one registration row per category:
//   result.rows  -> insert every row into knockout_registrations (status 'pending')
//   result.value -> the first row (kept so older callers keep working)
const personKey = (r) => (r.email ? String(r.email).toLowerCase() : r.handle ? String(r.handle).toLowerCase() : String(r.name || '').toLowerCase());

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

  // Rows already belonging to this same person (matched by email or handle)
  const sameHandle = (r) => handle && r.handle && r.handle.toLowerCase() === handle.toLowerCase();
  const sameEmail = (r) => email && r.email && r.email.toLowerCase() === email;
  const mine = active.filter((r) => sameHandle(r) || sameEmail(r));

  // Event-wide cap counts people, not category entries
  if (event.max_players) {
    const people = new Set(active.map(personKey));
    if (mine.length === 0 && people.size >= event.max_players) {
      return { ok: false, errors: { form: 'This event is full' } };
    }
  }

  let chosen = [];
  if (categories.length) {
    const rawIds = Array.isArray(input?.categoryIds) ? input.categoryIds : input?.categoryId ? [input.categoryId] : [];
    const ids = [...new Set(rawIds.map(String))].slice(0, 25);
    if (ids.length) {
      chosen = ids.map((id) => categories.find((c) => c.id === id));
      if (chosen.some((c) => !c)) {
        errors.category = 'One of the categories you chose was not found';
        chosen = [];
      }
    } else if (categories.length === 1) {
      chosen = [categories[0]];
    } else {
      errors.category = 'Choose at least one category';
    }

    const detailsOk = !details.errors.gender && !details.errors.age && !details.errors.hcp;
    for (const c of chosen) {
      if (errors.category) break;
      if (c.status !== 'draft') errors.category = `Registration for ${c.name} has closed`;
      else if (detailsOk && !isEligible(c, details.value)) errors.category = `You are not eligible for ${c.name}`;
      else if (mine.some((r) => r.category_id === c.id)) errors.category = `You are already registered for ${c.name}`;
      else if (c.max_players && active.filter((r) => r.category_id === c.id).length >= c.max_players) errors.category = `${c.name} is full`;
    }
  }

  if (input?.privacyAccepted !== true) errors.privacy = 'Please accept the privacy notice to register';

  // Handle / email may repeat across categories of the same person, but a different person cannot reuse them.
  // Since a match means "same person", this only blocks when the name is clearly someone else's.
  if (!errors.handle && handle) {
    const clash = active.find((r) => sameHandle(r) && r.name.toLowerCase() !== name.toLowerCase());
    if (clash) errors.handle = 'Someone is already registered with that handle';
  }
  if (!errors.email && email) {
    const clash = active.find((r) => sameEmail(r) && r.name.toLowerCase() !== name.toLowerCase());
    if (clash) errors.email = 'That email is already registered for this event';
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const possible_duplicate = active.some((r) => r.name.toLowerCase() === name.toLowerCase() && !sameHandle(r) && !sameEmail(r));

  const base = {
    name,
    handle,
    email,
    ...details.value,
    status: 'pending',
    paid: false,
    privacy_accepted_at: now.toISOString(),
    possible_duplicate, // same name as someone else: show the organizer a hint, do not block
  };
  const rows = chosen.length ? chosen.map((c) => ({ ...base, category_id: c.id })) : [{ ...base, category_id: null }];

  return { ok: true, value: rows[0], rows };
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

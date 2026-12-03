// lib/knockoutServer.js
// Server-only helpers shared by the /api/knockout/* routes.
//
// Who may do what:
//   - Creating tournaments and events: KNOCKOUT_ADMIN_TOKEN (you, for now).
//   - Managing one event: that event's manage token, its tournament's manage token, or the admin token.
//   - Registering: public (validated and honeypot-protected in the route).
// Manage tokens are random, shown once at creation, and only their SHA-256 hash is stored
// (in the private knockout_manage_tokens table), the same idea as your drive edit tokens.

import crypto from 'crypto';
import { getAdmin } from './knockoutAdmin';
import { buildCvEntries } from './knockoutPublish';
import { signSession, verifySession } from './knockoutSession';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Wraps a route: method check, no-store, JSON in/out, consistent errors.
export function route(method, fn) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== method) return res.status(405).json({ error: `${method} only` });
    try {
      const out = await fn(req, res);
      return res.status(200).json(out ?? { ok: true });
    } catch (err) {
      if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) });
      }
      console.error('knockout route error:', err);
      const body = { error: 'Something went wrong' };
      // Only a caller holding the admin token gets the underlying reason (handy for setup problems).
      if (isAdminToken(bearer(req))) {
        body.detail = `${String(err?.message || err).slice(0, 300)}${err?.code ? ` (code ${err.code})` : ''}`;
      }
      return res.status(500).json(body);
    }
  };
}

// ---- tokens ----

export const sha256Hex = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function newManageToken() {
  const token = crypto.randomBytes(24).toString('base64url');
  return { token, hash: sha256Hex(token) };
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export const bearer = (req) => String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();

export function isAdminToken(token) {
  const expected = process.env.KNOCKOUT_ADMIN_TOKEN;
  return Boolean(expected) && Boolean(token) && safeEqual(token, expected);
}

export function requireAdminToken(req) {
  if (!process.env.KNOCKOUT_ADMIN_TOKEN) throw new HttpError(503, 'KNOCKOUT_ADMIN_TOKEN is not set on the server');
  if (!isAdminToken(bearer(req))) throw new HttpError(401, 'Unauthorised');
}

async function tokenMatches(admin, scope, scopeId, token) {
  const { data, error } = await admin
    .from('knockout_manage_tokens')
    .select('token_hash')
    .eq('scope', scope)
    .eq('scope_id', scopeId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.token_hash) && safeEqual(sha256Hex(token), data.token_hash);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

// Loads the event and proves the caller may manage it. Returns { admin, event }.
export async function requireManager(req, eventId) {
  const token = bearer(req);
  if (!token) throw new HttpError(401, 'Unauthorised');
  if (!isUuid(eventId)) throw new HttpError(400, 'A valid eventId is required');

  const admin = getAdmin();
  const { data: event, error } = await admin.from('knockout_events').select('*').eq('id', eventId).maybeSingle();
  if (error) throw error;
  if (!event) throw new HttpError(404, 'Event not found');

  const sess = verifySession(token);
  const ok =
    isAdminToken(token) ||
    (sess && event.club_id && sess.sub === String(event.club_id)) ||
    (await tokenMatches(admin, 'event', event.id, token)) ||
    (event.tournament_id ? await tokenMatches(admin, 'tournament', event.tournament_id, token) : false);
  if (!ok) throw new HttpError(401, 'Unauthorised');

  return { admin, event };
}

// ---- small validators ----

export function intIn(value, min, max, label, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new HttpError(400, `${label} must be a whole number from ${min} to ${max}`);
  }
  return n;
}

export function isoDate(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) throw new HttpError(400, `${label} is not a valid date`);
  return d.toISOString();
}

export function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function uniqueSlug(admin, table, name) {
  const base = slugify(name) || 'event';
  for (let i = 0; i < 6; i++) {
    const candidate = i === 0 ? base : `${base}-${crypto.randomBytes(2).toString('hex')}`;
    const { data, error } = await admin.from(table).select('id').eq('slug', candidate).maybeSingle();
    if (error) throw error;
    if (!data) return candidate;
  }
  throw new HttpError(500, 'Could not create a unique link');
}

// ---- event state ----

export async function loadEventState(admin, eventId, categoryId) {
  const q = (table) => {
    let r = admin.from(table).select('*').eq('event_id', eventId);
    if (categoryId) r = r.eq('category_id', categoryId);
    return r;
  };
  const [players, registrations, matches] = await Promise.all([q('knockout_players'), q('knockout_registrations'), q('knockout_matches')]);
  for (const r of [players, registrations, matches]) if (r.error) throw r.error;
  return { players: players.data || [], registrations: registrations.data || [], matches: matches.data || [] };
}

export async function loadCategories(admin, eventId) {
  const { data, error } = await admin.from('knockout_categories').select('*').eq('event_id', eventId).order('sort_order', { ascending: true });
  if (error) throw error;
  return data || [];
}

// The category a request is about. If the event has only one, categoryId may be left out.
export async function requireCategory(admin, eventId, categoryId) {
  const cats = await loadCategories(admin, eventId);
  const cat = categoryId ? cats.find((c) => c.id === categoryId) : cats.length === 1 ? cats[0] : null;
  if (!cat) throw new HttpError(400, categoryId ? 'Category not found for this event' : 'categoryId is required for events with several categories');
  return cat;
}

// Event status is a summary of its categories: complete once every drawn category has finished.
export async function rollupEventStatus(admin, event) {
  const cats = await loadCategories(admin, event.id);
  const live = cats.filter((c) => c.status !== 'draft');
  let status = 'draft';
  if (live.length) status = live.every((c) => c.status === 'complete') ? 'complete' : live.some((c) => c.status === 'knockout') ? 'knockout' : 'pools';
  const { error } = await admin.from('knockout_events').update({ status, completed_at: status === 'complete' ? event.completed_at ?? new Date().toISOString() : null }).eq('id', event.id);
  if (error) throw error;
  return status;
}

// DB row -> shape the pure logic files expect
export const fromDbMatch = (row) => ({ ...row, group: row.group_label, roundName: row.round_name });

// Logic shape (or DB row) -> row to insert/upsert
export function toDbMatch(eventId, m, categoryId) {
  return {
    event_id: eventId,
    category_id: categoryId ?? m.category_id ?? null,
    key: m.key,
    stage: m.stage,
    group_label: m.group_label ?? m.group ?? null,
    round: m.round,
    slot: m.slot ?? null,
    round_name: m.round_name ?? m.roundName ?? null,
    player_a: m.player_a ?? null,
    player_b: m.player_b ?? null,
    source_a: m.source_a ?? null,
    source_b: m.source_b ?? null,
    attempts_a: m.attempts_a ?? null,
    attempts_b: m.attempts_b ?? null,
    score_a: m.score_a ?? null,
    score_b: m.score_b ?? null,
    winner: m.winner ?? null,
    status: m.status ?? 'pending',
    next_key: m.next_key ?? null,
    next_slot: m.next_slot ?? null,
  };
}

// Keeps the main leaderboards in step with an event: every COMPLETED category has its players' best drives
// published (or updated); anything else is withdrawn. Safe to call repeatedly.
export async function syncCvEntries(admin, event) {
  if (!event.club_id) return { published: 0, skipped: 'This event has no venue account, so nothing was published' };
  if (!event.cv_publish) return { published: 0, skipped: 'Publishing to the leaderboards is not switched on for this event' };
  const [state, categories] = await Promise.all([loadEventState(admin, event.id), loadCategories(admin, event.id)]);
  const rows = buildCvEntries({ event, registrations: state.registrations, matches: state.matches, categories });
  if (rows.length) {
    const { error } = await admin.from('entries').upsert(rows, { onConflict: 'id' });
    if (error) throw error;
  }
  const { data: existing, error: listError } = await admin.from('entries').select('id').eq('cvEventId', event.id);
  if (listError) throw listError;
  const keep = new Set(rows.map((r) => r.id));
  const stale = (existing || []).map((r) => r.id).filter((id) => !keep.has(id));
  if (stale.length) {
    const { error } = await admin.from('entries').delete().in('id', stale);
    if (error) throw error;
  }
  return { published: rows.length };
}

// ---- venue organizers (dashboard sign-in) ----

// Who is calling: the admin token, a signed venue session, or nobody.
export function callerFrom(req) {
  const token = bearer(req);
  if (isAdminToken(token)) return { type: 'admin' };
  const sess = verifySession(token);
  return sess ? { type: 'org', id: sess.sub, name: sess.name } : null;
}

// Only approved venue accounts (not individual player accounts) can run events.
export function assertVenue(org) {
  if (!org || org.id === undefined) throw new HttpError(401, 'Invalid credentials');
  if (org.accountType !== 'club') throw new HttpError(403, 'Only venue accounts can create events');
  if (org.status !== 'approved') throw new HttpError(403, 'Your venue account is not approved yet');
}

export function sessionFor(org) {
  assertVenue(org);
  return { token: signSession(org), org: { id: String(org.id), name: org.courseName || org.fullName || '', location: org.location || '' } };
}

// Fresh check on every create, so an account that loses approval stops working straight away.
export async function loadVenue(admin, id) {
  const { data, error } = await admin.from('clubs').select('id, courseName, fullName, location, accountType, status').eq('id', id).maybeSingle();
  if (error) throw error;
  assertVenue(data);
  return data;
}

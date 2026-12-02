// lib/knockoutPublish.js
// Builds the rows that go onto the main Ripping Bombs leaderboards when a knockout event completes.
// One row per player: their single longest attempt in the whole event, marked compVerified.
// Rows have a fixed id (cv-<registration id>) so publishing again updates instead of duplicating.

const YARDS_PER_METRE = 1.09361;
const round1 = (n) => Math.round(n * 10) / 10;

export const toYards = (value, unit) => round1(unit === 'm' ? Number(value) * YARDS_PER_METRE : Number(value));

// YYYY-MM-DD in the event's own time zone (a 9pm Toronto event must not become tomorrow's date)
export function eventDate(event) {
  const iso = event.starts_at || event.completed_at || new Date().toISOString();
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: event.timezone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  } catch {
    return String(iso).slice(0, 10);
  }
}

export function buildCvEntries({ event, registrations, matches, categories = [] }) {
  const catOf = new Map(categories.map((c) => [c.id, c]));
  const best = new Map();
  for (const m of matches) {
    if (m.status !== 'complete') continue;
    for (const [id, att, score] of [[m.player_a, m.attempts_a, m.score_a], [m.player_b, m.attempts_b, m.score_b]]) {
      if (!id) continue;
      const list = Array.isArray(att) && att.length ? att.map(Number) : [Number(score)];
      const top = Math.max(...list.filter(Number.isFinite));
      if (Number.isFinite(top) && (!best.has(id) || top > best.get(id))) best.set(id, top);
    }
  }
  const date = eventDate(event);
  return registrations
    .filter((r) => r.status === 'approved' && r.player_id && best.has(r.player_id) && (!categories.length || catOf.get(r.category_id)?.status === 'complete'))
    .map((r) => ({
      id: `cv-${r.id}`,
      orgId: event.club_id,
      venueId: event.club_id,
      player: r.name,
      dist: toYards(best.get(r.player_id), event.distance_unit),
      club: '',
      hcp: r.hcp,
      age: r.age,
      gender: r.gender,
      country: r.country,
      photo: r.photo_url || '',
      date,
      tournament: categories.length > 1 && catOf.get(r.category_id) ? `${event.name} (${catOf.get(r.category_id).name})` : event.name,
      is_simulator: false,
      compVerified: true,
      cvEventId: event.id,
    }));
}

// POST /api/knockout/generate-draw
// Auth: Authorization: Bearer <manage token>
// Body: { eventId, categoryId?, requirePaid?, seed? }
// Builds pools and the knockout bracket for ONE category from its APPROVED roster and moves that category
// to 'pools'. Calling it again re-draws, but only while no result has been entered in that category.
// A category with exactly 2 players goes straight to a final. Final-stage events keep qualifier seed order.
import { route, HttpError, requireManager, requireCategory, loadEventState, toDbMatch, rollupEventStatus } from '../../../lib/knockoutServer';
import { generateDraw } from '../../../lib/knockoutDraw';
import { prepareRoster } from '../../../lib/knockoutRegistration';

export default route('POST', async (req) => {
  const b = req.body || {};
  const { admin, event } = await requireManager(req, b.eventId);
  const cat = await requireCategory(admin, event.id, b.categoryId);

  if (cat.status === 'complete') throw new HttpError(409, `${cat.name} is already complete`);
  const state = await loadEventState(admin, event.id, cat.id);
  if (state.matches.some((m) => m.status === 'complete')) throw new HttpError(409, 'Results have been entered, so the draw can no longer be changed');

  const isFinal = event.stage === 'final';
  const ordered = [...state.registrations].sort((x, y) => {
    if (isFinal) {
      const d = (x.qualified_place ?? 999) - (y.qualified_place ?? 999);
      if (d) return d;
    }
    return String(x.created_at).localeCompare(String(y.created_at));
  });
  const roster = prepareRoster(ordered, { requirePaid: Boolean(b.requirePaid), minPlayers: 2 });
  if (!roster.ok) throw new HttpError(400, roster.errors[0], roster.errors);

  let draw;
  if (roster.players.length === 2) {
    const [p, q] = roster.players;
    draw = {
      players: roster.players.map((x) => ({ ...x, group: null })),
      poolMatches: [],
      knockoutMatches: [{ key: 'K-1-1', stage: 'knockout', round: 1, slot: 1, roundName: 'Final', player_a: p.id, player_b: q.id, source_a: { type: 'player', id: p.id }, source_b: { type: 'player', id: q.id }, next_key: null, next_slot: null, status: 'pending' }],
      meta: { groups: 0, advance: 0, qualifiers: 2, bracketSize: 2, byes: 0 },
      groups: [],
    };
  } else {
    const seed = b.seed !== undefined && Number.isFinite(Number(b.seed)) ? Number(b.seed) : undefined;
    draw = generateDraw(roster.players, {
      groupSize: cat.group_size ?? event.group_size,
      advance: cat.advance_per_group ?? event.advance_per_group,
      shuffle: !isFinal,
      ...(seed !== undefined ? { seed } : {}),
    });
  }

  const del = await admin.from('knockout_matches').delete().eq('category_id', cat.id);
  if (del.error) throw del.error;

  const playerRows = draw.players.map((p) => ({ id: p.id, event_id: event.id, category_id: cat.id, name: p.name, handle: p.handle ?? null, group_label: p.group ?? null }));
  const up = await admin.from('knockout_players').upsert(playerRows, { onConflict: 'id' });
  if (up.error) throw up.error;

  const rows = [...draw.poolMatches, ...draw.knockoutMatches].map((m) => toDbMatch(event.id, m, cat.id));
  const ins = await admin.from('knockout_matches').insert(rows);
  if (ins.error) throw ins.error;

  const upd = await admin
    .from('knockout_categories')
    .update({ status: draw.poolMatches.length ? 'pools' : 'knockout', advance_per_group: draw.meta.advance || null, tiebreak_order: [] })
    .eq('id', cat.id);
  if (upd.error) throw upd.error;
  await rollupEventStatus(admin, event);

  return { ok: true, category: cat.name, meta: draw.meta, groups: draw.groups.map((g) => ({ label: g.label, players: g.playerIds.length })) };
});

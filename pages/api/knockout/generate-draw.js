// POST /api/knockout/generate-draw
// Auth: Authorization: Bearer <manage token>
// Body: { eventId, requirePaid?, seed? }
// Builds pools and the knockout bracket from the APPROVED roster, closes registration and moves the
// event to 'pools'. Calling it again re-draws, but only while no result has been entered.
// Final-stage events keep the roster in qualifier seed order (no shuffle) so location winners are
// spread across the pools.
import { route, HttpError, requireManager, loadEventState, toDbMatch } from '../../../lib/knockoutServer';
import { generateDraw } from '../../../lib/knockoutDraw';
import { prepareRoster } from '../../../lib/knockoutRegistration';

export default route('POST', async (req) => {
  const b = req.body || {};
  const { admin, event } = await requireManager(req, b.eventId);

  if (event.status === 'complete') throw new HttpError(409, 'This event is already complete');

  const state = await loadEventState(admin, event.id);
  if (state.matches.some((m) => m.status === 'complete')) {
    throw new HttpError(409, 'Results have been entered, so the draw can no longer be changed');
  }

  const isFinal = event.stage === 'final';
  const ordered = [...state.registrations].sort((x, y) => {
    if (isFinal) {
      const px = x.qualified_place ?? 999;
      const py = y.qualified_place ?? 999;
      if (px !== py) return px - py;
    }
    return String(x.created_at).localeCompare(String(y.created_at));
  });

  const roster = prepareRoster(ordered, { requirePaid: Boolean(b.requirePaid) });
  if (!roster.ok) throw new HttpError(400, roster.errors[0], roster.errors);

  const seed = b.seed !== undefined && Number.isFinite(Number(b.seed)) ? Number(b.seed) : undefined;
  const draw = generateDraw(roster.players, {
    groupSize: event.group_size,
    advance: event.advance_per_group,
    shuffle: !isFinal,
    ...(seed !== undefined ? { seed } : {}),
  });

  // Replace any earlier draw
  const del = await admin.from('knockout_matches').delete().eq('event_id', event.id);
  if (del.error) throw del.error;

  const playerRows = draw.players.map((p) => ({ id: p.id, event_id: event.id, name: p.name, handle: p.handle ?? null, group_label: p.group }));
  const up = await admin.from('knockout_players').upsert(playerRows, { onConflict: 'id' });
  if (up.error) throw up.error;

  const matchRows = [...draw.poolMatches, ...draw.knockoutMatches].map((m) => toDbMatch(event.id, m));
  const ins = await admin.from('knockout_matches').insert(matchRows);
  if (ins.error) throw ins.error;

  // advance_per_group is saved as the number actually used (it can be lowered for small groups)
  const upd = await admin
    .from('knockout_events')
    .update({ status: 'pools', registration_open: false, advance_per_group: draw.meta.advance, tiebreak_order: [] })
    .eq('id', event.id);
  if (upd.error) throw upd.error;

  return { ok: true, meta: draw.meta, groups: draw.groups.map((g) => ({ label: g.label, players: g.playerIds.length })) };
});

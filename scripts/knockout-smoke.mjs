// scripts/knockout-smoke.mjs
// Plays a whole knockout event through the live API: tournament, event, sign-ups, approvals,
// payment, draw, every result, then checks the public data. Creates rows named "SMOKE TEST ...".
//
// Windows (cmd):
//   set KNOCKOUT_ADMIN_TOKEN=your-admin-token
//   set VERCEL_BYPASS=your-protection-bypass-secret        (only if the preview is password protected)
//   node scripts/knockout-smoke.mjs https://your-preview-url.vercel.app
//
// Needs Node 18 or newer (built-in fetch).

const base = (process.argv[2] || '').replace(/\/$/, '');
const ADMIN = process.env.KNOCKOUT_ADMIN_TOKEN;
const BYPASS = process.env.VERCEL_BYPASS;

if (!base || !ADMIN) {
  console.log('Usage: set KNOCKOUT_ADMIN_TOKEN=... then: node scripts/knockout-smoke.mjs <base-url>');
  process.exit(1);
}

if (/your-preview-url|your-admin-token/i.test(base + ADMIN)) {
  console.log('Replace the example values with your real ones: the actual preview URL and the actual admin token.');
  process.exit(1);
}

class Stop extends Error {}
let failures = 0;
const check = (label, cond, detail = '') => {
  if (cond) console.log(`  ok    ${label}`);
  else { failures++; console.log(`  FAIL  ${label} ${detail}`); }
  return cond;
};
const step = (t) => console.log(`\n${t}`);

async function call(path, { method = 'POST', body, token, query } = {}) {
  const url = `${base}/api/knockout/${path}${query ? '?' + new URLSearchParams(query) : ''}`;
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (BYPASS) headers['x-vercel-protection-bypass'] = BYPASS;
  const res = await fetch(url, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 160) }; }
  if (json && json.protection) {
    console.log('\nVercel is blocking the request: this preview is protected by Vercel Authentication, so it never reached the API.');
    console.log('Create a Protection Bypass for Automation secret (Project > Settings > Deployment Protection), then run:');
    console.log('  set VERCEL_BYPASS=your-secret');
    failures++;
    throw new Stop();
  }
  return { status: res.status, json };
}

const need = (r, label) => {
  if (r.status !== 200) {
    console.log(`\nStopped at "${label}": HTTP ${r.status} ${JSON.stringify(r.json)}`);
    if (r.json.raw) console.log('That looks like a web page, not the API. Check the URL is your real preview URL, and if the preview is password protected, set VERCEL_BYPASS.');
    failures++;
    throw new Stop();
  }
  return r.json;
};

const attempts = () => [0, 1, 2].map(() => 150 + Math.floor(Math.random() * 150));
const stamp = Date.now();

try {
step('1. Auth and setup');
check('creating a tournament without a token is refused', (await call('create-tournament', { body: { name: 'SMOKE TEST nope' } })).status === 401);
const t = need(await call('create-tournament', { token: ADMIN, body: { name: `SMOKE TEST Tournament ${stamp}` } }), 'create tournament');
const e = need(await call('create-event', { token: ADMIN, body: {
  name: `SMOKE TEST Qualifier ${stamp}`, tournamentId: t.tournament.id, attemptsPerPlayer: 3, maxPlayers: 12,
  registrationOpen: true, groupSize: 4, advancePerGroup: 2, qualifiersToFinal: 1, locationName: 'Test City', timezone: 'America/Toronto',
} }), 'create event');
const eid = e.event.id;
const tok = e.manageToken;
console.log(`  event: ${e.event.slug}`);

step('2. Public sign-up');
const emails = [];
for (let i = 0; i < 6; i++) {
  const email = `smoke-${stamp}-${i}@example.com`;
  emails.push(email);
  const r = await call('register', { body: { eventId: eid, name: `Smoke Player ${i}`, handle: `smoke_${stamp}_${i}`, email, gender: i % 2 ? 'female' : 'male', age: 25 + i, hcp: String(i + 2), country: 'CA', privacyAccepted: true } });
  check(`registered player ${i}`, r.status === 200, JSON.stringify(r.json));
}
check('duplicate handle is refused', (await call('register', { body: { eventId: eid, name: 'Dup', handle: `smoke_${stamp}_1`, privacyAccepted: true } })).status === 400);
check('missing privacy tick is refused', (await call('register', { body: { eventId: eid, name: 'No Tick', handle: 'notick' } })).status === 400);

step('3. Organizer roster');
check('roster needs a token', (await call('registrations', { method: 'GET', query: { eventId: eid } })).status === 401);
check('a wrong token is refused', (await call('registrations', { method: 'GET', query: { eventId: eid }, token: 'wrong' })).status === 401);
const list = need(await call('registrations', { method: 'GET', query: { eventId: eid }, token: tok }), 'list roster');
check('6 pending registrations', list.registrations.length === 6 && list.registrations.every((r) => r.status === 'pending'));
for (const r of list.registrations) {
  need(await call('registration-action', { token: tok, body: { eventId: eid, action: 'approve', registrationId: r.id } }), 'approve');
  need(await call('registration-action', { token: tok, body: { eventId: eid, action: 'paid', registrationId: r.id } }), 'paid');
}
console.log('  approved and marked paid: 6');

step('4. Draw');
const draw = need(await call('generate-draw', { token: tok, body: { eventId: eid, requirePaid: true } }), 'generate draw');
check('2 groups, 2 advance each, bracket of 4', draw.meta.groups === 2 && draw.meta.advance === 2 && draw.meta.bracketSize === 4, JSON.stringify(draw.meta));
check('roster is locked after the draw', (await call('registration-action', { token: tok, body: { eventId: eid, action: 'add', name: 'Late', handle: 'late' } })).status === 409);

const getState = async () => need(await call('event', { method: 'GET', query: { id: eid } }), 'read event');

step('5. Pool results');
let state = await getState();
for (const m of state.matches.filter((x) => x.stage === 'pool')) {
  const r = await call('save-result', { token: tok, body: { eventId: eid, matchKey: m.key, attemptsA: attempts(), attemptsB: attempts() } });
  if (r.status !== 200) check(`pool result ${m.key}`, false, JSON.stringify(r.json));
}
state = await getState();
const poolDone = state.matches.filter((x) => x.stage === 'pool').every((x) => x.status === 'complete');
check('all pool matches complete', poolDone);
check('event moved to knockout', state.event.status === 'knockout', `status=${state.event.status}`);
const sample = state.matches.find((x) => x.stage === 'pool' && x.status === 'complete');
check('scores come back as numbers', sample && typeof Number(sample.score_a) === 'number' && !Number.isNaN(Number(sample.score_a)));
check('attempts come back as arrays of 3', sample && Array.isArray(sample.attempts_a) && sample.attempts_a.length === 3);

step('6. Knockout');
let last;
for (let guard = 0; guard < 20; guard++) {
  state = await getState();
  const next = state.matches.find((m) => m.stage === 'knockout' && m.status === 'pending' && m.player_a && m.player_b);
  if (!next) break;
  let r;
  for (let tries = 0; tries < 10; tries++) {
    r = await call('save-result', { token: tok, body: { eventId: eid, matchKey: next.key, attemptsA: attempts(), attemptsB: attempts() } });
    if (r.status !== 400) break; // 400 here means an exact tie, so re-roll
  }
  last = need(r, `knockout ${next.key}`);
  if (last.tieWarnings?.length) {
    const ids = last.tieWarnings.flatMap((w) => w.playerIds);
    last = need(await call('save-result', { token: tok, body: { eventId: eid, tiebreakOrder: ids } }), 'tiebreak');
  }
}

step('7. Final checks on public data');
state = await getState();
const finalMatch = state.matches.find((m) => m.round_name === 'Final');
check('event is complete', state.event.status === 'complete', `status=${state.event.status}`);
check('completed_at is set', Boolean(state.event.completed_at));
check('the final has a winner', Boolean(finalMatch && finalMatch.winner));
const champion = state.players.find((p) => p.id === finalMatch?.winner);
check('the champion is a real player', Boolean(champion));
check('all knockout matches are decided', state.matches.filter((m) => m.stage === 'knockout').every((m) => m.status !== 'pending'));
const publicText = JSON.stringify(state);
check('no email addresses in public data', !emails.some((x) => publicText.includes(x)) && !publicText.includes('@example.com'));
check('no registrations or tokens in public data', !('registrations' in state) && !publicText.includes('token_hash'));
if (champion) console.log(`  champion: ${champion.name}`);

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
console.log(`\nTest rows are named "SMOKE TEST ...". Remove them in the Supabase SQL editor with:\n
delete from knockout_manage_tokens where scope_id in (select id from knockout_events where name like 'SMOKE TEST%') or scope_id in (select id from knockout_tournaments where name like 'SMOKE TEST%');
delete from knockout_events where name like 'SMOKE TEST%';
delete from knockout_tournaments where name like 'SMOKE TEST%';`);
} catch (err) {
  if (!(err instanceof Stop)) {
    failures++;
    console.log(`\nUnexpected error: ${err.message}`);
  }
}
process.exitCode = failures ? 1 : 0;

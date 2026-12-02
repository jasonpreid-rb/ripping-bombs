// scripts/knockout-demo.mjs
// Creates a realistic DEMO knockout event on your live API for showing people.
// 15 competitors from several countries, played through pools and (depending on --stage) the knockouts.
// No venue account is attached, so nothing is ever published to the Ripping Bombs leaderboards.
//
// Windows (cmd):
//   set KNOCKOUT_ADMIN_TOKEN=your-admin-token
//   set VERCEL_BYPASS=your-protection-bypass-secret          (only if the preview is password protected)
//   node scripts/knockout-demo.mjs https://your-preview-url.vercel.app --stage=live
//
// --stage=open      registration open, 9 players confirmed and 6 still pending (shows the sign-up form)
// --stage=live      mid-knockout with a match "up next" (default)
// --stage=complete  finished, with the podium

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) || '').replace(/\/$/, '');
const stage = ((args.find((a) => a.startsWith('--stage=')) || '--stage=live').split('=')[1] || 'live').toLowerCase();
const ADMIN = process.env.KNOCKOUT_ADMIN_TOKEN;
const BYPASS = process.env.VERCEL_BYPASS;

if (!base || !ADMIN || !['open', 'live', 'complete'].includes(stage)) {
  console.log('Usage: set KNOCKOUT_ADMIN_TOKEN=... then: node scripts/knockout-demo.mjs <base-url> [--stage=open|live|complete]');
  process.exit(1);
}
if (/your-preview-url|your-admin-token/i.test(base + ADMIN)) {
  console.log('Replace the example values with your real preview URL and admin token.');
  process.exit(1);
}

class Stop extends Error {}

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
    console.log('Vercel is blocking the request (Vercel Authentication). Create a Protection Bypass for Automation secret and run: set VERCEL_BYPASS=your-secret');
    throw new Stop();
  }
  return { status: res.status, json };
}
const need = (r, label) => {
  if (r.status !== 200) {
    console.log(`Stopped at "${label}": HTTP ${r.status} ${JSON.stringify(r.json)}`);
    throw new Stop();
  }
  return r.json;
};

// name, gender, age, handicap, country, instagram-style handle (blank = email only)
const PLAYERS = [
  ['Sam Carter', 'male', 34, '+2', 'CA', 'sam.carter'], ['Priya Nair', 'female', 28, '5', 'CA', 'priya.drives'],
  ['Luc Tremblay', 'male', 41, '12', 'CA', 'luc_tremblay'], ['Aiden Park', 'male', 19, '0', 'US', 'aidenpark'],
  ['Maya Singh', 'female', 31, '18', 'CA', 'mayasingh.golf'], ['Jordan Reid', 'male', 63, '9', 'CA', ''],
  ['Chloe Martin', 'female', 24, '7', 'GB', 'chloemartin'], ['Ethan Wong', 'male', 36, '3', 'CA', 'ethan.wong'],
  ['Zoe Bouchard', 'female', 27, '14', 'CA', 'zoebouchard'], ['Noah Fraser', 'male', 45, '21', 'CA', 'noah.fraser'],
  ['Ava Mitchell', 'female', 22, '10', 'US', 'avamitchell'], ['Liam Roy', 'male', 52, '6', 'CA', ''],
  ['Isla Campbell', 'female', 39, '16', 'CA', 'isla.campbell'], ['Owen Gagnon', 'male', 29, '1', 'CA', 'owengagnon'],
  ['Ruby Stewart', 'female', 33, '11', 'AU', 'rubystewart'],
];
const attempts = () => [0, 1, 2].map(() => 205 + Math.floor(Math.random() * 130));
const stamp = Date.now();
const DAY = 86400000;

try {
  console.log(`Creating demo event (stage: ${stage}) ...`);
  const t = need(await call('create-tournament', { token: ADMIN, body: { name: 'Canadian Amateur Long Drive (Demo)' } }), 'create tournament');
  const open = stage === 'open';
  const e = need(await call('create-event', { token: ADMIN, body: {
    name: 'Calgary Qualifier (Demo)', tournamentId: t.tournament.id, attemptsPerPlayer: 3, groupSize: 4, advancePerGroup: 2,
    registrationOpen: true, maxPlayers: 32, locationName: 'Calgary, AB', timezone: 'America/Edmonton',
    startsAt: new Date(Date.now() + (open ? 14 * DAY : -2 * 3600000)).toISOString(),
    registrationClosesAt: open ? new Date(Date.now() + 10 * DAY).toISOString() : undefined,
    entryFeeNote: open ? 'Demo event: no payment is taken' : undefined, distanceUnit: 'yd',
  } }), 'create event');
  const eid = e.event.id;
  const tok = e.manageToken;

  for (const [i, [name, gender, age, hcp, country, handle]] of PLAYERS.entries()) {
    need(await call('register', { body: {
      eventId: eid, name, gender, age, hcp, country, handle: handle || undefined,
      email: handle ? undefined : `demo-${stamp}-${i}@example.com`, privacyAccepted: true,
    } }), `register ${name}`);
  }
  console.log(`  ${PLAYERS.length} competitors registered`);

  const roster = need(await call('registrations', { method: 'GET', query: { eventId: eid }, token: tok }), 'roster').registrations;
  const toApprove = open ? roster.slice(0, 9) : roster;
  for (const r of toApprove) {
    need(await call('registration-action', { token: tok, body: { eventId: eid, action: 'approve', registrationId: r.id } }), 'approve');
    need(await call('registration-action', { token: tok, body: { eventId: eid, action: 'paid', registrationId: r.id } }), 'paid');
  }

  if (!open) {
    need(await call('generate-draw', { token: tok, body: { eventId: eid } }), 'draw');
    const state = async () => need(await call('event', { method: 'GET', query: { id: eid } }), 'read event');
    for (const m of (await state()).matches.filter((x) => x.stage === 'pool')) {
      need(await call('save-result', { token: tok, body: { eventId: eid, matchKey: m.key, attemptsA: attempts(), attemptsB: attempts() } }), 'pool result');
    }
    let played = 0;
    for (let guard = 0; guard < 30; guard++) {
      if (stage === 'live' && played >= 3) break;
      const next = (await state()).matches.find((m) => m.stage === 'knockout' && m.status === 'pending' && m.player_a && m.player_b);
      if (!next) break;
      let r;
      for (let tries = 0; tries < 10; tries++) {
        r = await call('save-result', { token: tok, body: { eventId: eid, matchKey: next.key, attemptsA: attempts(), attemptsB: attempts() } });
        if (r.status !== 400) break; // exact tie, so draw new attempts
      }
      const out = need(r, 'knockout result');
      if (out.tieWarnings?.length) need(await call('save-result', { token: tok, body: { eventId: eid, tiebreakOrder: out.tieWarnings.flatMap((w) => w.playerIds) } }), 'tiebreak');
      played++;
    }
  }

  console.log('\nDone. Page to share:\n');
  console.log(`  ${base}/k/${e.event.slug}\n`);
  console.log('To share it with someone outside your Vercel team, open the deployment in Vercel, click Share, choose "Anyone with the link",');
  console.log('copy the URL from the popup, then put /k/' + e.event.slug + ' in the path before the "?".\n');
  console.log('Remove all demo data afterwards in the Supabase SQL editor:\n');
  console.log("delete from knockout_manage_tokens where scope_id in (select id from knockout_events where name like '%(Demo)') or scope_id in (select id from knockout_tournaments where name like '%(Demo)');");
  console.log("delete from knockout_events where name like '%(Demo)';");
  console.log("delete from knockout_tournaments where name like '%(Demo)';");
} catch (err) {
  if (!(err instanceof Stop)) console.log(`Unexpected error: ${err.message}`);
  process.exitCode = 1;
}

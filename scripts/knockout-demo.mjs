// scripts/knockout-demo.mjs
// Creates a realistic DEMO competition with four categories (Open Men, Women, Youth, Seniors) and 29 competitors.
// Registrations are made through the public sign-up route, approved, drawn and played through the live API.
// No venue account is attached, so nothing is ever published to the Ripping Bombs leaderboards.
//
// Windows (cmd):
//   set KNOCKOUT_ADMIN_TOKEN=your-admin-token
//   set VERCEL_BYPASS=your-protection-bypass-secret      (only for password-protected preview URLs)
//   node scripts/knockout-demo.mjs https://www.rippingbombs.com --stage=live
//
// --stage=open      sign-ups open, about 60% of each category confirmed, no draw yet
// --stage=live      mid-competition: Youth and Seniors finished, Women and Open part-way (default)
// --stage=complete  everything finished, with podiums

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
  console.log('Replace the example values with your real URL and admin token.');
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

// ---- competitors, generated to fit each category ----
const MEN = ['Sam', 'Luc', 'Aiden', 'Ethan', 'Noah', 'Liam', 'Owen', 'Jordan', 'Mason', 'Declan', 'Hugo', 'Theo', 'Callum', 'Ravi', 'Marc', 'Dylan', 'Arjun', 'Felix', 'Isaac', 'Tyler'];
const WOMEN = ['Priya', 'Maya', 'Chloe', 'Zoe', 'Ava', 'Isla', 'Ruby', 'Hannah', 'Nora', 'Lila', 'Emma', 'Sofia', 'Grace', 'Ella', 'Jade', 'Anika'];
const LAST = ['Carter', 'Nair', 'Tremblay', 'Park', 'Singh', 'Reid', 'Martin', 'Wong', 'Bouchard', 'Fraser', 'Mitchell', 'Roy', 'Campbell', 'Gagnon', 'Stewart', 'Lavoie', 'Patel', 'Murphy', 'Chen', 'Dubois', 'Walker', 'Fortin', 'Ng', 'Clarke', 'Bell', 'Hughes', 'Morin', 'Grant', 'Ross', 'Young', 'Shaw', 'Moore', 'Lee', 'Kaur', 'Pelletier', 'Gill', 'Hart', 'Cote', 'Webb', 'Ford'];
const COUNTRIES = ['CA', 'CA', 'CA', 'CA', 'CA', 'US', 'GB', 'AU', 'IN', 'FR'];
const HCPS = ['+2', '0', '3', '5', '8', '11', '14', '18', '22', '9', '6', '16'];

// category name, limits, then who signs up: [count, gender rule, age from, age to]
const SPECS = [
  { cat: { name: 'Open (Men)', gender: 'male', min_age: 16, max_age: 54 }, count: 10, genders: ['male'], ages: [19, 50] },
  { cat: { name: 'Women', gender: 'female', min_age: 16 }, count: 8, genders: ['female'], ages: [18, 52] },
  { cat: { name: 'Youth (under 16)', max_age: 15 }, count: 6, genders: ['male', 'female'], ages: [9, 15] },
  { cat: { name: 'Seniors (55+)', min_age: 55 }, count: 5, genders: ['male', 'female', 'male'], ages: [55, 68] },
];
let n = 0;
const people = SPECS.map((spec) => Array.from({ length: spec.count }, (_, i) => {
  const gender = spec.genders[i % spec.genders.length];
  const first = (gender === 'male' ? MEN : WOMEN)[(n * 3 + i) % (gender === 'male' ? MEN.length : WOMEN.length)];
  const last = LAST[n % LAST.length];
  n++;
  return {
    name: `${first} ${last}`, gender, age: spec.ages[0] + ((n * 5) % (spec.ages[1] - spec.ages[0] + 1)),
    hcp: HCPS[(n * 7) % HCPS.length], country: COUNTRIES[n % COUNTRIES.length], handle: n % 7 === 0 ? '' : `${first}.${last}`.toLowerCase(),
  };
}));

const attempts = () => [0, 1, 2].map(() => 205 + Math.floor(Math.random() * 130));
const stamp = Date.now();
const DAY = 86400000;

try {
  console.log(`Creating demo competition (stage: ${stage}) ...`);
  const t = need(await call('create-tournament', { token: ADMIN, body: { name: 'Canadian Amateur Long Drive (Demo)' } }), 'create tournament');
  const open = stage === 'open';
  const e = need(await call('create-event', { token: ADMIN, body: {
    name: 'Calgary Qualifier (Demo)', tournamentId: t.tournament.id, attemptsPerPlayer: 3, groupSize: 4, advancePerGroup: 2,
    registrationOpen: true, locationName: 'Calgary, AB', timezone: 'America/Edmonton', distanceUnit: 'yd',
    startsAt: new Date(Date.now() + (open ? 14 * DAY : -2 * 3600000)).toISOString(),
    registrationClosesAt: open ? new Date(Date.now() + 10 * DAY).toISOString() : undefined,
    entryFeeNote: open ? 'Demo event: no payment is taken' : undefined,
    categories: SPECS.map((s) => s.cat),
  } }), 'create event');
  const eid = e.event.id;
  const tok = e.manageToken;
  const catId = Object.fromEntries(e.categories.map((c) => [c.name, c.id]));

  let total = 0;
  for (const [si, spec] of SPECS.entries()) {
    for (const [i, p] of people[si].entries()) {
      need(await call('register', { body: {
        eventId: eid, categoryId: catId[spec.cat.name], name: p.name, gender: p.gender, age: p.age, hcp: p.hcp, country: p.country,
        handle: p.handle || undefined, email: p.handle ? undefined : `demo-${stamp}-${si}-${i}@example.com`, privacyAccepted: true,
      } }), `register ${p.name}`);
      total++;
    }
  }
  console.log(`  ${total} competitors registered across ${SPECS.length} categories`);

  const roster = need(await call('registrations', { method: 'GET', query: { eventId: eid }, token: tok }), 'roster').registrations;
  for (const spec of SPECS) {
    const mine = roster.filter((r) => r.category_id === catId[spec.cat.name]);
    for (const r of open ? mine.slice(0, Math.ceil(mine.length * 0.6)) : mine) {
      need(await call('registration-action', { token: tok, body: { eventId: eid, action: 'approve', registrationId: r.id } }), 'approve');
      need(await call('registration-action', { token: tok, body: { eventId: eid, action: 'paid', registrationId: r.id } }), 'paid');
    }
  }

  if (!open) {
    const state = async () => need(await call('event', { method: 'GET', query: { id: eid } }), 'read event');
    const post = (cid, body) => call('save-result', { token: tok, body: { eventId: eid, categoryId: cid, ...body } });
    // how far to play each category in the "live" stage: how many knockout matches (Infinity = to the end)
    const koLimit = { 'Open (Men)': 2, Women: 1, 'Youth (under 16)': Infinity, 'Seniors (55+)': Infinity };
    for (const spec of SPECS) {
      const cid = catId[spec.cat.name];
      need(await call('generate-draw', { token: tok, body: { eventId: eid, categoryId: cid } }), `draw ${spec.cat.name}`);
      for (const m of (await state()).matches.filter((x) => x.category_id === cid && x.stage === 'pool')) {
        need(await post(cid, { matchKey: m.key, attemptsA: attempts(), attemptsB: attempts() }), 'pool result');
      }
      const limit = stage === 'complete' ? Infinity : koLimit[spec.cat.name];
      for (let played = 0; played < limit && played < 30; played++) {
        const next = (await state()).matches.find((m) => m.category_id === cid && m.stage === 'knockout' && m.status === 'pending' && m.player_a && m.player_b);
        if (!next) break;
        let r;
        for (let tries = 0; tries < 10; tries++) {
          r = await post(cid, { matchKey: next.key, attemptsA: attempts(), attemptsB: attempts() });
          if (r.status !== 400) break; // exact tie, so draw new attempts
        }
        const out = need(r, 'knockout result');
        if (out.tieWarnings?.length) need(await post(cid, { tiebreakOrder: out.tieWarnings.flatMap((w) => w.playerIds) }), 'tiebreak');
      }
      console.log(`  ${spec.cat.name}: ${spec.count} players drawn and played`);
    }
  }

  console.log('\nDone. Page to share:\n');
  console.log(`  ${base}/k/${e.event.slug}\n`);
  console.log('Remove all demo data afterwards in the Supabase SQL editor:\n');
  console.log("delete from knockout_manage_tokens where scope_id in (select id from knockout_events where name like '%(Demo)') or scope_id in (select id from knockout_tournaments where name like '%(Demo)');");
  console.log("delete from knockout_events where name like '%(Demo)';");
  console.log("delete from knockout_tournaments where name like '%(Demo)';");
} catch (err) {
  if (!(err instanceof Stop)) console.log(`Unexpected error: ${err.message}`);
  process.exitCode = 1;
}

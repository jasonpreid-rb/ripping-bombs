// Server-only helpers for Telegram record alerts. Never import from a page.
import { ADULT_MIN_AGE, bestDistByPlayer, playerKeyOf, viewForEntry } from './categories';
import { isSampleId } from './data';

export async function telegram(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      method === 'sendMessage' ? { ...body, link_preview_options: { is_disabled: true } } : body
    ),
  });
  const data = await res.json();
  if (!data.ok) console.error('TELEGRAM ERROR:', method, data.description);
  return data;
}

async function selectAll(table, columns) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${table}?select=${columns}&order=id&limit=1000&offset=${from}`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } }
    );
    if (!res.ok) throw new Error(`Supabase ${table}: ${res.status}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const isJunior = (e) => !(Number(e.age) >= ADULT_MIN_AGE); // unknown age counts as junior
const NATIONAL_MIN_PLAYERS = 6; // "more than 5"
const UK = { 'gb-eng': 'England', 'gb-sct': 'Scotland', 'gb-wls': 'Wales', 'gb-nir': 'Northern Ireland' };

function countryName(code) {
  if (UK[code]) return UK[code];
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase());
  } catch {
    return code.toUpperCase();
  }
}

// Championship-style keys ("orgId|name") of every junior, so posts can leave their names out.
export async function juniorKeys() {
  const entries = await selectAll('entries', 'id,orgId,player,age');
  return new Set(entries.filter(isJunior).map((e) => `${e.orgId}|${String(e.player || '').trim().toLowerCase()}`));
}

// Returns { text } if this drive is worth announcing (all-time record, first drive
// from a new country, or new national champion), else null.
export async function alertFor(entryId, { approving = false } = {}) {
  const [entries, clubs] = await Promise.all([
    selectAll('entries', 'id,orgId,player,dist,age,gender,evidence_required,hide_from_homepage'),
    selectAll('clubs', 'id,status,country'),
  ]);
  const approved = new Set(clubs.filter((c) => c.status === 'approved').map((c) => c.id));
  const countryOf = new Map(clubs.map((c) => [c.id, String(c.country || '').trim().toLowerCase()]));
  const counted = entries.filter(
    (e) => approved.has(e.orgId) && !e.evidence_required && !isSampleId(e.id) && !isSampleId(e.orgId)
  );
  const entry = counted.find((e) => String(e.id) === String(entryId));
  if (!entry || entry.hide_from_homepage) return null;

  const dist = Number(entry.dist);
  const others = counted.filter((e) => e.id !== entry.id);
  const me = playerKeyOf(entry);
  const headlines = [];

  const best = bestDistByPlayer(counted);
  const viewOf = (e) => viewForEntry(e, best.get(playerKeyOf(e)));
  const view = viewOf(entry);
  if (!others.some((e) => viewOf(e).id === view.id && Number(e.dist) >= dist)) {
    headlines.push(`New ${view.label} all-time record!`);
  }

  const country = countryOf.get(entry.orgId);
  if (country) {
    const local = others.filter((e) => countryOf.get(e.orgId) === country);
    // At approval the same player may have logged more drives, which is fine.
    const isFirst = approving ? local.every((e) => playerKeyOf(e) === me) : local.length === 0;
    if (isFirst) headlines.push(`Welcome to Ripping Bombs, ${countryName(country)}!`);

    const players = new Set([me, ...local.map(playerKeyOf)]);
    if (!isJunior(entry) && players.size >= NATIONAL_MIN_PLAYERS) {
      const adults = local.filter((e) => !isJunior(e));
      const bestOf = (list) => Math.max(0, ...list.map((e) => Number(e.dist) || 0));
      const rivals = bestOf(adults.filter((e) => playerKeyOf(e) !== me));
      const own = bestOf(adults.filter((e) => playerKeyOf(e) === me));
      // Beats everyone else, and was not already the champion.
      if (dist > rivals && dist > own && own <= rivals) {
        headlines.push(`New national champion of ${countryName(country)}!`);
      }
    }
  }
  if (!headlines.length) return null;

  // Juniors are never named in the group.
  const who = isJunior(entry) ? '' : `${entry.player}: `;
  const metres = Math.round(dist * 0.9144);
  return {
    text: `${headlines.join('\n')}\n\n${who}${Math.round(dist)} yds (${metres} m)\n\nhttps://rippingbombs.com/leaderboard`,
  };
}

// Server-only helpers for Telegram record alerts. Never import from a page.
import { bestDistByPlayer, playerKeyOf, viewForEntry } from './categories';
import { isSampleId } from './data';

export async function telegram(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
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

// Returns { text } if this drive is the all-time best in its category, else null.
export async function recordFor(entryId) {
  const [entries, clubs] = await Promise.all([
    selectAll('entries', 'id,orgId,player,dist,age,gender,evidence_required,hide_from_homepage'),
    selectAll('clubs', 'id,status'),
  ]);
  const approved = new Set(clubs.filter((c) => c.status === 'approved').map((c) => c.id));
  const counted = entries.filter(
    (e) => approved.has(e.orgId) && !e.evidence_required && !isSampleId(e.id) && !isSampleId(e.orgId)
  );
  const entry = counted.find((e) => String(e.id) === String(entryId));
  if (!entry || entry.hide_from_homepage) return null;

  const best = bestDistByPlayer(counted);
  const viewOf = (e) => viewForEntry(e, best.get(playerKeyOf(e)));
  const view = viewOf(entry);
  const dist = Number(entry.dist);
  const beaten = counted.some(
    (e) => e.id !== entry.id && viewOf(e).id === view.id && Number(e.dist) >= dist
  );
  if (beaten) return null;

  // Juniors are never named in the group.
  const junior = view.id === 'under12' || view.id === 'youth';
  const metres = Math.round(dist * 0.9144);
  const who = junior ? '' : `${entry.player}: `;
  return {
    text: `New ${view.label} all-time record!\n\n${who}${Math.round(dist)} yds (${metres} m)\n\nhttps://rippingbombs.com/leaderboard`,
  };
}

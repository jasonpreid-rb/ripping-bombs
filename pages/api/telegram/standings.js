// Weekly championship standings post to the Telegram group.
// Run by Vercel Cron (see vercel.json). Needs env vars:
// TELEGRAM_BOT_TOKEN, TELEGRAM_GROUP_ID, CRON_SECRET
import {
  CHAMPIONSHIP_LIVE, SEASON_YEAR, CHAMPIONSHIP_CATEGORIES,
  buildChampionships, currentChampionshipIndex,
} from '../../../lib/championship';
import { juniorKeys, telegram } from '../../../lib/telegram';

const SITE = 'https://rippingbombs.com';
const TOP = 3;
// Juniors are never named in the group, so only adult categories are listed.
const ADULT_CATEGORIES = ['bomb400', 'bomb300', 'men', 'women'];

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const champs = buildChampionships(SEASON_YEAR);
    const index = currentChampionshipIndex(champs);
    const champ = champs.find((c) => c.index === index);
    const now = Date.now();
    if (!CHAMPIONSHIP_LIVE || !champ || now < champ.start || now > champ.end) {
      return res.status(200).json({ ok: true, skipped: 'No live championship' });
    }

    const response = await fetch(`${SITE}/api/championship/standings?year=${SEASON_YEAR}&index=${index}`);
    if (!response.ok) throw new Error(`Standings: ${response.status}`);
    const { standings } = await response.json();

    const juniors = await juniorKeys();
    const blocks = CHAMPIONSHIP_CATEGORIES
      .filter((c) => ADULT_CATEGORIES.includes(c.id))
      .map((c) => {
        const rows = (standings[c.id] || []).filter((r) => !r.zero).slice(0, TOP);
        if (!rows.length) return null;
        return [c.label, ...rows.map((r) => `${r.position}. ${juniors.has(r.key) ? 'Junior golfer' : r.player}: ${r.points} pts`)].join('\n');
      })
      .filter(Boolean);
    if (!blocks.length) return res.status(200).json({ ok: true, skipped: 'No points yet' });

    const text = [
      `${champ.name} standings`,
      ...blocks,
      "This week's points are provisional.",
      `${SITE}/2027-standings`,
    ].join('\n\n');

    const sent = await telegram('sendMessage', { chat_id: process.env.TELEGRAM_GROUP_ID, text });
    return res.status(sent.ok ? 200 : 502).json({ ok: sent.ok });
  } catch (e) {
    console.error('STANDINGS POST ERROR:', e.message);
    return res.status(500).json({ error: 'Send failed' });
  }
}

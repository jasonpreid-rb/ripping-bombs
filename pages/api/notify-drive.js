// pages/api/notify-drive.js
// Receives a Supabase Database Webhook (INSERT on the `entries` table)
// and forwards it as a push notification to your phone via ntfy.

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Reject anything that doesn't carry our shared secret
  if (req.headers['x-webhook-secret'] !== process.env.NOTIFY_WEBHOOK_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const topic = process.env.NTFY_TOPIC;
  if (!topic) {
    return res.status(500).json({ error: 'NTFY_TOPIC not configured' });
  }

  const record = (req.body && req.body.record) || {};

  // Columns on the `entries` table: player, dist (whole yards), tournament
  const player = record.player || 'Someone';
  const yards = Number(record.dist);
  const metres = Math.round(yards * 0.9144);
  const distance = Number.isFinite(yards) && yards > 0
    ? yards + ' yds (' + metres + ' m)'
    : '?';
  const venue = record.tournament || '';

  const message =
    player + ' submitted ' + distance +
    (venue ? ' at ' + venue : '');

  try {
    await fetch('https://ntfy.sh/' + encodeURIComponent(topic), {
      method: 'POST',
      headers: {
        Title: 'New RB drive',
        Tags: 'golf',
        Click: 'https://www.rippingbombs.com/leaderboard',
        Icon: 'https://www.rippingbombs.com/badge-icon-pink.png',
      },
      body: message,
    });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('ntfy push failed', err);
    return res.status(500).json({ error: 'Push failed' });
  }
}

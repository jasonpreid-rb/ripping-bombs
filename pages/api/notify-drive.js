// pages/api/notify-drive.js
// Receives a Supabase Database Webhook (INSERT on the drives table)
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

  // Adjust these field names to match your drives table columns
  const player = record.playerName || record.player_name || record.name || 'Someone';
  const distance = record.distance || record.distanceYards || record.distance_yards || '?';
  const unit = record.unit || '';
  const venue = record.facility || record.venue || record.clubName || '';

  const message =
    player + ' submitted ' + distance +
    (unit ? ' ' + unit : '') +
    (venue ? ' at ' + venue : '');

  try {
    await fetch('https://ntfy.sh/' + encodeURIComponent(topic), {
      method: 'POST',
      headers: {
        Title: 'New RB drive',
        Tags: 'golf',
        Click: 'https://rippingbombs.com/leaderboard',
      },
      body: message,
    });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('ntfy push failed', err);
    return res.status(500).json({ error: 'Push failed' });
  }
}

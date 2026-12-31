// Monday "boards have reset" post to the Telegram group.
// Run by Vercel Cron (see vercel.json). Needs env vars:
// TELEGRAM_BOT_TOKEN, TELEGRAM_GROUP_ID, CRON_SECRET
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const text = [
    'New week, fresh boards!',
    '',
    'The weekly leaderboards have reset. Who is going to set the mark first?',
    '',
    'https://rippingbombs.com/submit',
  ].join('\n');

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: process.env.TELEGRAM_GROUP_ID,
          text,
          link_preview_options: { is_disabled: true },
        }),
      }
    );
    const data = await response.json();
    if (!data.ok) {
      console.error('TELEGRAM ERROR:', data.description);
      return res.status(502).json({ error: data.description });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('NEW WEEK ERROR:', e.message);
    return res.status(500).json({ error: 'Send failed' });
  }
}

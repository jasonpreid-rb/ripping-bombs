// Called by a Supabase Database Webhook when a drive is inserted.
// Sends possible announcements to the admin for approval.
import { alertFor, telegram } from '../../../lib/telegram';

export default async function handler(req, res) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (req.method !== 'POST' || !secret || req.headers['x-webhook-secret'] !== secret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const id = req.body?.record?.id;
  if (!id) return res.status(400).json({ error: 'No drive id' });

  try {
    const record = await alertFor(id);
    if (!record) return res.status(200).json({ ok: true, record: false });
    const sent = await telegram('sendMessage', {
      chat_id: process.env.TELEGRAM_ADMIN_ID,
      text: record.text,
      reply_markup: {
        inline_keyboard: [[
          { text: 'Approve', callback_data: `ok:${id}` },
          { text: 'Reject', callback_data: `no:${id}` },
        ]],
      },
    });
    return res.status(sent.ok ? 200 : 502).json({ ok: sent.ok, record: true });
  } catch (e) {
    console.error('RECORD ERROR:', e.message);
    return res.status(500).json({ error: 'Failed' });
  }
}

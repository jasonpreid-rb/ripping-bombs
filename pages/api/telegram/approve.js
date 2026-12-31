// Telegram calls this when the admin taps Approve or Reject.
import { alertFor, telegram } from '../../../lib/telegram';

export default async function handler(req, res) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== secret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const tap = req.body?.callback_query;
  if (!tap || String(tap.from.id) !== process.env.TELEGRAM_ADMIN_ID) {
    return res.status(200).json({ ok: true });
  }
  const [action, id] = String(tap.data).split(':');
  const reply = (text) => telegram('answerCallbackQuery', { callback_query_id: tap.id, text });

  try {
    const record = action === 'ok' ? await alertFor(id, { approving: true }) : null;
    // Removing the buttons first stops a second tap posting twice.
    const cleared = await telegram('editMessageReplyMarkup', {
      chat_id: tap.message.chat.id,
      message_id: tap.message.message_id,
    });
    if (!cleared.ok) await reply('Already handled');
    else if (action !== 'ok') await reply('Rejected');
    else if (!record) await reply('No longer qualifies, not posted');
    else {
      const sent = await telegram('sendMessage', { chat_id: process.env.TELEGRAM_GROUP_ID, text: record.text });
      await reply(sent.ok ? 'Posted to the group' : 'Posting failed, check Vercel logs');
    }
  } catch (e) {
    console.error('APPROVE ERROR:', e.message);
    await reply('Something went wrong');
  }
  // Always 200 so Telegram does not keep retrying.
  return res.status(200).json({ ok: true });
}

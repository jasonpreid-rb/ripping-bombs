import Stripe from 'stripe';
import { pf } from '../../../lib/printful';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Stripe needs the raw request body to verify its signature.
export const config = { api: { bodyParser: false } };

async function readRaw(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks);
}

// Emails you when an order needs attention. Skipped if the env vars aren't set.
async function alertOwner(subject, text) {
  const { RESEND_API_KEY, SHOP_ALERT_EMAIL, SHOP_FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !SHOP_ALERT_EMAIL || !SHOP_FROM_EMAIL) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: SHOP_FROM_EMAIL, to: SHOP_ALERT_EMAIL, subject, text }),
    });
  } catch (e) {
    console.error('Shop alert email failed:', e.message);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  let event;
  try {
    const raw = await readRaw(req);
    event = stripe.webhooks.constructEvent(
      raw,
      req.headers['stripe-signature'],
      process.env.STRIPE_SHOP_WEBHOOK_SECRET
    );
  } catch (e) {
    return res.status(400).send(`Webhook error: ${e.message}`);
  }

  if (event.type !== 'checkout.session.completed') return res.status(200).json({ ignored: true });

  const session = event.data.object;
  // Ignore any other Stripe payments (for example the advertising payment page).
  if (session.metadata?.shop !== 'rb') return res.status(200).json({ ignored: true });
  if (session.payment_status !== 'paid') return res.status(200).json({ ignored: true });

  // Printful's external_id is the Stripe payment intent id, so a retry can never create a second order.
  const externalId = String(session.payment_intent);

  try {
    try {
      await pf(`/orders/@${externalId}`);
      return res.status(200).json({ duplicate: true });
    } catch (e) {
      if (e.status !== 404) throw e;
    }

    const ship = session.collected_information?.shipping_details || session.shipping_details;
    const addr = ship?.address;
    if (!addr) throw Object.assign(new Error('No shipping address on the Stripe session'), { status: 400 });

    const order = await pf('/orders', {
      method: 'POST',
      body: JSON.stringify({
        external_id: externalId,
        recipient: {
          name: ship.name || session.customer_details?.name,
          address1: addr.line1,
          address2: addr.line2 || '',
          city: addr.city,
          zip: addr.postal_code,
          country_code: addr.country,
          ...(['US', 'CA', 'AU'].includes(addr.country) ? { state_code: addr.state } : {}),
          email: session.customer_details?.email,
          phone: session.customer_details?.phone || '',
        },
        items: [
          {
            sync_variant_id: Number(session.metadata.sync_variant_id),
            quantity: Number(session.metadata.quantity) || 1,
          },
        ],
      }),
    });

    // Printful has no test mode: confirming an order sends it to production and charges you.
    // Until SHOP_CONFIRM_ORDERS=1 is set in Vercel, orders stay as drafts that you can review or delete in Printful.
    if (process.env.SHOP_CONFIRM_ORDERS !== '1') {
      return res.status(200).json({ ok: true, draft: true, printfulOrderId: order.id });
    }
    await pf(`/orders/${order.id}/confirm`, { method: 'POST' });
    return res.status(200).json({ ok: true, printfulOrderId: order.id });
  } catch (e) {
    console.error('Shop fulfilment error:', e.message);
    await alertOwner(
      'RB shop: order needs attention',
      `Payment ${externalId} was taken but the Printful order failed.\n\nError: ${e.message}\n\n` +
        `Place the order by hand in Printful or refund it in Stripe.`
    );
    // Retry on server or network errors; stop on errors a retry won't fix.
    const retry = !e.status || e.status >= 500 || e.status === 429;
    return res.status(retry ? 500 : 200).json({ error: e.message });
  }
}

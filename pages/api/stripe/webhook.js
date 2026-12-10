import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Stripe signs the raw request body, so Next.js must not parse it.
export const config = {
  api: { bodyParser: false },
};

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

async function notifyOwner(order) {
  if (!process.env.RESEND_API_KEY || !process.env.AD_NOTIFY_EMAIL) {
    console.warn(
      'Ad order email skipped: RESEND_API_KEY or AD_NOTIFY_EMAIL is not set in the environment.'
    );
    return;
  }

  const money = `${(order.amount_total / 100).toFixed(2)} ${String(order.currency).toUpperCase()}`;
  const text = [
    'New advertising payment received.',
    '',
    `Package: ${order.package_name}`,
    `Amount: ${money}`,
    `Business: ${order.business_name}`,
    `Website: ${order.website_url}`,
    `Email: ${order.customer_email}`,
    `Notes: ${order.notes || '(none)'}`,
    '',
    `Stripe session: ${order.stripe_session_id}`,
  ].join('\n');

  try {
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.AD_FROM_EMAIL || 'Ripping Bombs <onboarding@resend.dev>',
        to: process.env.AD_NOTIFY_EMAIL,
        subject: `New ad order: ${order.business_name}`,
        text,
      }),
    });

    if (!resendRes.ok) {
      console.error('Resend rejected the ad order email:', resendRes.status, await resendRes.text());
    } else {
      console.log('Ad order email sent to', process.env.AD_NOTIFY_EMAIL);
    }
  } catch (err) {
    // A failed notification must never make Stripe retry the webhook.
    console.error('Ad order notification email failed:', err);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end('Method not allowed');
  }

  let event;
  try {
    const rawBody = await readRawBody(req);
    event = stripe.webhooks.constructEvent(
      rawBody,
      req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send('Invalid signature');
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;

    if (session.payment_status === 'paid') {
      const meta = session.metadata || {};
      const order = {
        stripe_session_id: session.id,
        stripe_payment_intent:
          typeof session.payment_intent === 'string' ? session.payment_intent : null,
        package_id: meta.packageId || null,
        package_name: meta.packageName || null,
        amount_total: session.amount_total,
        currency: session.currency,
        customer_email: session.customer_details?.email || session.customer_email || null,
        business_name: meta.businessName || null,
        website_url: meta.websiteUrl || null,
        notes: meta.notes || null,
        status: 'paid',
      };

      // Upsert on the session id so a retried webhook never creates duplicates.
      const { error } = await getSupabase()
        .from('ad_orders')
        .upsert(order, { onConflict: 'stripe_session_id' });

      if (error) {
        console.error('Saving ad order failed:', error);
        // Non-2xx makes Stripe retry later.
        return res.status(500).send('Could not save order');
      }

      await notifyOwner(order);
    }
  }

  return res.status(200).json({ received: true });
}

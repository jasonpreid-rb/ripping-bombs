import Stripe from 'stripe';
import { AD_PACKAGES } from '../../../lib/adPackages';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://rippingbombs.com').replace(/\/$/, '');

function clean(value, max) {
  return String(value || '').trim().slice(0, max);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = req.body || {};
  const pkg = AD_PACKAGES.find((p) => p.id === body.packageId);
  if (!pkg) {
    return res.status(400).json({ error: 'Please choose a package.' });
  }

  const businessName = clean(body.businessName, 120);
  const email = clean(body.email, 200);
  let websiteUrl = clean(body.websiteUrl, 300);
  const notes = clean(body.notes, 400);

  if (!businessName) {
    return res.status(400).json({ error: 'Please enter your business or brand name.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (websiteUrl && !/^https?:\/\//i.test(websiteUrl)) {
    websiteUrl = `https://${websiteUrl}`;
  }
  if (!websiteUrl || !isValidUrl(websiteUrl)) {
    return res.status(400).json({ error: 'Please enter the website your ad should link to.' });
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: pkg.currency,
            unit_amount: pkg.amountCents,
            product_data: {
              name: `Ripping Bombs advertising: ${pkg.name}`,
              description: pkg.description,
            },
          },
        },
      ],
      // Stripe allows up to 500 characters per metadata value.
      metadata: {
        packageId: pkg.id,
        packageName: pkg.name,
        businessName,
        websiteUrl,
        notes,
      },
      success_url: `${SITE_URL}/advertise-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE_URL}/advertise?cancelled=1`,
    });

    return res.status(200).json({ url: session.url });
  } catch (err) {
    console.error('Stripe checkout error:', err);
    return res.status(500).json({ error: 'Could not start checkout. Please try again.' });
  }
}

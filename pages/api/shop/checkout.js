import Stripe from 'stripe';
import { getVariant, SHIPPING_AMOUNT } from '../../../lib/printful';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://rippingbombs.com';

// Shipping is limited to the EU for now (Printful fulfils from Europe).
const EU = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
];

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const syncVariantId = Number(req.body?.syncVariantId);
    const quantity = Math.min(5, Math.max(1, parseInt(req.body?.quantity, 10) || 1));
    if (!syncVariantId) return res.status(400).json({ error: 'Missing product option.' });

    // Look the price up on the server so it can't be changed from the browser.
    const v = await getVariant(syncVariantId);
    if (!v.available || !(v.price > 0)) {
      return res.status(400).json({ error: 'This item is not available right now.' });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      // Cards only for now. Remove this line to use whatever is switched on in the Stripe dashboard.
      payment_method_types: ['card'],
      line_items: [
        {
          quantity,
          price_data: {
            currency: v.currency,
            unit_amount: Math.round(v.price * 100),
            product_data: {
              name: `${v.productName} (${v.label})`,
              ...(v.image ? { images: [v.image] } : {}),
            },
          },
        },
      ],
      shipping_address_collection: { allowed_countries: EU },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: { amount: Math.round(SHIPPING_AMOUNT * 100), currency: v.currency },
            display_name: 'Standard shipping (EU)',
          },
        },
      ],
      // The webhook reads these to place the Printful order.
      metadata: { shop: 'rb', sync_variant_id: String(v.id), quantity: String(quantity) },
      success_url: `${SITE}/shop/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE}/shop`,
    });

    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.error('Shop checkout error:', e.message);
    // Set SHOP_DEBUG=1 in Vercel to see the real reason on the page while testing. Remove it afterwards.
    return res.status(500).json({
      error: 'Checkout could not start. Please try again.',
      ...(process.env.SHOP_DEBUG === '1' ? { detail: e.message } : {}),
    });
  }
}

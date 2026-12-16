import Stripe from 'stripe';
import { getVariant, getShippingRate } from '../../../lib/printful';
import { isShipCountry, SHIP_COUNTRIES } from '../../../lib/shipCountries';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://rippingbombs.com';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const syncVariantId = Number(req.body?.syncVariantId);
    const quantity = Math.min(5, Math.max(1, parseInt(req.body?.quantity, 10) || 1));
    const country = String(req.body?.country || '').toUpperCase();
    if (!syncVariantId) return res.status(400).json({ error: 'Missing product option.' });
    if (!isShipCountry(country)) return res.status(400).json({ error: 'Please choose a country to ship to.' });

    // Look the price up on the server so it can't be changed from the browser.
    const v = await getVariant(syncVariantId);
    if (!v.available || !(v.price > 0)) {
      return res.status(400).json({ error: 'This item is not available right now.' });
    }

    // Shipping is quoted by Printful for the chosen country, so customers pay what it really costs.
    let ship;
    try {
      ship = await getShippingRate({ catalogVariantId: v.catalogVariantId, quantity, country, currency: v.currency });
    } catch (e) {
      console.error('Shop shipping quote error:', e.message);
      return res.status(400).json({
        error: "We can't quote shipping to that country right now.",
        ...(process.env.SHOP_DEBUG === '1' ? { detail: e.message } : {}),
      });
    }

    const countryName = (SHIP_COUNTRIES.find(([c]) => c === country) || [])[1] || country;

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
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
      shipping_address_collection: { allowed_countries: [country] },
      custom_text: {
        shipping_address: {
          message: `Shipping to ${countryName}. To ship somewhere else, go back to the shop and choose a different country.`,
        },
      },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: { amount: Math.round(ship.amount * 100), currency: v.currency },
            display_name: 'Standard shipping',
          },
        },
      ],
      // The webhook reads these to place the Printful order.
      metadata: { shop: 'rb', sync_variant_id: String(v.id), quantity: String(quantity), country },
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

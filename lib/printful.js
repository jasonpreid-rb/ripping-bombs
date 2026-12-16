// Printful helper for the RB merch store (server-side only; never import this in client code).
import { extraImagesFor, colourImagesFor } from './merchImages';

const BASE = 'https://api.printful.com';

// The shop sells in this currency. Retail prices set in Printful are treated as amounts in it.
export const SHOP_CURRENCY = 'USD';

export async function pf(path, options = {}) {
  const headers = {
    Authorization: `Bearer ${process.env.PRINTFUL_API_TOKEN}`,
    'Content-Type': 'application/json',
  };
  if (process.env.PRINTFUL_STORE_ID) headers['X-PF-Store-Id'] = process.env.PRINTFUL_STORE_ID;

  const res = await fetch(`${BASE}${path}`, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = json?.error?.message || (typeof json?.result === 'string' ? json.result : '') || 'request failed';
    const err = new Error(`Printful ${res.status}: ${detail}`);
    err.status = res.status;
    throw err;
  }
  return json.result;
}

function isAvailable(v) {
  return !['discontinued', 'out_of_stock'].includes(v.availability_status);
}

// Every mockup Printful returns for this variant (front, back and so on), without duplicates.
function variantImages(v) {
  const urls = (v.files || [])
    .filter((f) => f.type === 'preview' || f.type === 'mockup')
    .map((f) => f.preview_url)
    .filter(Boolean);
  if (urls.length === 0 && v.product?.image) urls.push(v.product.image);
  return [...new Set(urls)];
}

function shapeProduct(detail) {
  const sp = detail.sync_product;
  // Every published colour and size is kept. Unavailable ones are flagged so the page can grey them out.
  const variants = (detail.sync_variants || [])
    .filter((v) => !v.is_ignored && parseFloat(v.retail_price) > 0)
    .map((v) => ({
      id: v.id,
      color: v.color || '',
      size: v.size || '',
      label: [v.color, v.size].filter(Boolean).join(' / ') || v.name,
      price: parseFloat(v.retail_price),
      currency: SHOP_CURRENCY,
      available: isAvailable(v),
      images: [...new Set([...variantImages(v), ...colourImagesFor(sp.name, v.color)])],
    }));
  // Temporary diagnostics: set PRINTFUL_DEBUG=1 in .env.local, run `next dev` and open /shop.
  if (process.env.PRINTFUL_DEBUG === '1') {
    const seen = new Set();
    for (const v of detail.sync_variants || []) {
      if (seen.has(v.color)) continue;
      seen.add(v.color);
      console.log('[merch debug]', JSON.stringify(sp.name), '|', JSON.stringify(v.color), '| Printful file types:', (v.files || []).map((f) => f.type).join(', '), '| colour extras:', colourImagesFor(sp.name, v.color).length, '| product-wide extras:', extraImagesFor(sp.name).length);
    }
  }
  return { id: sp.id, name: sp.name, image: sp.thumbnail_url || null, extraImages: extraImagesFor(sp.name), variants };
}

// All published products in the store, with their variants and your retail prices.
export async function getShopProducts() {
  const list = await pf('/store/products?limit=100');
  const detailed = await Promise.all(list.map((p) => pf(`/store/products/${p.id}`)));
  return detailed.map(shapeProduct).filter((p) => p.variants.length > 0);
}

// One variant, looked up fresh so checkout never trusts a price sent from the browser.
export async function getVariant(syncVariantId) {
  const r = await pf(`/store/variants/${syncVariantId}`);
  // Printful may return the variant on its own or wrapped as { sync_variant, sync_product }.
  const v = r?.sync_variant || r;
  if (!v || !v.id) throw new Error(`Printful returned no variant for id ${syncVariantId}`);

  // Product name and image come from the product itself, with the variant name as a fallback.
  let productName = r?.sync_product?.name || '';
  let image = r?.sync_product?.thumbnail_url || null;
  const productId = v.sync_product_id || r?.sync_product?.id;
  if ((!productName || !image) && productId) {
    try {
      const p = await pf(`/store/products/${productId}`);
      productName = productName || p?.sync_product?.name || '';
      image = image || p?.sync_product?.thumbnail_url || null;
    } catch (e) {
      console.error('Merch: could not load product for variant', syncVariantId, e.message);
    }
  }

  return {
    id: v.id,
    catalogVariantId: v.variant_id,
    productName: productName || v.name,
    label: [v.color, v.size].filter(Boolean).join(' / ') || v.name,
    image,
    price: parseFloat(v.retail_price),
    currency: SHOP_CURRENCY.toLowerCase(),
    available: isAvailable(v) && !v.is_ignored,
  };
}

// Printful quotes shipping per country. For these countries it wants a state, so a representative one
// is used for the quote only; the customer's real address is collected by Stripe afterwards.
const RATE_STATE = { US: 'NY', CA: 'ON', AU: 'NSW' };

export async function getShippingRate({ catalogVariantId, quantity, country, currency }) {
  const recipient = { country_code: country, ...(RATE_STATE[country] ? { state_code: RATE_STATE[country] } : {}) };
  const rates = await pf('/shipping/rates', {
    method: 'POST',
    body: JSON.stringify({
      recipient,
      items: [{ variant_id: catalogVariantId, quantity }],
      currency: String(currency).toUpperCase(),
    }),
  });
  const usable = (rates || []).filter((r) => parseFloat(r.rate) >= 0);
  if (usable.length === 0) throw new Error(`No shipping rate returned for ${country}`);
  const pick = usable.find((r) => r.id === 'STANDARD') || usable.sort((a, b) => parseFloat(a.rate) - parseFloat(b.rate))[0];
  return { amount: parseFloat(pick.rate) };
}

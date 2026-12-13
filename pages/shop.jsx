import Head from 'next/head';
import { useState } from 'react';
import { ORG, MUT, TXT, BG2, BDR, SANS, R_CARD, R_BTN, WRAP, H2, LEAD, SECTION_TOP, btnPrimary } from '../lib/constants';
import { getShopProducts, SHIPPING_AMOUNT } from '../lib/printful';

export async function getStaticProps() {
  try {
    const products = await getShopProducts();
    return { props: { products, shipping: SHIPPING_AMOUNT }, revalidate: 300 };
  } catch (e) {
    console.error('Shop: could not load Printful products:', e.message);
    return { props: { products: [], shipping: SHIPPING_AMOUNT }, revalidate: 30 };
  }
}

function money(amount, currency) {
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(amount);
}

const selectStyle = {
  fontFamily: SANS, fontSize: 15, color: TXT, background: 'transparent',
  border: `1px solid ${BDR}`, borderRadius: R_BTN, padding: '10px 12px', width: '100%',
};
const fieldStyle = { display: 'flex', flexDirection: 'column', gap: 4, fontFamily: SANS, fontSize: 13, color: MUT };

function ProductCard({ product }) {
  const [variantId, setVariantId] = useState(product.variants[0].id);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const variant = product.variants.find((v) => v.id === variantId) || product.variants[0];

  async function buy() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/shop/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncVariantId: variant.id, quantity: qty }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Checkout could not start.');
      window.location.href = data.url;
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: R_CARD, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {product.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.image} alt={product.name} style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: R_CARD - 4, display: 'block' }} />
      )}
      <div>
        <div style={{ fontFamily: SANS, fontSize: 18, fontWeight: 700, color: TXT }}>{product.name}</div>
        <div style={{ fontFamily: SANS, fontSize: 16, fontWeight: 600, color: ORG, marginTop: 4 }}>{money(variant.price, variant.currency)}</div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        {product.variants.length > 1 && (
          <label style={{ ...fieldStyle, flex: 1 }}>
            Option
            <select style={selectStyle} value={variantId} onChange={(e) => setVariantId(Number(e.target.value))}>
              {product.variants.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
          </label>
        )}
        <label style={{ ...fieldStyle, flex: '0 0 80px' }}>
          Qty
          <select style={selectStyle} value={qty} onChange={(e) => setQty(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>

      <button onClick={buy} disabled={busy} style={{ ...btnPrimary, width: '100%', justifyContent: 'center', opacity: busy ? 0.6 : 1, cursor: busy ? 'default' : 'pointer' }}>
        {busy ? 'Opening checkout…' : 'Buy now'}
      </button>
      {error && <div role="alert" style={{ fontFamily: SANS, fontSize: 14, color: '#ff8aa8' }}>{error}</div>}
    </div>
  );
}

export default function Shop({ products, shipping }) {
  return (
    <>
      <Head>
        <title>Ripping Bombs shop</title>
        <meta name="description" content="Ripping Bombs caps, tees and more, made to order and shipped across the EU." />
        <link rel="canonical" href="https://www.rippingbombs.com/shop" />
      </Head>
      <div style={{ padding: `${SECTION_TOP} 0 64px` }}>
        <div style={WRAP}>
          <div style={{ marginBottom: 28 }}>
            <h1 style={H2}>Ripping Bombs shop</h1>
            <p style={LEAD}>
              Made to order and shipped across the EU. Prices include VAT. Shipping is a flat {money(shipping, 'EUR')} per order.
            </p>
          </div>

          {products.length === 0 ? (
            <p style={LEAD}>New items are on the way. Check back soon.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,260px),1fr))', gap: 16 }}>
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

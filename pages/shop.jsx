import Head from 'next/head';
import { useState } from 'react';
import Layout from '../components/Layout';
import { getShopProducts, SHIPPING_AMOUNT } from '../lib/printful';

export async function getStaticProps() {
  let products = [];
  try {
    products = await getShopProducts();
  } catch (e) {
    console.error('Shop: could not load Printful products:', e.message);
    return { props: { products: [], shipping: SHIPPING_AMOUNT }, revalidate: 30 };
  }
  return { props: { products, shipping: SHIPPING_AMOUNT }, revalidate: 300 };
}

function money(amount, currency) {
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(amount);
}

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
    <div className="card">
      {product.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.image} alt={product.name} className="photo" />
      )}
      <h2 className="name">{product.name}</h2>
      <p className="price">{money(variant.price, variant.currency)}</p>

      <div className="row">
        {product.variants.length > 1 && (
          <label className="field">
            <span>Option</span>
            <select value={variantId} onChange={(e) => setVariantId(Number(e.target.value))}>
              {product.variants.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
          </label>
        )}
        <label className="field small">
          <span>Qty</span>
          <select value={qty} onChange={(e) => setQty(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>

      <button className="buy" onClick={buy} disabled={busy}>
        {busy ? 'Opening checkout…' : 'Buy now'}
      </button>
      {error && <p className="error" role="alert">{error}</p>}

      <style jsx>{`
        .card { background: #151515; border: 1px solid #2a2a2a; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
        .photo { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; border-radius: 8px; background: #0a0a0a; }
        .name { margin: 0; font-family: 'Bebas Neue', sans-serif; font-size: 28px; letter-spacing: 1px; color: #fff; }
        .price { margin: 0; font-size: 18px; color: #FF0090; font-weight: 600; }
        .row { display: flex; gap: 10px; }
        .field { display: flex; flex-direction: column; gap: 4px; flex: 1; font-size: 13px; color: #b5b5b5; }
        .field.small { flex: 0 0 72px; }
        select { background: #0a0a0a; color: #fff; border: 1px solid #333; border-radius: 6px; padding: 10px; font-size: 15px; }
        .buy { background: #FF0090; color: #000; border: 0; border-radius: 8px; padding: 14px; font-size: 16px; font-weight: 700; cursor: pointer; }
        .buy:disabled { opacity: 0.6; cursor: default; }
        .buy:focus-visible, select:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        .error { margin: 0; color: #ff8aa8; font-size: 14px; }
      `}</style>
    </div>
  );
}

export default function Shop({ products, shipping }) {
  return (
    <Layout>
      <Head>
        <title>Ripping Bombs shop</title>
        <meta name="description" content="Ripping Bombs caps, tees and more, made to order and shipped across the EU." />
      </Head>
      <main className="wrap">
        <h1 className="title">Ripping Bombs shop</h1>
        <p className="lead">
          Made to order and shipped across the EU. Prices include VAT. Shipping is a flat {money(shipping, 'EUR')} per order.
        </p>

        {products.length === 0 ? (
          <p className="lead">New items are on the way. Check back soon.</p>
        ) : (
          <div className="grid">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </main>
      <style jsx>{`
        .wrap { max-width: 1100px; margin: 0 auto; padding: 32px 16px 64px; }
        .title { margin: 0 0 8px; font-family: 'Bebas Neue', sans-serif; font-size: 56px; letter-spacing: 1px; color: #FF0090; }
        .lead { margin: 0 0 28px; color: #b5b5b5; font-size: 16px; max-width: 60ch; line-height: 1.5; }
        .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 20px; }
      `}</style>
    </Layout>
  );
}

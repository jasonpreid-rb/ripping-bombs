import Head from 'next/head';
import Link from 'next/link';
import { useState } from 'react';
import { MUT, TXT, BDR, BG2, SANS, R_CARD, R_BTN, WRAP, H2, LEAD, SECTION_TOP, btnPrimary } from '../lib/constants';
import { getShopProducts } from '../lib/printful';
import { SHIP_COUNTRIES, DEFAULT_COUNTRY } from '../lib/shipCountries';

export async function getStaticProps() {
  try {
    const products = await getShopProducts();
    return { props: { products }, revalidate: 300 };
  } catch (e) {
    console.error('Merch: could not load Printful products:', e.message);
    return { props: { products: [] }, revalidate: 30 };
  }
}

function money(amount, currency) {
  const formatted = new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  return `${formatted} ${currency}`;
}

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];
function sizeRank(s) {
  const i = SIZE_ORDER.indexOf(String(s).toUpperCase());
  return i === -1 ? 99 : i;
}

function Icon({ name }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'lock') return <svg {...common}><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>;
  if (name === 'box') return <svg {...common}><path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4 9-4V7" /><path d="M12 11v10" /></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
}

const OPTION_STYLE = { background: '#1a1a1a', color: '#f5f5f5' };

const COUNTRIES = [...SHIP_COUNTRIES].sort((a, b) => a[1].localeCompare(b[1]));

function TrustStrip() {
  const items = [
    { icon: 'lock', title: 'Secure checkout', body: 'Payments are handled by Stripe. We never see your card details.' },
    { icon: 'box', title: 'Made to order', body: 'Each item is produced for you after you order, then shipped internationally.' },
    { icon: 'clock', title: 'Clear pricing', body: 'Prices are shown in US dollars. Shipping is worked out for your country. Import duties and taxes may apply on delivery.' },
  ];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,240px),1fr))', gap: 16, padding: '20px 0', margin: '0 0 36px', borderTop: `1px solid ${BDR}`, borderBottom: `1px solid ${BDR}` }}>
      {items.map((it) => (
        <div key={it.title} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', color: MUT }}>
          <span style={{ color: TXT, flexShrink: 0, marginTop: 2 }}><Icon name={it.icon} /></span>
          <div>
            <div style={{ fontFamily: SANS, fontSize: 14, fontWeight: 700, color: TXT }}>{it.title}</div>
            <div style={{ fontFamily: SANS, fontSize: 13, lineHeight: 1.5, marginTop: 2 }}>{it.body}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ProductCard({ product, country, onNeedCountry }) {
  const colors = [...new Set(product.variants.map((v) => v.color))];
  const [color, setColor] = useState(colors[0]);
  const [size, setSize] = useState(null);
  const [imgIndex, setImgIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const inColor = product.variants.filter((v) => v.color === color);
  const sizes = [...inColor].sort((a, b) => sizeRank(a.size) - sizeRank(b.size));
  const hasSizes = sizes.some((v) => v.size);
  const selected = hasSizes ? sizes.find((v) => v.size === size && v.available) : sizes.find((v) => v.available);
  const shown = selected || inColor[0];
  const gallery = [...new Set([...(shown?.images || []), ...(product.extraImages || [])])].filter(Boolean);
  if (gallery.length === 0 && product.image) gallery.push(product.image);
  const image = gallery[Math.min(imgIndex, gallery.length - 1)];

  function pickColor(c) {
    setColor(c);
    setImgIndex(0);
    setError('');
    setSize((prev) => (product.variants.some((v) => v.color === c && v.size === prev && v.available) ? prev : null));
  }

  async function buy() {
    if (!selected) {
      setError(hasSizes ? 'Select a size first.' : 'This item is not available right now.');
      return;
    }
    if (!country) {
      onNeedCountry();
      setError('Choose where we are shipping to first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/shop/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ syncVariantId: selected.id, quantity: qty, country }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.detail ? `${data.error} (${data.detail})` : data.error || 'Checkout could not start.');
      window.location.href = data.url;
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  const label = { fontFamily: SANS, fontSize: 12, fontWeight: 600, color: MUT, width: 44, flexShrink: 0 };
  const row = { display: 'flex', alignItems: 'center', gap: 10 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ background: '#f2f2f2', borderRadius: R_CARD, overflow: 'hidden', aspectRatio: '1 / 1' }}>
          {image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt={`${product.name}${color ? `, ${color}` : ''}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          )}
        </div>
        {gallery.length > 1 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {gallery.map((src, i) => {
              const on = i === Math.min(imgIndex, gallery.length - 1);
              return (
                <button key={src} type="button" onClick={() => setImgIndex(i)} aria-label={`Show photo ${i + 1} of ${gallery.length}`} aria-pressed={on}
                  style={{ width: 40, height: 40, padding: 0, borderRadius: R_BTN, overflow: 'hidden', background: '#f2f2f2', cursor: 'pointer', border: on ? `2px solid ${TXT}` : `1px solid ${BDR}` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: SANS, fontSize: 15, fontWeight: 700, color: TXT }}>{product.name}</div>
          {color && <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, marginTop: 1 }}>{color}</div>}
        </div>
        <div style={{ fontFamily: SANS, fontSize: 15, fontWeight: 600, color: TXT, textAlign: 'right', whiteSpace: 'nowrap', flexShrink: 0 }}>{money(shown.price, shown.currency)}</div>
      </div>

      {colors.length > 1 && (
        <div style={row}>
          <div style={label}>Colour</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {colors.map((c) => {
              const swatch = product.variants.find((v) => v.color === c)?.images?.[0] || product.image;
              const on = c === color;
              return (
                <button key={c} type="button" onClick={() => pickColor(c)} aria-label={c} aria-pressed={on} title={c}
                  style={{ width: 36, height: 36, padding: 0, borderRadius: R_BTN, overflow: 'hidden', background: '#f2f2f2', cursor: 'pointer', border: on ? `2px solid ${TXT}` : `1px solid ${BDR}` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {swatch ? <img src={swatch} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : c}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {hasSizes && (
        <div style={row}>
          <div style={label}>Size</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {sizes.map((v) => {
              const on = v.size === size;
              return (
                <button key={v.id} type="button" disabled={!v.available} aria-pressed={on} onClick={() => { setSize(v.size); setError(''); }}
                  style={{ fontFamily: SANS, fontSize: 13, fontWeight: 600, color: v.available ? TXT : MUT, background: 'transparent', padding: '6px 12px', minWidth: 40, whiteSpace: 'nowrap', borderRadius: R_BTN,
                    border: on ? `2px solid ${TXT}` : `1px solid ${BDR}`, cursor: v.available ? 'pointer' : 'not-allowed', opacity: v.available ? 1 : 0.45, textDecoration: v.available ? 'none' : 'line-through' }}>
                  {v.size}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
          <select aria-label="Quantity" value={qty} onChange={(e) => setQty(Number(e.target.value))}
            style={{ fontFamily: SANS, fontSize: 14, color: TXT, background: 'transparent', border: `1px solid ${BDR}`, borderRadius: R_BTN, padding: '0 8px', flex: '0 0 60px', colorScheme: 'dark' }}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n} style={OPTION_STYLE}>{n}</option>)}
          </select>
          <button onClick={buy} disabled={busy} style={{ ...btnPrimary, flex: 1, justifyContent: 'center', padding: '9px 16px', fontSize: 14, opacity: busy ? 0.6 : 1, cursor: busy ? 'default' : 'pointer' }}>
            {busy ? 'Opening checkout…' : 'Buy now'}
          </button>
        </div>
        {error && <div role="alert" style={{ fontFamily: SANS, fontSize: 13, color: '#ff8aa8' }}>{error}</div>}
      </div>
    </div>
  );
}

export default function Merch({ products }) {
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [countryMissing, setCountryMissing] = useState(false);
  function needCountry() {
    setCountryMissing(true);
    const el = document.getElementById('ship-country');
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus(); }
  }
  return (
    <>
      <Head>
        <title>Ripping Bombs Merch | Caps, Tees and Gear</title>
        <meta name="description" content="Official Ripping Bombs merch. Caps, tees and more from Ripping Bombs." />
        <link rel="canonical" href="https://www.rippingbombs.com/shop" />
      </Head>
      <div style={{ position: 'relative', overflow: 'hidden', padding: `${SECTION_TOP} 0 110px` }}>
        <div style={{ position: 'absolute', top: 0, left: '50%', width: '100vw', height: '100%', transform: 'translateX(-50%)', zIndex: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/shop-BG.png" alt="" aria-hidden="true"
            style={{ position: 'absolute', top: '50%', left: '50%', width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 35%', transform: 'translate(-50%,-50%) scale(1.08)', filter: 'blur(4px) brightness(0.7)' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(8,8,12,0.3)' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: '20%', background: `linear-gradient(180deg, rgba(8,8,12,0) 0%, ${BG2} 100%)` }} />
        </div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={WRAP}>
            <h1 style={{ ...H2, textShadow: '0 2px 24px rgba(0,0,0,0.55)' }}>Ripping Bombs Merch</h1>
            <p style={LEAD}>Official Ripping Bombs gear, shipped internationally.</p>
          </div>
        </div>
      </div>

      <div style={{ background: BG2, padding: '0 0 64px' }}>
        <div style={WRAP}>
          <TrustStrip />

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '0 0 28px' }}>
            <label htmlFor="ship-country" style={{ fontFamily: SANS, fontSize: 14, fontWeight: 600, color: TXT }}>Shipping to</label>
            <select id="ship-country" value={country} aria-invalid={countryMissing && !country} onChange={(e) => { setCountry(e.target.value); setCountryMissing(false); }}
              style={{ fontFamily: SANS, fontSize: 15, color: TXT, background: 'transparent', border: `1px solid ${countryMissing && !country ? '#ff8aa8' : BDR}`, borderRadius: R_BTN, padding: '10px 12px', colorScheme: 'dark' }}>
              <option value="" disabled style={OPTION_STYLE}>Select your country</option>
              {COUNTRIES.map(([code, name]) => <option key={code} value={code} style={OPTION_STYLE}>{name}</option>)}
            </select>
            <span style={{ fontFamily: SANS, fontSize: 13, color: MUT }}>Choose your country before you buy. Shipping for it is shown at checkout.</span>
          </div>

          <p style={{ fontFamily: SANS, fontSize: 13, lineHeight: 1.5, color: MUT, margin: '0 0 28px' }}>
            Made to order: no returns or exchanges for size or change of mind. Damaged or misprinted items are replaced or refunded within 30 days.{' '}
            <Link href="/shop-policies" style={{ color: TXT }}>Shop terms and policies</Link>
          </p>

          {products.length === 0 ? (
            <p style={LEAD}>New items are on the way. Check back soon.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,280px),1fr))', gap: '32px 20px' }}>
              {products.map((p) => <ProductCard key={p.id} product={p} country={country} onNeedCountry={needCountry} />)}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

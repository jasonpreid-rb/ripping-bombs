import Head from 'next/head';
import { useState } from 'react';
import { useRouter } from 'next/router';
import { AD_PACKAGES, formatPrice } from '../lib/adPackages';

const ORG = '#FF0090';

export default function Advertise() {
  const router = useRouter();
  const [packageId, setPackageId] = useState(AD_PACKAGES[0].id);
  const [form, setForm] = useState({ businessName: '', websiteUrl: '', email: '', notes: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selected = AD_PACKAGES.find((p) => p.id === packageId) || AD_PACKAGES[0];
  const cancelled = router.query.cancelled === '1';

  function update(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/stripe/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId, ...form }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Something went wrong. Please try again.');
      }
      window.location.href = data.url;
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <>
      <Head>
        <title>Advertise on Ripping Bombs | Golf long drive leaderboards</title>
        <meta
          name="description"
          content="Put your brand on the Ripping Bombs homepage. Choose a banner package and pay securely by card with Stripe."
        />
        <link rel="canonical" href="https://rippingbombs.com/advertise" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;600&display=swap"
          rel="stylesheet"
        />
      </Head>

      <main className="wrap">
        <h1>Advertise on Ripping Bombs</h1>
        <p className="lead">
          Get your logo and link on the homepage that long drive golfers and simulator venues visit.
          Pick a package, pay by card, and I will contact you within two working days to collect your
          logo.
        </p>

        {cancelled && <p className="notice">Payment cancelled. You have not been charged.</p>}

        <form onSubmit={handleSubmit}>
          <fieldset>
            <legend>Package</legend>
            {AD_PACKAGES.map((p) => (
              <label key={p.id} className={`pkg ${p.id === packageId ? 'on' : ''}`}>
                <input
                  type="radio"
                  name="package"
                  value={p.id}
                  checked={p.id === packageId}
                  onChange={() => setPackageId(p.id)}
                />
                <span className="pkgText">
                  <span className="pkgName">{p.name}</span>
                  <span className="pkgDesc">{p.description}</span>
                </span>
                <span className="pkgPrice">{formatPrice(p.amountCents, p.currency)}</span>
              </label>
            ))}
          </fieldset>

          <div className="field">
            <label htmlFor="businessName">Business or brand name</label>
            <input
              id="businessName"
              type="text"
              required
              maxLength={120}
              value={form.businessName}
              onChange={update('businessName')}
            />
          </div>

          <div className="field">
            <label htmlFor="websiteUrl">Where should your ad link to?</label>
            <input
              id="websiteUrl"
              type="text"
              inputMode="url"
              required
              placeholder="yourbrand.com"
              value={form.websiteUrl}
              onChange={update('websiteUrl')}
            />
          </div>

          <div className="field">
            <label htmlFor="email">Email for your receipt and follow-up</label>
            <input
              id="email"
              type="email"
              required
              value={form.email}
              onChange={update('email')}
            />
          </div>

          <div className="field">
            <label htmlFor="notes">Anything else I should know? (optional)</label>
            <textarea
              id="notes"
              rows={3}
              maxLength={400}
              value={form.notes}
              onChange={update('notes')}
            />
          </div>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading}>
            {loading
              ? 'Opening secure checkout...'
              : `Pay ${formatPrice(selected.amountCents, selected.currency)} with Stripe`}
          </button>
          <p className="fine">
            Payments are processed by Stripe. Card details never touch this site.
          </p>
        </form>
      </main>

      <style jsx>{`
        .wrap {
          max-width: 680px;
          margin: 0 auto;
          padding: 64px 24px 96px;
          color: #f2f2f2;
          font-family: Inter, system-ui, sans-serif;
          line-height: 1.6;
        }
        h1 {
          font-family: 'Bebas Neue', Impact, sans-serif;
          font-size: clamp(48px, 9vw, 84px);
          line-height: 0.95;
          letter-spacing: 0.02em;
          margin: 0 0 20px;
        }
        .lead {
          color: #bdbdbd;
          max-width: 56ch;
          margin: 0 0 40px;
        }
        .notice {
          border-left: 3px solid ${ORG};
          padding: 8px 14px;
          margin: 0 0 32px;
          background: rgba(255, 0, 144, 0.08);
        }
        fieldset {
          border: 0;
          padding: 0;
          margin: 0 0 32px;
        }
        legend {
          font-weight: 600;
          margin-bottom: 12px;
          padding: 0;
        }
        .pkg {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          padding: 16px;
          margin-bottom: 10px;
          border: 1px solid #333;
          border-radius: 6px;
          cursor: pointer;
        }
        .pkg.on {
          border-color: ${ORG};
          background: rgba(255, 0, 144, 0.07);
        }
        .pkg input {
          margin-top: 5px;
          accent-color: ${ORG};
        }
        .pkg:focus-within {
          outline: 2px solid ${ORG};
          outline-offset: 2px;
        }
        .pkgText {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .pkgName {
          font-weight: 600;
        }
        .pkgDesc {
          color: #a8a8a8;
          font-size: 14px;
        }
        .pkgPrice {
          font-family: 'Bebas Neue', Impact, sans-serif;
          font-size: 30px;
          line-height: 1;
          letter-spacing: 0.02em;
        }
        .field {
          margin-bottom: 20px;
        }
        .field label {
          display: block;
          font-weight: 600;
          margin-bottom: 6px;
        }
        .field input,
        .field textarea {
          width: 100%;
          box-sizing: border-box;
          padding: 12px 14px;
          font: inherit;
          color: #fff;
          background: #161616;
          border: 1px solid #333;
          border-radius: 6px;
        }
        .field input:focus,
        .field textarea:focus {
          outline: 2px solid ${ORG};
          outline-offset: 1px;
          border-color: ${ORG};
        }
        .error {
          color: #ff8fc8;
          margin: 0 0 16px;
        }
        button {
          width: 100%;
          padding: 16px;
          font-family: 'Bebas Neue', Impact, sans-serif;
          font-size: 26px;
          letter-spacing: 0.04em;
          color: #fff;
          background: ${ORG};
          border: 0;
          border-radius: 6px;
          cursor: pointer;
        }
        button:hover:not(:disabled) {
          filter: brightness(1.1);
        }
        button:focus-visible {
          outline: 2px solid #fff;
          outline-offset: 3px;
        }
        button:disabled {
          opacity: 0.6;
          cursor: wait;
        }
        .fine {
          color: #8a8a8a;
          font-size: 13px;
          margin: 12px 0 0;
          text-align: center;
        }
      `}</style>
    </>
  );
}

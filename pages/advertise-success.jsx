import Head from 'next/head';
import Link from 'next/link';

const ORG = '#FF0090';

export default function AdvertiseSuccess() {
  return (
    <>
      <Head>
        <title>Payment received | Ripping Bombs</title>
        <meta name="robots" content="noindex, nofollow" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;600&display=swap"
          rel="stylesheet"
        />
      </Head>

      <main className="wrap">
        <h1>Payment received</h1>
        <p>
          Thank you. Stripe has emailed you a receipt. I will reply within two working days to collect
          your logo and confirm your start date.
        </p>
        <p className="small">
          Questions in the meantime? Reply to the receipt email or contact me through the site.
        </p>
        <Link href="/" className="home">
          Back to Ripping Bombs
        </Link>
      </main>

      <style jsx>{`
        .wrap {
          max-width: 560px;
          margin: 0 auto;
          padding: 96px 24px;
          color: #f2f2f2;
          font-family: Inter, system-ui, sans-serif;
          line-height: 1.6;
        }
        h1 {
          font-family: 'Bebas Neue', Impact, sans-serif;
          font-size: 64px;
          line-height: 1;
          letter-spacing: 0.02em;
          margin: 0 0 24px;
          color: ${ORG};
        }
        p {
          margin: 0 0 16px;
        }
        .small {
          color: #9a9a9a;
          font-size: 14px;
        }
        .wrap :global(.home) {
          display: inline-block;
          margin-top: 16px;
          color: #fff;
          border-bottom: 2px solid ${ORG};
          text-decoration: none;
          padding-bottom: 2px;
        }
      `}</style>
    </>
  );
}

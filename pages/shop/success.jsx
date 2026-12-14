import Head from 'next/head';
import Link from 'next/link';
import { WRAP, H2, LEAD, SECTION_TOP, textLink } from '../../lib/constants';

export default function ShopSuccess() {
  return (
    <>
      <Head>
        <title>Order confirmed | Ripping Bombs</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div style={{ padding: `${SECTION_TOP} 0 64px` }}>
        <div style={{ ...WRAP, maxWidth: 640, textAlign: 'center' }}>
          <h1 style={H2}>Order confirmed</h1>
          <p style={LEAD}>
            Thanks for the support. Stripe has emailed your receipt. Your order is made on demand, so it usually
            takes a few days to produce before it ships.
          </p>
          <Link href="/shop" style={textLink}>Back to Ripping Bombs Merch</Link>
        </div>
      </div>
    </>
  );
}

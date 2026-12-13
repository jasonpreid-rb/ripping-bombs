import Head from 'next/head';
import Link from 'next/link';
import Layout from '../../components/Layout';

export default function ShopSuccess() {
  return (
    <Layout>
      <Head>
        <title>Order confirmed | Ripping Bombs</title>
        <meta name="robots" content="noindex" />
      </Head>
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '64px 16px', textAlign: 'center' }}>
        <h1 style={{ margin: '0 0 12px', fontFamily: "'Bebas Neue', sans-serif", fontSize: 56, letterSpacing: 1, color: '#FF0090' }}>
          Order confirmed
        </h1>
        <p style={{ margin: '0 0 24px', color: '#b5b5b5', fontSize: 17, lineHeight: 1.5 }}>
          Thanks for the support. Stripe has emailed your receipt. Your order is made on demand, so it usually
          takes a few days to produce before it ships.
        </p>
        <Link href="/shop" style={{ color: '#FF0090', fontWeight: 600 }}>Back to the shop</Link>
      </main>
    </Layout>
  );
}

import Head from 'next/head';

const LAST_UPDATED = 'December 16, 2026';

export default function ShopPolicies() {
  return (
    <>
      <Head>
        <title>Shop Terms and Policies | Ripping Bombs</title>
        <meta
          name="description"
          content="Ripping Bombs shop terms, shipping information and returns policy for made-to-order merchandise."
        />
        <link key="canonical" rel="canonical" href="https://www.rippingbombs.com/shop-policies" />
      </Head>

      <main style={{ maxWidth: '760px', margin: '0 auto', padding: '48px 20px', lineHeight: 1.6 }}>
        <h1 style={{ fontSize: '2rem', marginBottom: '8px' }}>Shop Terms and Policies</h1>
        <p style={{ color: '#666', marginBottom: '32px' }}>Last updated: {LAST_UPDATED}</p>

        <p>
          These terms cover merchandise bought from the Ripping Bombs shop at rippingbombs.com/shop.
          By placing an order you agree to them. Questions about an order? Email{' '}
          <a href="mailto:team@rippingbombs.com">team@rippingbombs.com</a>.
        </p>

        <h2>1. Who You Are Buying From</h2>
        <p>
          Shop items are sold by Ripping Bombs (rippingbombs.com). Every item is made to order and
          produced and shipped for us by our print-on-demand partner, Printful.
        </p>

        <h2>2. Prices and Payment</h2>
        <ul>
          <li>Prices are shown in US dollars (USD).</li>
          <li>Shipping is worked out for your country and shown at checkout before you pay.</li>
          <li>The total shown at checkout is what we charge. Your country may also charge customs duties or import taxes when the parcel arrives. These are not included and are paid by you.</li>
          <li>Payments are processed by Stripe. We never see or store your full card details.</li>
          <li>Stripe emails a receipt when your payment succeeds.</li>
        </ul>

        <h2>3. Your Order</h2>
        <p>
          Your order is accepted when your payment succeeds and you receive your receipt. Because
          each item is made to order, production begins soon after payment. An order can only be
          changed or cancelled before production starts, so email us as soon as possible if you need
          to change something. Once production has started we cannot cancel it.
        </p>
        <p>
          Please check your size, colour and shipping address carefully before you pay.
        </p>

        <h2>4. Shipping</h2>
        <ul>
          <li>We currently ship to the United States, Canada and Australia.</li>
          <li>Delivery time is production time plus shipping time. Production usually takes a few business days, and shipping time depends on where you are. Any delivery dates we or the carrier give are estimates, not guarantees.</li>
          <li>Tracking is provided when the carrier makes it available.</li>
          <li>You are responsible for giving a correct and complete shipping address. If an order is returned to the fulfilment centre because of an incorrect or incomplete address, we may ask you to pay for a reshipment.</li>
          <li>Customs duties and import taxes, where they apply, are the buyer's responsibility.</li>
        </ul>

        <h2>5. Returns, Exchanges and Refunds</h2>
        <p>
          Because every item is made to order for you, we cannot accept returns or exchanges if you
          chose the wrong size or colour, or if you change your mind after ordering.
        </p>
        <p>
          We will always put things right if something is wrong with the item itself. That means:
        </p>
        <ul>
          <li>the item arrived damaged or defective,</li>
          <li>the print or embroidery is faulty or misprinted, or</li>
          <li>we sent the wrong item.</li>
        </ul>
        <p>
          In these cases we will send a free replacement or refund you, whichever you prefer. You do
          not need to send the item back. To make a claim, email{' '}
          <a href="mailto:team@rippingbombs.com">team@rippingbombs.com</a> within 30 days of
          delivery with your order number and clear photos showing the problem.
        </p>

        <h2>6. Lost Orders</h2>
        <p>
          If your order has not arrived, email us within 30 days of the estimated delivery date with
          your order number. We will look into it and arrange a replacement or refund where the order
          is confirmed lost.
        </p>

        <h2>7. Your Legal Rights</h2>
        <p>
          Nothing in these terms limits any rights you have under the consumer laws that apply where
          you live, including rights relating to faulty goods.
        </p>

        <h2>8. Privacy</h2>
        <p>
          How we handle the information you give us when you order is explained in our{' '}
          <a href="/privacy">Privacy Policy</a>.
        </p>

        <h2>9. Changes to These Terms</h2>
        <p>
          We may update these terms. The terms in force when you place an order are the ones that
          apply to that order.
        </p>

        <h2>10. Contact Us</h2>
        <p>
          Email <a href="mailto:team@rippingbombs.com">team@rippingbombs.com</a> for any question
          about an order, a replacement or a refund.
        </p>
      </main>
    </>
  );
}

export async function getStaticProps() {
  return { props: {} };
}

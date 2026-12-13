// pages/for-venues.jsx
//
// Sales/showcase page for venue outreach. Frames the live demo display
// (pages/venue-display-demo.jsx) inside a CSS TV-bezel mockup so it reads
// as "this is what it looks like on your screen" rather than a bare embed.
//
// NOTE ON DESIGN TOKENS: this imports the site's shared tokens the way the
// rest of the marketing pages do. If your actual export names in
// lib/constants differ from the ones below (ORG, TXT, MUT, DIM, BDR, BG2,
// BG3, SANS, DISP), just adjust the import line and the usages accordingly
// — the values themselves aren't guessed, only the names might not match
// 1:1 depending on how constants.js is currently structured.

import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ORG, TXT, MUT, DIM, BDR, BG2, BG3, SANS, DISP } from '../lib/constants';

export default function ForVenues() {
  const router = useRouter();

  return (
    <>
      <Head>
        <title>Bring Ripping Bombs to Your Venue — Live TV Leaderboard</title>
        <meta
          name="description"
          content="A live, always-on longest-drive leaderboard for your golf simulator bays or driving range — see exactly what it looks like on your TV."
        />
      </Head>

      <div className="page">
        <section className="hero">
          <div className="hero-bg">
            <img
              src="/images/leaderboard-venue.png"
              alt=""
              aria-hidden="true"
              loading="eager"
            />
            <div className="hero-bg-overlay" />
            <div className="hero-bg-fade" />
          </div>
          <div className="hero-content">
            <div className="eyebrow">For venues</div>
            <h1>
              A leaderboard your players<br />can't stop watching
            </h1>
            <p className="sub">
              Drop this on any TV in your bays or clubhouse. It updates itself, rotates through
              divisions automatically, and gives every golfer a reason to come back and chase
              the board. Here's exactly what it looks like, running live right now.
            </p>
          </div>
        </section>

        <section className="tv-wrap">
          <div className="tv-frame">
            <div className="tv-cam" />
            <div className="tv-screen">
              <iframe
                className="live-embed"
                src="/venue-display-demo"
                title="Live leaderboard demo"
                loading="lazy"
              />
              <img
                className="mobile-shot"
                src="/images/tv-demo-preview.svg"
                alt="Sample longest-drive leaderboard shown on a venue TV"
                loading="lazy"
              />
            </div>
          </div>
          <div className="tv-stand" />
          <div className="tv-base" />
        </section>

        <section className="events">
          <div className="events-head">
            <div className="eyebrow">Knockout competitions</div>
            <h2>Fill your quiet bay hours with a real event.</h2>
            <p>
              Run a head-to-head longest drive knockout at your venue. You set it up in minutes,
              players sign themselves up, and every result lands on the Ripping Bombs
              leaderboards marked Competition Verified.
            </p>
          </div>

          <div className="events-grid">
            <div className="ev-card">
              <div className="ev-screen">
                <div className="mk-lbl">Sign-up link</div>
                <div className="mk-field"><span>rippingbombs.com/k/your-event</span><b>Copy</b></div>
                <div className="mk-share">
                  <span>✉ Email</span><span>Socials</span><span>🖨 Print QR</span>
                </div>
                <div className="mk-qr-row">
                  <div className="mk-qr" />
                  <div className="mk-note">Print the QR code and put it up at the venue.</div>
                </div>
              </div>
              <div className="ev-cap">
                <div className="ev-num">01</div>
                <div className="ev-title">Players sign themselves up</div>
                <div className="ev-body">Share the link by email or socials, or print the QR code at the venue. You approve each entry and tick Paid.</div>
              </div>
            </div>

            <div className="ev-card">
              <div className="ev-screen">
                <div className="mk-tree">
                  <div className="mk-col">
                    <div className="mk-lbl">Semi-finals</div>
                    <div className="mk-match"><div className="mk-r win"><span>Priya Nair</span><b>305</b></div><div className="mk-r"><span>Ava Mitchell</span><b>288</b></div></div>
                    <div className="mk-match"><div className="mk-r win"><span>Chloe Martin</span><b>296</b></div><div className="mk-r"><span>Ruby Stewart</span><b>270</b></div></div>
                  </div>
                  <div className="mk-col mk-final">
                    <div className="mk-lbl">Final</div>
                    <div className="mk-match"><div className="mk-r win"><span>Priya Nair</span><b>311</b></div><div className="mk-r"><span>Chloe Martin</span><b>299</b></div></div>
                  </div>
                </div>
                <div className="mk-champ"><span>Champion: <b>Priya Nair</b></span></div>
              </div>
              <div className="ev-cap">
                <div className="ev-num">02</div>
                <div className="ev-title">The draw and bracket build themselves</div>
                <div className="ev-body">One tap per category makes the pools and the knockout bracket, with byes handled for uneven fields. Winners advance as you enter scores.</div>
              </div>
            </div>

            <div className="ev-card">
              <div className="ev-screen">
                <div className="mk-lbl">Women · this week</div>
                <div className="mk-row"><span>#1 Priya Nair <i className="mk-cv">CV</i></span><b>301 yds</b></div>
                <div className="mk-row"><span>#2 Chloe Martin <i className="mk-cv">CV</i></span><b>272 yds</b></div>
                <div className="mk-row"><span>#3 Jade Morin <i className="mk-cv">CV</i></span><b>268 yds</b></div>
                <div className="mk-toast">✓ Published automatically when the category finished.</div>
              </div>
              <div className="ev-cap">
                <div className="ev-num">03</div>
                <div className="ev-title">Results go straight to the leaderboards</div>
                <div className="ev-body">Every player's longest drive is added to the weekly and all-time boards, marked CV: Competition Verified. Your venue gets the credit.</div>
              </div>
            </div>
          </div>

          <div className="events-facts">
            <div className="fact"><b>Separate categories</b><span>Open, Women, Youth, Seniors, Over 40s or your own, each with age, gender and handicap limits.</span></div>
            <div className="fact"><b>Followers watch live</b><span>Anyone with the link can follow the bracket on their phone. No app, no login.</span></div>
            <div className="fact"><b>You stay in control</b><span>Approve entries, add walk-ups by hand and settle any tie yourself.</span></div>
          </div>

          <div className="soon">
            <span className="soon-tag">Coming soon</span>
            <div className="soon-text">
              <b>Closest to the pin competitions</b>
              <span>Another way to get players competing in your bays, on its way to Ripping Bombs.</span>
            </div>
          </div>

          <div className="events-cta">
            <a className="btn primary" href="/knockout-setup-guide">
              See how to run a knockout
            </a>
          </div>
        </section>

        <section className="proof">
          <div className="proof-item">
            <div className="proof-num">01</div>
            <div>
              <div className="proof-title">Works on any smart TV</div>
              <div className="proof-body">Chromecast, Fire Stick, a browser in kiosk mode — if it can open a webpage, it can run this.</div>
            </div>
          </div>
          <div className="proof-item">
            <div className="proof-num">02</div>
            <div>
              <div className="proof-title">Updates itself, no admin work</div>
              <div className="proof-body">New drives appear automatically. Nobody at your front desk has to touch it.</div>
            </div>
          </div>
          <div className="proof-item">
            <div className="proof-num">03</div>
            <div>
              <div className="proof-title">Your venue on the global stage</div>
              <div className="proof-body">Your top drives show up against every other Ripping Bombs venue, not just your own walls.</div>
            </div>
          </div>
          <div className="proof-item">
            <div className="proof-num">04</div>
            <div>
              <div className="proof-title">Run your own events</div>
              <div className="proof-body">
                Create a branded competition to fill your quiet bay hours.{' '}
                <Link href="/knockout-setup-guide" className="proof-link">
                  See how it works
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="perks">
          <div className="perks-head">
            <div className="eyebrow">What your venue gets</div>
            <h2>Everything you need to put your bays on the board.</h2>
          </div>
          <div className="perks-card">
            <ul>
              <li>Your venue listed on Ripping Bombs, selectable by every player</li>
              <li>Appears on the global longest-drive leaderboard</li>
              <li>A public leaderboard page for your venue — categories, ages, divisions</li>
              <li>An embeddable leaderboard widget you can drop straight onto your own website</li>
              <li>The live leaderboard running on a TV in your venue, always up to date</li>
              <li>A sponsor's logo on that screen</li>
              <li>Your own branded long drive competitions and knockout events, with results published to the leaderboards</li>
            </ul>
          </div>
        </section>

        <section className="cta-block">
          <h2>Want this running at your venue?</h2>
          <p>Takes about five minutes to set up. No hardware to buy.</p>
          <div className="cta-row">
            <a className="btn primary" href="mailto:hello@rippingbombs.com?subject=Set%20up%20venue%20display">
              Get in touch
            </a>
            <button className="btn ghost" onClick={() => router.push('/venue-display-demo')}>
              Open live demo in full screen
            </button>
          </div>
        </section>
      </div>

      <style jsx>{`
        .page {
          background: ${BG2 || '#08080c'};
          color: ${TXT || '#f5f5f7'};
          font-family: ${SANS || "'Inter', sans-serif"};
          min-height: 100vh;
          padding: 80px 24px 100px;
        }
        .hero {
          position: relative;
          margin: -80px -24px 56px;
          padding: 140px 24px 90px;
          text-align: center;
          overflow: hidden;
        }
        .hero-bg {
          position: absolute;
          inset: 0;
          z-index: 0;
        }
        .hero-bg img {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 100%;
          height: 100%;
          object-fit: cover;
          transform: translate(-50%, -50%) scale(1.08);
          filter: blur(7px) brightness(0.75);
        }
        .hero-bg-overlay {
          position: absolute;
          inset: 0;
          background: rgba(8,8,12,0.25);
        }
        .hero-bg-fade {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 85%;
          background: linear-gradient(180deg, rgba(8,8,12,0) 0%, ${BG2 || '#08080c'} 100%);
        }
        .hero-content {
          position: relative;
          z-index: 1;
          max-width: 720px;
          margin: 0 auto;
        }
        .eyebrow {
          font-size: 13px;
          font-weight: 600;
          color: ${MUT || '#8a8a96'};
          margin-bottom: 16px;
        }
        h1 {
          font-family: ${SANS || "'Inter', sans-serif"};
          font-size: 52px;
          line-height: 1.05;
          margin: 0 0 20px;
          text-shadow: 0 2px 24px rgba(0,0,0,0.55);
          font-weight: 800;
          letter-spacing: -1.5px;
        }
        .sub {
          font-size: 16px;
          line-height: 1.6;
          color: ${MUT || '#8a8a96'};
          max-width: 560px;
          margin: 0 auto;
        }

        .tv-wrap {
          max-width: 980px;
          margin: 0 auto 72px;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .tv-frame {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          background: #0c0c10;
          border-radius: 16px;
          padding: 18px;
          box-shadow:
            0 30px 80px -20px rgba(0, 0, 0, 0.7),
            0 0 0 1px ${BDR || '#25252f'};
        }
        .tv-cam {
          position: absolute;
          top: 8px;
          left: 50%;
          transform: translateX(-50%);
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #1e1e26;
        }
        .tv-screen {
          width: 100%;
          height: 100%;
          border-radius: 6px;
          overflow: hidden;
          background: #000;
        }
        .tv-screen iframe {
          width: 100%;
          height: 100%;
          border: none;
          display: block;
        }
        .tv-screen .mobile-shot {
          display: none;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        @media (max-width: 640px) {
          .tv-screen .live-embed { display: none; }
          .tv-screen .mobile-shot { display: block; }
        }
        .tv-stand {
          width: 8px;
          height: 36px;
          background: linear-gradient(180deg, #0c0c10, #050507);
        }
        .tv-base {
          width: 160px;
          height: 10px;
          border-radius: 5px;
          background: #0c0c10;
          margin-top: -2px;
          box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.6);
        }

        .proof {
          max-width: 1080px;
          margin: 0 auto 80px;
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 24px;
        }
        .proof-item {
          background: ${BG3 || '#121218'};
          border: 1px solid ${BDR || '#25252f'};
          border-radius: 12px;
          padding: 24px;
        }
        .proof-num {
          font-family: ${SANS || "'Inter', sans-serif"};
          font-size: 22px;
          color: ${ORG || '#ff0090'};
          margin-bottom: 10px;
          font-weight: 700;
          letter-spacing: -0.3px;
        }
        .proof-title {
          font-weight: 700;
          font-size: 15px;
          margin-bottom: 6px;
        }
        .proof-body {
          font-size: 13.5px;
          line-height: 1.55;
          color: ${MUT || '#8a8a96'};
        }
        .proof-link {
          color: ${ORG || '#ff0090'};
          font-weight: 700;
          text-decoration: none;
          white-space: nowrap;
        }

        .events {
          max-width: 1080px;
          margin: 0 auto 80px;
        }
        .events-head {
          text-align: center;
          max-width: 640px;
          margin: 0 auto 36px;
        }
        .events-head h2 {
          font-family: ${SANS || "'Inter', sans-serif"};
          font-size: 32px;
          margin: 0 0 12px;
          font-weight: 700;
          letter-spacing: -0.3px;
        }
        .events-head p {
          font-size: 15px;
          line-height: 1.6;
          color: ${MUT || '#8a8a96'};
          margin: 0;
        }
        .events-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
          margin-bottom: 28px;
        }
        .ev-card {
          background: ${BG3 || '#121218'};
          border: 1px solid ${BDR || '#25252f'};
          border-radius: 12px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }
        .ev-screen {
          background: #0c0c10;
          border-bottom: 1px solid ${BDR || '#25252f'};
          padding: 16px;
          min-height: 210px;
          font-size: 12px;
          color: #f2f2f2;
        }
        .ev-cap { padding: 20px 22px 24px; }
        .ev-num {
          font-family: ${SANS || "'Inter', sans-serif"};
          font-size: 22px;
          color: ${ORG || '#ff0090'};
          margin-bottom: 8px;
          font-weight: 700;
          letter-spacing: -0.3px;
        }
        .ev-title { font-weight: 700; font-size: 15px; margin-bottom: 6px; }
        .ev-body {
          font-size: 13.5px;
          line-height: 1.55;
          color: ${MUT || '#8a8a96'};
        }
        .mk-lbl {
          font-size: 10px;
          color: #8a8a8a;
          margin: 0 0 6px;
        }
        .mk-field {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          background: #1d1d1d;
          border: 1px solid #333;
          border-radius: 7px;
          padding: 8px 10px;
        }
        .mk-field b { color: ${ORG || '#ff0090'}; }
        .mk-share { margin: 12px 0; display: flex; flex-wrap: wrap; gap: 6px; }
        .mk-share span {
          border: 1px solid ${ORG || '#ff0090'};
          color: ${ORG || '#ff0090'};
          border-radius: 20px;
          padding: 4px 10px;
        }
        .mk-qr-row { display: flex; gap: 12px; align-items: center; }
        .mk-qr {
          flex: none;
          width: 64px;
          height: 64px;
          background: repeating-conic-gradient(#fff 0 25%, #111 0 50%) 0 0 / 12.8px 12.8px;
          border: 5px solid #fff;
          border-radius: 4px;
        }
        .mk-note { color: #aaa; }
        .mk-tree { display: flex; gap: 22px; }
        .mk-col { flex: 1; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
        .mk-final { justify-content: center; }
        .mk-match {
          background: #1b1b1b;
          border: 1px solid #2e2e2e;
          border-radius: 7px;
          overflow: hidden;
        }
        .mk-r {
          display: flex;
          justify-content: space-between;
          gap: 6px;
          padding: 5px 8px;
          color: #999;
          white-space: nowrap;
        }
        .mk-r + .mk-r { border-top: 1px solid #2e2e2e; }
        .mk-r.win { background: rgba(255,0,144,0.14); color: #fff; }
        .mk-champ {
          margin-top: 14px;
          background: #1b1b1b;
          border: 1px solid #2e2e2e;
          border-radius: 8px;
          padding: 8px 10px;
        }
        .mk-champ b { color: ${ORG || '#ff0090'}; }
        .mk-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          background: #1b1b1b;
          border: 1px solid #2e2e2e;
          border-radius: 8px;
          padding: 8px 10px;
          margin-bottom: 7px;
        }
        .mk-cv {
          background: ${ORG || '#ff0090'};
          color: #fff;
          border-radius: 4px;
          font-size: 9px;
          font-style: normal;
          font-weight: 700;
          padding: 1px 5px;
          margin-left: 6px;
        }
        .mk-toast {
          margin-top: 10px;
          background: #0f2a1a;
          border: 1px solid #1f6b3b;
          color: #4ade80;
          border-radius: 8px;
          padding: 8px 10px;
          font-weight: 600;
        }
        .events-facts {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 24px;
          margin-bottom: 32px;
        }
        .fact { display: flex; flex-direction: column; gap: 4px; }
        .fact b { font-size: 14px; }
        .fact span {
          font-size: 13.5px;
          line-height: 1.55;
          color: ${MUT || '#8a8a96'};
        }
        .events-cta { text-align: center; }
        .soon {
          display: flex;
          align-items: center;
          gap: 14px;
          max-width: 640px;
          margin: 0 auto 32px;
          padding: 14px 18px;
          border: 1px dashed rgba(255,255,255,0.2);
          border-radius: 10px;
          background: rgba(255,255,255,0.03);
        }
        .soon-tag {
          flex: none;
          background: ${ORG || '#ff0090'};
          color: #08080c;
          font-size: 10px;
          font-weight: 800;
          padding: 4px 8px;
        }
        .soon-text { display: flex; flex-direction: column; gap: 2px; }
        .soon-text b { font-size: 14px; }
        .soon-text span {
          font-size: 13px;
          line-height: 1.5;
          color: ${MUT || '#8a8a96'};
        }

        .perks {
          max-width: 640px;
          margin: 0 auto 80px;
        }
        .perks-head {
          text-align: center;
          margin-bottom: 36px;
        }
        .perks-head h2 {
          font-family: ${SANS || "'Inter', sans-serif"};
          font-size: 32px;
          margin: 0;
          font-weight: 700;
          letter-spacing: -0.3px;
        }
        .perks-card {
          background: ${BG3 || '#121218'};
          border: 1px solid ${ORG || '#ff0090'};
          border-radius: 12px;
          padding: 28px 26px;
        }
        .perks-card ul {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .perks-card li {
          font-size: 14px;
          line-height: 1.5;
          color: ${TXT || '#f5f5f7'};
          padding-left: 22px;
          position: relative;
        }
        .perks-card li::before {
          content: '✓';
          position: absolute;
          left: 0;
          color: ${ORG || '#ff0090'};
          font-weight: 800;
        }

        .cta-block {
          max-width: 560px;
          margin: 0 auto;
          text-align: center;
        }
        .cta-block h2 {
          font-family: ${SANS || "'Inter', sans-serif"};
          font-size: 30px;
          margin: 0 0 10px;
          font-weight: 700;
          letter-spacing: -0.3px;
        }
        .cta-block p {
          color: ${MUT || '#8a8a96'};
          margin: 0 0 28px;
          font-size: 14.5px;
        }
        .cta-row {
          display: flex;
          gap: 14px;
          justify-content: center;
          flex-wrap: wrap;
        }
        .btn {
          border-radius: 8px;
          padding: 14px 28px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
          display: inline-block;
          border: 1px solid transparent;
        }
        .btn.primary {
          background: ${ORG || '#ff0090'};
          color: #08080c;
        }
        .btn.ghost {
          background: transparent;
          color: ${TXT || '#f5f5f7'};
          border-color: ${BDR || '#25252f'};
        }

        @media (max-width: 900px) {
          .events-grid { grid-template-columns: 1fr; max-width: 460px; margin-left: auto; margin-right: auto; }
        }
        @media (max-width: 640px) {
          h1 { font-size: 36px; }
          .proof { grid-template-columns: 1fr; }
          .events-grid, .events-facts { grid-template-columns: 1fr; }
          .soon { flex-direction: column; align-items: flex-start; }
        }
      `}</style>
    </>
  );
}

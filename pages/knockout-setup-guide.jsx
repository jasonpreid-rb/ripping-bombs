import Head from 'next/head';
import { useRef, useEffect } from 'react';
import { ORG, MUT, TXT, BG2, BDR, DISP, SANS } from '../lib/constants';

// ── How to run a knockout competition ─────────────────────────────────────────
// Illustrated organizer guide (animated mock-ups, not live software).
// Each mock screen replays its own animation while it is on screen: elements
// carry data-at="<ms>" and are revealed in order; data-type="<text>" types out.
// Steps 1–7 are for organizers, steps 8–9 for players and followers.

// One animated mock screen. Plays when ≥30% visible, stops and resets when not.
function Screen({ cycle = 9000, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const s = ref.current;
    if (!s) return;
    const els = [...s.querySelectorAll('[data-at]')].filter(e => +e.dataset.at > 0);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduce) {
      els.forEach(e => e.classList.add('ks-on'));
      return;
    }

    let timers = [];
    let alive = false;

    const typeIt = e => {
      const t = e.dataset.type;
      e.textContent = '';
      let i = 0;
      const k = setInterval(() => {
        e.textContent = t.slice(0, ++i);
        if (i >= t.length) clearInterval(k);
      }, 55);
      timers.push(k);
    };
    const reset = () => {
      timers.forEach(t => { clearTimeout(t); clearInterval(t); });
      timers = [];
      els.forEach(e => {
        e.classList.remove('ks-on');
        if (e.dataset.type) e.textContent = '';
      });
    };
    const play = () => {
      reset();
      els.forEach(e => timers.push(setTimeout(() => {
        e.classList.add('ks-on');
        if (e.dataset.type) typeIt(e);
      }, +e.dataset.at)));
      timers.push(setTimeout(() => { if (alive) play(); }, cycle));
    };

    const io = new IntersectionObserver(([en]) => {
      alive = en.isIntersecting;
      alive ? play() : reset();
    }, { threshold: 0.3 });
    io.observe(s);

    return () => {
      alive = false;
      io.disconnect();
      timers.forEach(t => { clearTimeout(t); clearInterval(t); });
      // leave the content visible again if the effect is torn down (e.g. strict-mode remount)
      els.forEach(e => e.classList.remove('ks-on'));
    };
  }, [cycle]);

  return (
    <div className="ks-s" ref={ref}>
      <div className="ks-bar"><i/><i/><i/></div>
      {children}
    </div>
  );
}

export default function KnockoutSetupGuide() {
  return (
    <>
      <Head>
        <title>How to run a knockout competition | Ripping Bombs</title>
        <meta name="description" content="Set up a longest drive knockout competition on Ripping Bombs: create your event, choose categories, share the sign-up link, make the draw, enter scores and publish results to the leaderboards."/>
        <link key="canonical" rel="canonical" href="https://www.rippingbombs.com/knockout-setup-guide"/>

        <meta property="og:title" content="How to run a knockout competition | Ripping Bombs"/>
        <meta property="og:description" content="From a blank page to results on the Ripping Bombs leaderboards, in seven steps."/>
        <meta property="og:image" content="https://www.rippingbombs.com/og-image.jpg"/>
        <meta property="og:url" content="https://www.rippingbombs.com/knockout-setup-guide"/>
        <meta property="og:type" content="website"/>
        <meta property="og:site_name" content="Ripping Bombs"/>
        <meta name="twitter:card" content="summary_large_image"/>
        <meta name="twitter:title" content="How to run a knockout competition | Ripping Bombs"/>
        <meta name="twitter:description" content="From a blank page to results on the Ripping Bombs leaderboards, in seven steps."/>
        <meta name="twitter:image" content="https://www.rippingbombs.com/og-image.jpg"/>
      </Head>

      <div
        className="ks-root"
        style={{ '--pk': ORG, '--fg': TXT, '--mut': MUT, '--line': BDR, '--card': BG2, '--disp': DISP, '--sans': SANS }}
      >
        <noscript><style>{`[data-at]{opacity:1!important;transform:none!important}`}</style></noscript>
        <div className="ks-main">
          <h1>How to run a knockout competition</h1>
          <p className="ks-sub">From a blank page to results on the Ripping Bombs leaderboards, in seven steps, then what your players and followers see.</p>
          <p className="ks-note">Illustration of the planned organizer screens. These are animated mock-ups, not live software.</p>

          {/* 1 — CHANGED: sign in / register, create via admin dashboard, set location + date */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">1</span><h2>Sign in and create your event</h2>
              <p>Sign in or register, then create your event from your admin dashboard. Set the location, the event date and your registration cut-off, and your sign-up link is ready.</p></div>
            <Screen cycle={11000}>
              <div className="ks-row" data-at="300"><span>Sign in or register</span><span className="ks-chip ks-p" style={{margin:0,padding:'3px 12px'}}>Sign in</span></div>
              <div className="ks-row" data-at="1300"><span>Admin dashboard</span><span style={{color:'var(--pk)',fontWeight:700}}>+ Create event</span></div>
              <div className="ks-lbl">Name of event</div>
              <div className="ks-f"><span data-at="2000" data-type="Calgary Qualifier">Calgary Qualifier</span></div>
              <div className="ks-lbl">Location</div>
              <div className="ks-f" data-at="3000"><span>Calgary Golf Dome, Calgary</span><span>📍</span></div>
              <div className="ks-lbl">Date of event</div>
              <div className="ks-f" data-at="3800"><span>Sat 12 Dec 2026</span><span>📅</span></div>
              <div className="ks-lbl">Registration cut-off</div>
              <div className="ks-f" data-at="4200"><span>Sat 5 Dec 2026</span><span>📅</span></div>
              <div className="ks-btn" data-at="5100">Create event</div>
              <div className="ks-toast" style={{position:'static',marginTop:10}} data-at="6300">✓ Event created. Your sign-up link is ready.</div>
            </Screen>
          </section>

          {/* 2 — unchanged */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">2</span><h2>Choose your categories</h2>
              <p>Start from our six leaderboard categories or build your own. Each category is drawn and played separately, so a junior never meets a monster-hitting adult.</p></div>
            <Screen cycle={9000}>
              <div className="ks-lbl">Categories</div>
              <span className="ks-chip ks-p" data-at="300">Open (Men)</span>
              <span className="ks-chip ks-p" data-at="900">Women</span>
              <span className="ks-chip ks-p" data-at="1500">Youth (under 16)</span>
              <span className="ks-chip ks-p" data-at="2100">Seniors (55+)</span>
              <span className="ks-chip ks-p" data-at="2700">Over 40s</span>
              <span className="ks-chip" data-at="3400">+ Add your own</span>
              <div className="ks-lbl" data-at="4200">Each category can have limits on gender, age, handicap and number of players.</div>
              <div className="ks-row" data-at="5000"><span>Youth (under 16)</span><span style={{color:'#8a8a8a'}}>Age up to 15 · max 16 players</span></div>
            </Screen>
          </section>

          {/* 3 — CHANGED: share via email, socials, or print the QR code at the venue */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">3</span><h2>Share the sign-up link</h2>
              <p>Send the link by email, share it on social media, or simply print the QR code and put it up at the venue. Players register themselves and can only join the categories they are eligible for, and you decide who is confirmed.</p></div>
            <Screen cycle={10000}>
              <div className="ks-lbl">Sign-up link</div>
              <div className="ks-f" data-at="300"><span>rippingbombs.com/k/calgary-qualifier</span><span style={{color:'var(--pk)',fontWeight:700}}>Copy</span></div>
              <div className="ks-toast" style={{position:'static',marginTop:10}} data-at="1200">✓ Link copied</div>
              <div className="ks-lbl" style={{marginTop:14}} data-at="2000">Share it</div>
              <div>
                <span className="ks-chip ks-p" data-at="2200">✉ Email</span>
                <span className="ks-chip ks-p" data-at="2700">Socials</span>
                <span className="ks-chip ks-p" data-at="3200">🖨 Print QR code</span>
              </div>
              <div style={{display:'flex',gap:14,alignItems:'center',marginTop:8}} data-at="4200">
                <div className="ks-qr"/>
                <div style={{color:'#aaa'}}>Print the QR code and put it<br/>up at the venue.</div>
              </div>
            </Screen>
          </section>

          {/* 4 — unchanged */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">4</span><h2>Approve players and track payment</h2>
              <p>Confirm each entry. Tick Paid once you have collected the fee, however you take it.</p></div>
            <Screen cycle={9000}>
              <div className="ks-lbl">Women · 3 sign-ups</div>
              <div className="ks-row"><span>🇨🇦 Priya Nair</span><span><span className="ks-st"><b>Pending</b><span className="ks-ok" data-at="900">Approved</span></span> <span className="ks-tick"><u data-at="1700">✓</u></span> <small className="ks-pdl" data-at="1700">Paid</small></span></div>
              <div className="ks-row"><span>🇬🇧 Chloe Martin</span><span><span className="ks-st"><b>Pending</b><span className="ks-ok" data-at="2500">Approved</span></span> <span className="ks-tick"><u data-at="3300">✓</u></span> <small className="ks-pdl" data-at="3300">Paid</small></span></div>
              <div className="ks-row"><span>🇨🇦 Maya Singh</span><span><span className="ks-st"><b>Pending</b><span className="ks-ok" data-at="4100">Approved</span></span> <span className="ks-tick"><u data-at="4900">✓</u></span> <small className="ks-pdl" data-at="4900">Paid</small></span></div>
              <div className="ks-lbl" data-at="5600">Walk-ups on the day can be added by hand.</div>
            </Screen>
          </section>

          {/* 5 — unchanged */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">5</span><h2>Make the draw</h2>
              <p>One tap per category builds the pools and the bracket. Uneven fields are handled for you, with byes where needed.</p></div>
            <Screen cycle={9000}>
              <div className="ks-btn" style={{margin:'0 0 12px'}} data-at="200">Draw: Women (8 players)</div>
              <div className="ks-grp">
                <div data-at="1200"><div className="ks-lbl">Group A</div><div className="ks-row">Priya Nair</div><div className="ks-row">Zoe Bouchard</div><div className="ks-row">Ava Mitchell</div><div className="ks-row">Ruby Stewart</div></div>
                <div data-at="2200"><div className="ks-lbl">Group B</div><div className="ks-row">Chloe Martin</div><div className="ks-row">Maya Singh</div><div className="ks-row">Isla Campbell</div><div className="ks-row">Hannah Lee</div></div>
              </div>
              <div className="ks-lbl" data-at="3600">Top 2 from each group go through to the semi-finals.</div>
            </Screen>
          </section>

          {/* 6 — unchanged */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">6</span><h2>Enter the scores</h2>
              <p>Type each player’s attempts. The winner advances on their own, and any tie is flagged for you to settle.</p></div>
            <Screen cycle={9000}>
              <div className="ks-lbl">Semi-final 1 · best of 3 attempts</div>
              <div className="ks-m">
                <div className="ks-p" style={{position:'relative'}}><i className="ks-hl" data-at="2300"/><span>Priya Nair<div className="ks-at"><span data-at="600">287</span><span data-at="1200">301</span><span data-at="1800">276</span></div></span><span className="ks-big" data-at="2000">301</span></div>
                <div className="ks-p"><span>Chloe Martin<div className="ks-at"><span data-at="2600">265</span><span data-at="3200">272</span><span data-at="3800">258</span></div></span><span className="ks-big" data-at="4000" style={{color:'#888'}}>272</span></div>
              </div>
              <div className="ks-row" style={{marginTop:10}} data-at="5000"><span>Winner: <b style={{color:'var(--pk)'}}>Priya Nair</b></span><span style={{color:'#8a8a8a'}}>moves to the Final →</span></div>
            </Screen>
          </section>

          {/* 7 — unchanged */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">7</span><h2>Results go to the leaderboards</h2>
              <p>When a category finishes, every player’s longest drive is added to the Ripping Bombs leaderboards for the week and all time, marked CV: Competition Verified.</p></div>
            <Screen cycle={9000}>
              <div className="ks-lbl">Women Low Handicap · this week</div>
              <div className="ks-row"><span>#1 Priya Nair <span className="ks-cv" data-at="1800">CV</span></span><b>301 yds</b></div>
              <div className="ks-row" data-at="900"><span>#2 Chloe Martin 🇬🇧 <span className="ks-cv" data-at="2300">CV</span></span><b>272 yds</b></div>
              <div className="ks-row" data-at="1300"><span>#3 Jade Morin <span className="ks-cv" data-at="2700">CV</span></span><b>268 yds</b></div>
              <div className="ks-toast" data-at="3800">✓ Published automatically when the category finished.</div>
            </Screen>
          </section>

          <h3 className="ks-part">For players and followers</h3>

          {/* 8 — unchanged */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">8</span><h2>How the bracket works</h2>
              <p>Everyone plays their pool first, and the top players from each pool qualify. From there it is knockout: win and you move right, lose and you are out. Read the tree from left to right and follow the pink path to the champion. With an uneven number of qualifiers, the top seeds get a bye and skip round one.</p></div>
            <Screen cycle={12000}>
              <div className="ks-tw"><div className="ks-tree">
                <div className="ks-col"><div className="ks-lbl">Quarter-finals</div>
                  <div className="ks-pr">
                    <div className="ks-mc" data-at="300"><div className="ks-r"><span>Priya Nair</span><b className="ks-by">Bye</b></div></div>
                    <div className="ks-mc" data-at="600"><div className="ks-r"><span>Ava Mitchell</span><b>291</b><i className="ks-hl" data-at="2200"/></div><div className="ks-r"><span>Zoe Bouchard</span><b>274</b></div></div>
                  </div>
                  <div className="ks-pr">
                    <div className="ks-mc" data-at="900"><div className="ks-r"><span>Chloe Martin</span><b className="ks-by">Bye</b></div></div>
                    <div className="ks-mc" data-at="1200"><div className="ks-r"><span>Isla Campbell</span><b>268</b></div><div className="ks-r"><span>Ruby Stewart</span><b>281</b><i className="ks-hl" data-at="2500"/></div></div>
                  </div>
                </div>
                <div className="ks-col"><div className="ks-lbl">Semi-finals</div>
                  <div className="ks-pr">
                    <div className="ks-mc" data-at="3400"><div className="ks-r"><span>Priya Nair</span><b>305</b><i className="ks-hl" data-at="4600"/></div><div className="ks-r"><span>Ava Mitchell</span><b>288</b></div></div>
                    <div className="ks-mc" data-at="3700"><div className="ks-r"><span>Chloe Martin</span><b>296</b><i className="ks-hl" data-at="4900"/></div><div className="ks-r"><span>Ruby Stewart</span><b>270</b></div></div>
                  </div>
                </div>
                <div className="ks-col"><div className="ks-lbl">Final</div>
                  <div style={{flex:1,display:'flex',flexDirection:'column',justifyContent:'center'}}>
                    <div className="ks-mc" data-at="5800"><div className="ks-r"><span>Priya Nair</span><b>311</b><i className="ks-hl" data-at="7200"/></div><div className="ks-r"><span>Chloe Martin</span><b>299</b></div></div>
                  </div>
                </div>
              </div></div>
              <div className="ks-row" style={{marginTop:10}} data-at="8000"><span>🏆 Champion: <b style={{color:'var(--pk)'}}>Priya Nair</b></span><span style={{color:'#8a8a8a'}}>Bye = skips round one</span></div>
            </Screen>
          </section>

          {/* 9 — unchanged */}
          <section className="ks-step">
            <div className="ks-txt"><span className="ks-num">9</span><h2>Followers watch it live</h2>
              <p>Anyone with the link can follow on their phone, with no app and no login. The page refreshes on its own: new scores flash, winners move across the bracket, and an Up next card shows who is on the tee.</p></div>
            <Screen cycle={11000}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><b style={{fontSize:14}}>Calgary Qualifier</b><span className="ks-live">● LIVE</span></div>
              <div style={{margin:'8px 0 4px'}}><span className="ks-chip">Open (Men)</span><span className="ks-chip" style={{background:'var(--pk)',borderColor:'var(--pk)',color:'#fff'}}>Women</span><span className="ks-chip">Youth</span></div>
              <div className="ks-lbl">Semi-final 1</div>
              <div className="ks-m" style={{position:'relative'}}><i className="ks-ring" data-at="1500"/><div className="ks-p"><span>Priya Nair</span><span className="ks-big" data-at="1500">305</span></div><div className="ks-p"><span>Ava Mitchell</span><span className="ks-big" style={{color:'#888'}} data-at="1500">288</span></div></div>
              <div className="ks-lbl" data-at="2400" style={{color:'#ccc'}}>Latest: <b>Priya Nair</b> beat Ava Mitchell <b style={{color:'var(--pk)'}}>305 – 288</b></div>
              <div className="ks-lbl">Up next</div>
              <div className="ks-sw"><div className="ks-row">Chloe Martin vs Ruby Stewart <span style={{color:'#8a8a8a'}}>Semi-final 2</span></div><div className="ks-row" data-at="6500"><span>Priya Nair vs Chloe Martin</span><span style={{color:'var(--pk)'}}>Final</span></div></div>
              <div className="ks-lbl" style={{display:'flex',justifyContent:'space-between'}}><span>↻ Updates on its own, no refresh needed</span><span data-at="2400">Updated just now</span></div>
            </Screen>
          </section>

          <section className="ks-cta">
            <h2>Ready to run your own tournament?</h2>
            <p>Register your event or venue with Ripping Bombs to create a tournament.</p>
            <a href="https://www.rippingbombs.com/register" target="_blank" rel="noopener noreferrer">Register your venue</a>
          </section>
        </div>
      </div>

      <style jsx global>{`
.ks-root{--pk:#ff0090;--fg:#f5f5f5;--mut:#a3a3a3;--card:#171717;--line:#2a2a2a;--disp:Impact,'Arial Narrow',sans-serif;--sans:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;box-sizing:border-box;color:var(--fg);font:15px/1.55 var(--sans)}
.ks-root .ks-main{max-width:920px;margin:0 auto;padding:36px 18px 70px}
.ks-root *,.ks-root *::before,.ks-root *::after{box-sizing:border-box}
.ks-root h1{font:400 36px/1.1 var(--disp);letter-spacing:1px;text-align:center;margin:0 0 8px}
.ks-root .ks-sub{text-align:center;color:var(--mut);max-width:560px;margin:0 auto 14px}
.ks-root .ks-note{max-width:560px;margin:0 auto 34px;text-align:center;font-size:12px;color:var(--mut);border:1px dashed var(--line);border-radius:8px;padding:8px 12px}
.ks-root .ks-step{display:grid;grid-template-columns:1fr 1.15fr;gap:26px;align-items:center;margin:0 0 38px;padding-bottom:38px;border-bottom:1px solid var(--line)}
.ks-root .ks-step:last-of-type{border:0}
.ks-root .ks-step:nth-of-type(even) .ks-txt{order:2}
.ks-root .ks-num{display:inline-flex;width:30px;height:30px;border-radius:50%;background:var(--pk);color:#fff;font-weight:700;align-items:center;justify-content:center;margin-bottom:8px}
.ks-root h2{margin:0 0 6px;font-size:20px}
.ks-root .ks-txt p{margin:0;color:var(--mut)}
@media (max-width:700px){.ks-root .ks-step{grid-template-columns:1fr;gap:16px}
.ks-root .ks-step:nth-of-type(even) .ks-txt{order:0}}
.ks-root .ks-s{background:#141414;color:#f2f2f2;border:1px solid #2e2e2e;border-radius:14px;padding:14px;min-height:230px;font-size:12px;position:relative;overflow:hidden}
.ks-root .ks-bar{display:flex;gap:5px;margin-bottom:10px}
.ks-root .ks-bar i{width:8px;height:8px;border-radius:50%;background:#333}
.ks-root .ks-lbl{font-size:10px;color:#8a8a8a;margin:8px 0 3px}
.ks-root .ks-f{background:#1d1d1d;border:1px solid #333;border-radius:7px;padding:8px 10px;min-height:32px;display:flex;justify-content:space-between}
.ks-root .ks-btn{display:block;margin-top:12px;background:var(--pk);color:#fff;text-align:center;font-weight:700;border-radius:7px;padding:9px}
.ks-root .ks-chip{display:inline-block;border:1px solid #444;border-radius:20px;padding:5px 11px;margin:0 6px 7px 0;color:#ccc}
.ks-root .ks-chip.ks-p{border-color:var(--pk);color:var(--pk)}
.ks-root .ks-row{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#1b1b1b;border:1px solid #2e2e2e;border-radius:8px;padding:8px 10px;margin-bottom:7px}
.ks-root .ks-st{position:relative;display:inline-block;min-width:68px;text-align:right}
.ks-root .ks-st b{font-weight:600;color:#aaa}
.ks-root .ks-st .ks-ok{position:absolute;right:0;top:0;color:#4ade80;font-weight:700}
.ks-root .ks-tick{width:15px;height:15px;border:1px solid #555;border-radius:4px;display:inline-block;position:relative}
.ks-root .ks-tick u{position:absolute;inset:-1px;background:var(--pk);border-radius:4px;text-decoration:none;color:#fff;font-size:10px;text-align:center;line-height:15px}
.ks-root .ks-toast{position:absolute;left:14px;right:14px;bottom:14px;background:#0f2a1a;border:1px solid #1f6b3b;color:#4ade80;border-radius:8px;padding:8px 10px;font-weight:600}
.ks-root .ks-qr{width:74px;height:74px;background:repeating-conic-gradient(#fff 0 25%,#111 0 50%) 0 0/14.8px 14.8px;border:5px solid #fff;border-radius:4px}
.ks-root .ks-grp{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ks-root .ks-grp .ks-row{margin:0 0 5px;padding:6px 8px}
.ks-root .ks-m{background:#1b1b1b;border:1px solid #2e2e2e;border-radius:9px;overflow:hidden}
.ks-root .ks-m .ks-p{display:flex;justify-content:space-between;align-items:center;padding:8px 10px}
.ks-root .ks-m .ks-p+.ks-p{border-top:1px solid #2e2e2e}
.ks-root .ks-at span{display:inline-block;font-size:10px;background:#2b2b2b;color:#999;border-radius:4px;padding:1px 6px;margin-right:3px}
.ks-root .ks-win{position:relative}
.ks-root .ks-win::before{content:"";position:absolute;inset:0;background:rgba(255,0,144,.14);opacity:0;transition:opacity .5s}
.ks-root .ks-win.ks-on::before{opacity:1}
.ks-root .ks-big{font:400 22px var(--disp);color:var(--pk)}
.ks-root .ks-cv{background:var(--pk);color:#fff;border-radius:4px;font-size:9px;font-weight:700;padding:1px 5px;margin-left:6px;letter-spacing:.5px}
.ks-root [data-at]{opacity:0;transform:translateY(6px);transition:opacity .45s,transform .45s}
.ks-root [data-at].ks-on{opacity:1;transform:none}
.ks-root .ks-hl{position:absolute;inset:0;background:rgba(255,0,144,.2)}
.ks-root .ks-st b{transition:opacity .3s}
.ks-root .ks-st:has(.ks-ok.ks-on) b{opacity:0}
.ks-root .ks-pdl{display:inline-block;width:28px;color:#4ade80;font-size:10px}
.ks-root .ks-cta{text-align:center;margin:46px auto 0;max-width:560px;padding:30px 20px;border:1px solid var(--line);border-radius:14px;background:var(--card)}
.ks-root .ks-cta h2{font:400 28px var(--disp);letter-spacing:1px;margin:0 0 8px}
.ks-root .ks-cta p{color:var(--mut);margin:0 0 18px}
.ks-root .ks-cta a{display:inline-block;background:var(--pk);color:#fff;font-weight:700;text-decoration:none;border-radius:9px;padding:13px 26px}
.ks-root .ks-cta a:hover{filter:brightness(1.1)}
.ks-root h3.ks-part{text-align:center;font:400 22px var(--disp);letter-spacing:1px;margin:6px 0 28px;color:var(--pk)}
.ks-root .ks-tw{overflow-x:auto}
.ks-root .ks-tree{display:flex;gap:26px;min-width:430px;min-height:240px}
.ks-root .ks-col{flex:1;display:flex;flex-direction:column;min-width:0}
.ks-root .ks-col .ks-lbl{margin:0 0 6px}
.ks-root .ks-pr{position:relative;flex:1;display:flex;flex-direction:column;justify-content:space-around;gap:8px;padding:3px 0}
.ks-root .ks-pr::after{content:"";position:absolute;right:-14px;top:25%;bottom:25%;width:14px;border:2px solid #3a3a3a;border-left:0;border-radius:0 7px 7px 0;opacity:0;transition:.4s}
.ks-root .ks-pr::before{content:"";position:absolute;right:-26px;top:50%;width:12px;border-top:2px solid #3a3a3a;opacity:0;transition:.4s}
.ks-root .ks-pr:has(.ks-mc.ks-on)::after,.ks-root .ks-pr:has(.ks-mc.ks-on)::before{opacity:1}
.ks-root .ks-pr:has(.ks-hl.ks-on)::after,.ks-root .ks-pr:has(.ks-hl.ks-on)::before{border-color:var(--pk)}
.ks-root .ks-mc{background:#1b1b1b;border:1px solid #2e2e2e;border-radius:7px;overflow:hidden;font-size:10px}
.ks-root .ks-r{position:relative;display:flex;justify-content:space-between;gap:6px;padding:5px 7px}
.ks-root .ks-r+.ks-r{border-top:1px solid #2e2e2e}
.ks-root .ks-r span,.ks-root .ks-r b{position:relative;white-space:nowrap}
.ks-root .ks-by{color:#8a8a8a;font-weight:400}
.ks-root .ks-sw{position:relative;height:36px}
.ks-root .ks-sw>div{position:absolute;inset:0;margin:0}
.ks-root .ks-ring{position:absolute;inset:-1px;border-radius:9px;pointer-events:none}
.ks-root .ks-ring.ks-on{animation:ksRing 1.6s ease-out}
.ks-root .ks-live{color:var(--pk);font-weight:700;animation:ksBlink 1.4s infinite}
@keyframes ksRing{0%{box-shadow:0 0 0 3px rgba(255,0,144,.9)}100%{box-shadow:0 0 0 0 rgba(255,0,144,0)}}
@keyframes ksBlink{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.ks-root .ks-live,.ks-root .ks-ring.ks-on{animation:none}}
@media (prefers-reduced-motion:reduce){.ks-root [data-at]{transition:none}}
      `}</style>
    </>
  );
}

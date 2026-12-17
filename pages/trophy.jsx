import Head from 'next/head';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { ORG, MUT, TXT, BG2, BDR, DIM, SANS, R_CARD, WRAP, H2, LEAD, SECTION_TOP, btnPrimary, btnGhost, textLink, panel } from '../lib/constants';
import { HIGH_HCP_THRESHOLD } from '../lib/categories';
import { CHAMPIONSHIP_CATEGORIES, DIST_UNIT } from '../lib/championship';

// ── Trophy page ─────────────────────────────────────────────────────────────
// Showcases the trophy currently being played for. When a new competition's
// trophy is designed, drop the new image in /public/trophy/ and change
// TROPHY_SRC (and TROPHY_COMP) below. The "Past champions" block fills itself from
// /api/championship/winners once a championship has been frozen.

const TROPHY_SRC = '/trophy/trophy-2027.webp';   // transparent cut-out, 466 x 979
const TROPHY_W = 466;
const TROPHY_H = 979;
const TROPHY_COMP = 'Competition 01';
const PAGE_URL = 'https://www.rippingbombs.com/trophy';
const OG_IMAGE = 'https://www.rippingbombs.com/og-trophy.jpg';

// Same launch moment the homepage countdown uses (1 Jan 2027 00:00 UTC).
// Keep in sync with LEAGUE_LAUNCH_MS in pages/index.jsx.
const LEAGUE_LAUNCH_MS = Date.UTC(2027, 0, 1, 0, 0, 0);

// Mirrors the six categories on the homepage / leaderboard.
const CATEGORIES = [
  { key: 'mens',     label: 'Men',               note: `Ages 17–54 · handicap under ${HIGH_HCP_THRESHOLD}` },
  { key: 'mens_hcp', label: 'Men High Handicap', note: `Ages 17–54 · handicap ${HIGH_HCP_THRESHOLD}+` },
  { key: 'womens',   label: 'Women',             note: 'Any age · any handicap' },
  { key: 'under12',  label: '13 & Under',        note: 'Age 13 and under' },
  { key: 'youth',    label: 'Youth (14–16)',     note: 'Ages 14–16' },
  { key: 'senior',   label: 'Senior (55+)',      note: 'Age 55 and over' },
];

const STEPS = [
  { n: '01', title: 'Register free', text: 'Create your player profile and pick the category you play in. It costs nothing to enter.' },
  { n: '02', title: 'Submit one drive a week', text: 'Send in your drive each week with a photo of the screen showing the distance.' },
  { n: '03', title: 'Win your category', text: 'Lead your category when the 13 weeks end and the trophy is yours, with your name etched on it.' },
];

// Own 1-second timer so only the four boxes re-render each second. Starts null so
// server render and first paint never mismatch on hydration (same approach as the homepage).
function Countdown() {
  const [nowMs, setNowMs] = useState(null);
  useEffect(() => {
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = nowMs == null ? null : Math.max(0, LEAGUE_LAUNCH_MS - nowMs);
  const parts = left == null ? [null, null, null, null] : [
    Math.floor(left / 86400000),
    Math.floor(left / 3600000) % 24,
    Math.floor(left / 60000) % 60,
    Math.floor(left / 1000) % 60,
  ];
  return (
    <div style={{display:'flex',gap:'clamp(20px,4vw,36px)',flexWrap:'wrap',marginBottom:28}} aria-live="off">
      {['Days','Hours','Min','Sec'].map((label, i) => (
        <div key={label}>
          <div style={{fontFamily:SANS,fontSize:'clamp(32px,6vw,52px)',fontWeight:700,color:'#fff',lineHeight:1,letterSpacing:-1,fontVariantNumeric:'tabular-nums'}}>{parts[i] == null ? '--' : String(parts[i]).padStart(2,'0')}</div>
          <div style={{fontFamily:SANS,fontSize:12,color:'rgba(255,255,255,0.6)',marginTop:6}}>{label}</div>
        </div>
      ))}
    </div>
  );
}

export default function TrophyPage() {
  const router = useRouter();
  const [leagueLive, setLeagueLive] = useState(false);
  useEffect(() => {
    const check = () => setLeagueLive(Date.now() >= LEAGUE_LAUNCH_MS);
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, []);

  // Category winners of finished (frozen) championships, grouped per competition, newest first
  const [past, setPast] = useState([]);
  useEffect(() => {
    fetch('/api/championship/winners')
      .then(r => (r.ok ? r.json() : { winners: [] }))
      .then(d => {
        const groups = {};
        (d.winners || []).forEach(w => {
          const comp = `RB ${w.season_year} Comp ${w.championship_index}/4`;
          const ci = CHAMPIONSHIP_CATEGORIES.findIndex(c => c.id === w.category_id);
          (groups[comp] = groups[comp] || []).push({
            ci, category: ci >= 0 ? CHAMPIONSHIP_CATEGORIES[ci].label : w.category_id, name: w.player_name,
            result: `${w.points} pts \u00b7 best ${w.best_dist} ${DIST_UNIT}`,
          });
        });
        setPast(Object.keys(groups).map(comp => ({ comp, winners: groups[comp].sort((a, b) => a.ci - b.ci) })));
      })
      .catch(() => {});
  }, []);

  const track = (name, location) => {
    if (typeof window !== 'undefined' && window.gtag) window.gtag('event', name, { event_category: 'engagement', location });
  };
  const goRegister = location => { track('trophy_register_click', location); router.push(leagueLive ? '/submit' : '/register'); };

  const title = 'The 2027 Trophy | Ripping Bombs';
  const description = 'The trophy for the Ripping Bombs 2027 Golf Simulator League. Six categories, one trophy each, etched with the winner\u2019s name and shown on their player profile.';

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description}/>
        <link key="canonical" rel="canonical" href={PAGE_URL}/>
        <meta property="og:title" content={title}/>
        <meta property="og:description" content={description}/>
        <meta property="og:image" content={OG_IMAGE}/>
        <meta property="og:image:width" content="1200"/>
        <meta property="og:image:height" content="630"/>
        <meta property="og:url" content={PAGE_URL}/>
        <meta property="og:type" content="website"/>
        <meta property="og:site_name" content="Ripping Bombs"/>
        <meta name="twitter:card" content="summary_large_image"/>
        <meta name="twitter:title" content={title}/>
        <meta name="twitter:description" content={description}/>
        <meta name="twitter:image" content={OG_IMAGE}/>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          url: PAGE_URL,
          description,
          primaryImageOfPage: { '@type': 'ImageObject', url: 'https://www.rippingbombs.com' + TROPHY_SRC },
          isPartOf: { '@type': 'WebSite', name: 'Ripping Bombs', url: 'https://www.rippingbombs.com/' },
        }) }}/>
      </Head>

      <div className="rb-trophy" style={{animation:'fi .4s ease'}}>

        {/* HERO */}
        <div style={{position:'relative',overflow:'hidden'}}>
          <div style={{position:'absolute',inset:0,pointerEvents:'none',background:'radial-gradient(ellipse 55% 75% at 70% 38%, rgba(255,255,255,0.10), rgba(255,255,255,0) 70%)'}}/>
          <div className="rb-tp-grid" style={{...WRAP,position:'relative',padding:'clamp(36px,6vw,80px) 24px clamp(40px,6vw,72px)'}}>

            <div className="rb-tp-copy">
              <div style={{display:'inline-flex',alignItems:'center',gap:8,fontFamily:SANS,fontSize:13,fontWeight:600,color:'#fff',background:'rgba(255,255,255,0.12)',borderRadius:999,padding:'6px 14px',marginBottom:18}}>
                <span style={{width:8,height:8,borderRadius:'50%',background:ORG}}/>
                2027 Golf Simulator League
              </div>
              <h1 style={{fontFamily:SANS,fontSize:'clamp(40px,7vw,76px)',fontWeight:800,color:'#fff',lineHeight:1.02,letterSpacing:-2,margin:'0 0 16px',maxWidth:620}}>
                Put your name on it.
              </h1>
              <p style={{fontFamily:SANS,fontSize:17,color:'rgba(255,255,255,0.78)',maxWidth:480,margin:'0 0 24px',lineHeight:1.6}}>
                Win your category and the trophy is etched with your name and shown on your Ripping Bombs profile.
              </p>
              {leagueLive ? (
                <p style={{fontFamily:SANS,fontSize:17,color:'rgba(255,255,255,0.78)',maxWidth:480,margin:'0 0 28px',lineHeight:1.6}}>
                  The 2027 season is under way. Submit one drive a week and climb your category.
                </p>
              ) : (
                <>
                  <p style={{fontFamily:SANS,fontSize:14,fontWeight:600,color:'rgba(255,255,255,0.6)',margin:'0 0 14px'}}>The league starts in</p>
                  <Countdown/>
                </>
              )}
              <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
                <button onClick={() => goRegister('trophy_hero')} style={btnPrimary}>
                  {leagueLive ? 'Submit your drive' : 'Register free'}
                </button>
                <button onClick={() => { track('trophy_how_it_works_click', 'trophy_hero'); router.push('/2027-championship'); }} style={btnGhost}>
                  How the league works
                </button>
              </div>
            </div>

            <div className="rb-tp-stage">
              <div className="rb-tp-glow" aria-hidden="true"/>
              <div className="rb-tp-tro">
                <img src={TROPHY_SRC} width={TROPHY_W} height={TROPHY_H} decoding="async"
                  alt="The Ripping Bombs 2027 trophy: a twisted chrome flame with magenta light lines on a black base"/>
              </div>
              <div className="rb-tp-floor" aria-hidden="true"/>
              <div style={{position:'relative',marginTop:18,fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,letterSpacing:0.4}}>
                {TROPHY_COMP} trophy
              </div>
            </div>

          </div>
        </div>

        {/* CATEGORIES */}
        <div style={{padding:`${SECTION_TOP} 0 0`}}>
          <div style={WRAP}>
            <div style={{marginBottom:28}}>
              <h2 style={H2}>Six categories. Six trophies.</h2>
              <p style={LEAD}>Every category has its own winner. Find yours and take it.</p>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(min(100%,300px),1fr))',gap:16}}>
              {CATEGORIES.map((c, i) => (
                <div key={c.key} className="rb-tp-card" style={{position:'relative',border:`1px solid ${BDR}`,borderRadius:R_CARD,background:BG2,padding:'20px 22px 22px'}}>
                  <div style={{fontFamily:SANS,fontSize:13,fontWeight:700,color:ORG,fontVariantNumeric:'tabular-nums'}}>{String(i + 1).padStart(2, '0')}</div>
                  <div style={{fontFamily:SANS,fontSize:22,fontWeight:700,color:TXT,marginTop:8,letterSpacing:-0.3}}>{c.label}</div>
                  <div style={{fontFamily:SANS,fontSize:14,color:MUT,marginTop:6,lineHeight:1.5}}>{c.note}</div>
                </div>
              ))}
            </div>
            <Link href="/leaderboard" style={textLink}>See the full leaderboard</Link>
          </div>
        </div>

        {/* HOW TO WIN */}
        <div style={{padding:`${SECTION_TOP} 0 0`}}>
          <div style={WRAP}>
            <div style={{marginBottom:28}}>
              <h2 style={H2}>How to win it</h2>
              <p style={LEAD}>Free to enter, open to anyone with a simulator, anywhere in the world.</p>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:16}}>
              {STEPS.map(s => (
                <div key={s.n} style={{border:`1px solid ${BDR}`,borderRadius:R_CARD,background:BG2,padding:'22px 24px 26px'}}>
                  <div style={{fontFamily:SANS,fontSize:13,fontWeight:700,color:ORG}}>{s.n}</div>
                  <div style={{fontFamily:SANS,fontSize:20,fontWeight:700,color:TXT,margin:'8px 0 8px',letterSpacing:-0.3}}>{s.title}</div>
                  <div style={{fontFamily:SANS,fontSize:15,color:MUT,lineHeight:1.6}}>{s.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ON YOUR PROFILE */}
        <div style={{padding:`${SECTION_TOP} 0 0`}}>
          <div style={WRAP}>
            <div style={{...panel,padding:'clamp(28px,5vw,56px)',display:'flex',flexWrap:'wrap',alignItems:'center',gap:'clamp(28px,5vw,56px)'}}>
              <div style={{flex:'1 1 320px',minWidth:0}}>
                <div style={{display:'flex',alignItems:'center',gap:8,fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:12}}>
                  <span style={{width:8,height:8,borderRadius:'50%',background:ORG}}/>
                  Yours to show off
                </div>
                <h2 style={{...H2,fontSize:'clamp(28px,4vw,44px)',marginBottom:14}}>Your trophy, on your profile</h2>
                <p style={{...LEAD,margin:0,maxWidth:480}}>
                  Win your category and the trophy appears on your player profile for everyone to see, with your name etched on the plaque.
                </p>
              </div>
              <div style={{flex:'1 1 300px',maxWidth:420,width:'100%',position:'relative',border:`1px solid ${BDR}`,borderRadius:R_CARD,background:'rgba(255,255,255,0.03)',padding:20}}>
                <div style={{position:'absolute',top:-10,right:16,background:BG2,padding:'1px 10px',fontFamily:SANS,fontSize:11,fontWeight:600,color:DIM,letterSpacing:0.8,textTransform:'uppercase'}}>Sample profile</div>
                <div style={{display:'flex',alignItems:'center',gap:14}}>
                  <div style={{width:48,height:48,borderRadius:'50%',border:`1px solid ${BDR}`,background:'rgba(255,255,255,0.06)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:SANS,fontSize:15,fontWeight:700,color:MUT}}>YN</div>
                  <div>
                    <div style={{fontFamily:SANS,fontSize:18,fontWeight:700,color:TXT}}>Your Name</div>
                    <div style={{fontFamily:SANS,fontSize:13,color:MUT}}>Ripping Bombs player</div>
                  </div>
                </div>
                <div style={{display:'flex',alignItems:'center',gap:16,marginTop:18,padding:14,borderRadius:R_CARD,border:`1px solid ${BDR}`,background:'rgba(255,255,255,0.04)'}}>
                  <img src={TROPHY_SRC} width={TROPHY_W} height={TROPHY_H} loading="lazy" decoding="async" alt=""
                    style={{height:96,width:'auto',flexShrink:0,filter:'drop-shadow(0 8px 10px rgba(0,0,0,0.6))'}}/>
                  <div>
                    <div style={{fontFamily:SANS,fontSize:12,fontWeight:700,color:ORG,letterSpacing:0.6,textTransform:'uppercase'}}>Champion</div>
                    <div style={{fontFamily:SANS,fontSize:18,fontWeight:700,color:TXT,marginTop:4}}>{CATEGORIES[0].label} champion</div>
                    <div style={{fontFamily:SANS,fontSize:13,color:MUT,marginTop:4}}>{TROPHY_COMP}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* PAST CHAMPIONS — fills from the frozen winners table */}
        {past.length > 0 && (
          <div style={{padding:`${SECTION_TOP} 0 0`}}>
            <div style={WRAP}>
              <div style={{marginBottom:20}}>
                <h2 style={H2}>Past champions</h2>
              </div>
              {past.map(p => (
                <div key={p.comp} style={{marginBottom:24}}>
                  <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:8}}>{p.comp}</div>
                  <div style={{borderTop:`1px solid ${BDR}`}}>
                    {p.winners.map(w => (
                      <div key={w.category} style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',padding:'16px 0',borderBottom:`1px solid ${BDR}`,fontFamily:SANS}}>
                        <div style={{fontSize:17,fontWeight:600,color:TXT}}>
                          {w.href ? <Link href={w.href} style={{color:TXT,textDecoration:'none'}}>{w.name}</Link> : w.name}
                          <span style={{color:MUT,fontWeight:500}}> · {w.category}</span>
                        </div>
                        {w.result && <div style={{fontSize:14,color:MUT}}>{w.result}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BOTTOM CTA */}
        <div style={{padding:`clamp(56px,8vw,112px) 0 clamp(56px,8vw,96px)`}}>
          <div style={WRAP}>
            <div style={{...panel,padding:'clamp(32px,6vw,64px) clamp(20px,4vw,48px)',display:'flex',flexDirection:'column',alignItems:'center',textAlign:'center'}}>
              <h2 style={H2}>Who{'\u2019'}s taking it?</h2>
              <p style={{...LEAD,margin:'12px auto 28px',maxWidth:460}}>
                {leagueLive ? 'The season is live. Submit your drive and start climbing.' : 'Register free now and be on the leaderboard from day one.'}
              </p>
              <div style={{display:'flex',gap:12,flexWrap:'wrap',justifyContent:'center'}}>
                <button onClick={() => goRegister('trophy_bottom_cta')} style={btnPrimary}>
                  {leagueLive ? 'Submit your drive' : 'Register free'}
                </button>
                <button onClick={() => { track('trophy_how_it_works_click', 'trophy_bottom_cta'); router.push('/2027-championship'); }} style={{...btnGhost,background:'transparent',border:`1px solid ${BDR}`}}>
                  How the league works
                </button>
              </div>
            </div>
          </div>
        </div>

      </div>

      <style jsx>{`
        .rb-tp-grid { display: grid; grid-template-columns: minmax(0,1.05fr) minmax(0,0.95fr); gap: clamp(24px,5vw,72px); align-items: center; }
        .rb-tp-stage { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; min-height: 420px; }
        .rb-tp-glow { position: absolute; left: 50%; top: 46%; width: 120%; height: 110%; transform: translate(-50%,-50%); pointer-events: none;
          background: radial-gradient(closest-side, rgba(255,255,255,0.13), rgba(255,255,255,0) 100%); }
        .rb-tp-tro { position: relative; z-index: 1; height: clamp(320px,46vw,580px); aspect-ratio: 466 / 979;
          -webkit-box-reflect: below 2px linear-gradient(to bottom, rgba(255,255,255,0.16), rgba(255,255,255,0) 11%); }
        .rb-tp-tro img { display: block; width: 100%; height: 100%; filter: drop-shadow(0 26px 24px rgba(0,0,0,0.6)); }
        /* slow highlight sweep, clipped to the trophy's own shape */
        .rb-tp-tro::after { content: ""; position: absolute; inset: 0; pointer-events: none; mix-blend-mode: soft-light;
          background: linear-gradient(105deg, transparent 42%, rgba(255,255,255,0.95) 50%, transparent 58%); background-size: 300% 100%; background-position: 130% 0;
          -webkit-mask-image: url(/trophy/trophy-2027.webp); mask-image: url(/trophy/trophy-2027.webp); -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
          animation: rbTpSweep 9s ease-in-out infinite; }
        @keyframes rbTpSweep { 0%,18% { background-position: 130% 0; } 62%,100% { background-position: -30% 0; } }
        .rb-tp-floor { position: absolute; left: 50%; bottom: 34px; width: 70%; height: 30px; transform: translateX(-50%); pointer-events: none;
          background: radial-gradient(ellipse 50% 50% at 50% 50%, rgba(255,255,255,0.14), rgba(255,255,255,0) 75%); }
        .rb-tp-card { transition: border-color .2s; }
        .rb-tp-card:hover { border-color: rgba(255,255,255,0.22) !important; }
        @media (max-width: 860px) {
          .rb-tp-grid { grid-template-columns: minmax(0,1fr); }
          .rb-tp-stage { order: -1; min-height: 0; }
          .rb-tp-tro { height: clamp(280px,70vw,360px); }
          .rb-tp-floor { bottom: 30px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .rb-tp-tro::after { animation: none; opacity: 0; }
          .rb-tp-card { transition: none; }
        }
      `}</style>
    </>
  );
}

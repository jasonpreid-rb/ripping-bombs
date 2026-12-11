import Head from 'next/head';
import Link from 'next/link';
import { useState, useRef, useEffect, cloneElement } from 'react';
import { useRouter } from 'next/router';
import { ORG, MUT, TXT, BG2, BDR, DIM, SANS, DISP, nameToSlug } from '../lib/constants';
import { fmtDate } from '../lib/constants';
import EmailSignup from '../components/EmailSignup';
import { countryFlag } from '../components/UI';
import PlayerAvatar from '../components/PlayerAvatar';
import { HIGH_HCP_THRESHOLD, viewForEntry } from '../lib/categories';
import InstantRankWidget from '../components/InstantRankWidget';

// ── TeeClaw sponsor banner (all-time section) ─────────────────────────────────
// Colours sampled by eye from the Tee Claw lanyard-pack bag — tweak here if needed.
// TEECLAW_LOGO: set to a cropped, text-only logo (e.g. '/teeclaw-wordmark.png'
// in /public) to show it in the banner beside the tagline.
const TC_GREEN = '#0B8A2A';   // bag green
const TC_GREEN_DK = '#064D17';
const TC_YELLOW = '#F5D90A'; // bag yellow
const TC_LINK = 'https://teeclaw.com/rippingbombs';
const TEECLAW_LOGO = null;

// ── Instant rank widget lives in components/InstantRankWidget.jsx (replaced the old percentile calculator that was here) ──────────
// ── Real drives: proof-photo grid ───────────────────────────────────────────────
// Shows the latest eligible proof photos (screens showing the distance) so visitors
// can see real, manually submitted activity. The list comes from getStaticProps
// (lib/homepagePhotos.js decides eligibility); each image loads from
// /api/entry-photo/[id]. Renders nothing when there are no photos.
function DrivePhotoGrid({ items, cvt, unitLbl }) {
  const [openId, setOpenId] = useState(null);
  useEffect(() => {
    if (!openId) return;
    const onKey = e => { if (e.key === 'Escape') setOpenId(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId]);
  if (!items || !items.length) return null;

  const labelOf = it => viewForEntry(it).label;
  const metaOf = it => [labelOf(it), it.date ? fmtDate(it.date) : ''].filter(Boolean).join(' · ');
  const open = items.find(it => it.id === openId);

  return (
    <div style={{background:'#0b0b0b',borderBottom:`1px solid ${BDR}`,padding:'clamp(36px,6vw,56px) 20px'}}>
      <div style={{maxWidth:1100,margin:'0 auto'}}>
        <div style={{textAlign:'center',marginBottom:26}}>
          <div style={{fontFamily:SANS,fontSize:10,fontWeight:700,letterSpacing:3,color:ORG,textTransform:'uppercase',marginBottom:10}}>Proof</div>
          <h2 style={{fontFamily:DISP,fontSize:'clamp(26px,4vw,38px)',color:TXT,letterSpacing:1,lineHeight:1,margin:'0 0 10px',fontWeight:400}}>REAL DRIVES, SUBMITTED BY REAL PLAYERS</h2>
          <p style={{fontFamily:SANS,fontSize:14,color:MUT,maxWidth:520,margin:'0 auto',lineHeight:1.6}}>
            Every drive on the leaderboard comes with a photo of the screen showing the distance. Here are the latest.
          </p>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(min(100%,300px),1fr))',gap:12}}>
          {items.map(it => (
            <button key={it.id} type="button" onClick={() => setOpenId(it.id)}
              style={{position:'relative',display:'block',padding:0,border:`1px solid ${BDR}`,background:'#111',cursor:'zoom-in',overflow:'hidden',textAlign:'left',aspectRatio:'4 / 3'}}>
              <img src={`/api/entry-photo/${it.id}`} loading="lazy" decoding="async"
                alt={`Photo evidence of a ${cvt(it.dist)} ${unitLbl} drive`}
                style={{width:'100%',height:'100%',objectFit:'cover',display:'block'}}/>
              <div style={{position:'absolute',left:0,right:0,bottom:0,padding:'28px 12px 10px',background:'linear-gradient(to top, rgba(0,0,0,0.85), rgba(0,0,0,0))'}}>
                <div style={{display:'flex',alignItems:'baseline',gap:4}}>
                  <span style={{fontFamily:DISP,fontSize:26,color:'#fff',letterSpacing:.5,lineHeight:1}}>{cvt(it.dist)}</span>
                  <span style={{fontFamily:SANS,fontSize:11,color:'rgba(255,255,255,0.7)'}}>{unitLbl}</span>
                  {it.country && <span title={it.country} style={{marginLeft:'auto',lineHeight:0}}>{cloneElement(countryFlag(it.country),{style:{width:18,height:13,objectFit:'cover',borderRadius:2,display:'block'}})}</span>}
                </div>
                <div style={{fontFamily:SANS,fontSize:11,color:'rgba(255,255,255,0.65)',marginTop:3}}>{metaOf(it)}</div>
              </div>
            </button>
          ))}
        </div>
        <div style={{textAlign:'center',marginTop:22}}>
          <Link href="/leaderboard" style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:TXT,textDecoration:'none',borderBottom:`1px solid ${BDR}`,paddingBottom:2}}>See the full leaderboard →</Link>
        </div>
      </div>

      {open && (
        <div role="dialog" aria-modal="true" aria-label="Proof photo" onClick={() => setOpenId(null)}
          style={{position:'fixed',inset:0,zIndex:500,background:'rgba(0,0,0,0.88)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:20,cursor:'zoom-out'}}>
          <img src={`/api/entry-photo/${open.id}`} alt={`Photo evidence of a ${cvt(open.dist)} ${unitLbl} drive`}
            style={{maxWidth:'min(94vw,900px)',maxHeight:'80vh',objectFit:'contain',border:`1px solid ${BDR}`}}/>
          <div style={{fontFamily:SANS,fontSize:13,color:'rgba(255,255,255,0.8)',marginTop:12}}>
            {cvt(open.dist)} {unitLbl} · {metaOf(open)}
          </div>
          <button type="button" onClick={() => setOpenId(null)}
            style={{marginTop:14,background:'transparent',border:'1px solid rgba(255,255,255,0.3)',color:'#fff',fontFamily:SANS,fontSize:12,fontWeight:600,letterSpacing:1,padding:'8px 18px',cursor:'pointer',textTransform:'uppercase'}}>Close</button>
        </div>
      )}
    </div>
  );
}

// ── Hero countdown ───────────────────────────────────────────────────────────
// Owns its own 1-second timer so only these four boxes re-render each second.
// (Ticking in the page component re-rendered the whole homepage every second,
// which reset the category rows' scroll position.) Starts null so the server
// render and first paint never show a time that would mismatch on hydration.
function HeroCountdown() {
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
    <div style={{display:'flex',gap:'clamp(6px,2vw,12px)',justifyContent:'center',flexWrap:'wrap',marginBottom:22}} aria-live="off">
      {['Days','Hours','Min','Sec'].map((label, i) => (
        <div key={label} style={{minWidth:'clamp(64px,16vw,92px)',background:'rgba(0,0,0,0.45)',border:'1px solid rgba(255,0,144,0.4)',padding:'12px 6px 8px',textAlign:'center'}}>
          <div style={{fontFamily:DISP,fontSize:'clamp(34px,8vw,56px)',color:'#fff',lineHeight:1,letterSpacing:1}}>{parts[i] == null ? '--' : String(parts[i]).padStart(2,'0')}</div>
          <div style={{fontFamily:SANS,fontSize:10,fontWeight:700,letterSpacing:2,color:ORG,textTransform:'uppercase',marginTop:6}}>{label}</div>
        </div>
      ))}
    </div>
  );
}

// ── Infinite-loop horizontal scroll row (category cards) ─────────────────────
// Renders `items` 3x back-to-back, starts scrolled into the middle copy, and
// silently snaps scrollLeft back by one set-width whenever it nears either
// end — so continuous scrolling in either direction loops forever. Native
// scrollbar is hidden; a fading arrow hint on the right edge prompts the
// user to scroll and disappears on their first interaction. Touch/trackpad
// keeps native momentum scrolling; mouse users get click-and-drag panning,
// since hiding the scrollbar removes their only other way to scroll.
// The first and third copies exist purely so the loop has room to scroll
// into — they're marked aria-hidden and removed from tab order so crawlers
// and screen readers only ever see the single real (middle) copy, instead
// of the same leaderboard content 3x.
function InfiniteScrollRow({ items, renderItem, bg, cardWidth = 210, gap = 10 }) {
  const scrollRef = useRef(null);
  const [showHint, setShowHint] = useState(true);
  const loopItems = [0, 1, 2].flatMap(set => items.map(item => ({ ...item, __set: set })));
  const drag = useRef({ isDown:false, startX:0, startScrollLeft:0, moved:false });

  // Exact distance between the same card in two consecutive copies, measured from
  // the DOM so it includes the gaps (scrollWidth / 3 was a few px out, which made
  // the loop jump slightly each time it wrapped).
  function getSetWidth(el) {
    const row = el.firstElementChild;
    const n = items.length;
    if (!row || n === 0 || row.children.length <= n) return el.scrollWidth / 3;
    return row.children[n].offsetLeft - row.children[0].offsetLeft;
  }

  // Start in the middle copy. Keyed on WHICH cards are shown (their keys), not on
  // the `items` array itself: the parent builds a fresh array on every render, so
  // depending on it threw the row back to the start whenever the page re-rendered.
  const itemSig = items.map(i => i.key).join('|');
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = getSetWidth(el);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemSig]);

  // Loop-reset only — hint visibility is handled separately by real user
  // interaction, since this programmatic scrollLeft assignment above also
  // fires 'scroll' events and would otherwise hide the hint before it's seen.
  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const setWidth = getSetWidth(el);
    if (el.scrollLeft < setWidth * 0.5) {
      el.scrollLeft += setWidth;
    } else if (el.scrollLeft > setWidth * 1.5) {
      el.scrollLeft -= setWidth;
    }
  }

  function dismissHint() {
    setShowHint(false);
  }

  function handlePointerDown(e) {
    if (e.pointerType !== 'mouse') { dismissHint(); return; } // touch: native scroll handles it
    const el = scrollRef.current;
    drag.current = { isDown:true, startX:e.clientX, startScrollLeft: el.scrollLeft, moved:false, pointerId:e.pointerId };
    el.style.cursor = 'grabbing';
    // Deliberately NOT calling setPointerCapture here. Capturing on every
    // mousedown — even a plain click — makes the browser retarget the click
    // event to this container instead of the card underneath, so the card's
    // own onClick never fires. Capture is applied lazily in handlePointerMove
    // only once real dragging is detected.
  }

  function handlePointerMove(e) {
    if (e.pointerType !== 'mouse' || !drag.current.isDown) return;
    const el = scrollRef.current;
    const dx = e.clientX - drag.current.startX;
    if (Math.abs(dx) > 3 && !drag.current.moved) {
      drag.current.moved = true;
      el.setPointerCapture?.(e.pointerId); // now it's a real drag — capture so it tracks outside the row too
    }
    if (drag.current.moved) el.scrollLeft = drag.current.startScrollLeft - dx;
    dismissHint();
  }

  function endDrag(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    drag.current.isDown = false;
    const el = scrollRef.current;
    if (el) {
      el.style.cursor = 'grab';
      if (e.pointerId != null && el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
    }
  }

  function handleClickCapture(e) {
    // Suppress the click that follows a drag so cards don't get navigated to
    // when the user was just panning the row.
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = false;
    }
  }

  return (
    <div style={{position:'relative'}}>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={handleClickCapture}
        onTouchStart={dismissHint}
        className="rb-scroll-row"
        style={{overflowX:'auto',WebkitOverflowScrolling:'touch',marginLeft:-18,marginRight:-18,paddingLeft:18,paddingRight:18,cursor:'grab',touchAction:'pan-x pan-y'}}
      >
        <div style={{display:'flex',alignItems:'stretch',gap}}>
          {loopItems.map((item,i)=>(
            <div key={`${item.key}-${i}`} aria-hidden={item.__set!==1} tabIndex={item.__set!==1?-1:undefined} style={{flex:`0 0 ${cardWidth}px`,minWidth:0,display:'flex'}}>
              {renderItem(item)}
            </div>
          ))}
          {showHint && (
            // position:sticky *inside* the scrolling row anchors this to the
            // true visible right edge of the scroll viewport itself, so it
            // can't drift out of alignment the way a plain absolutely-
            // positioned sibling (measured against a differently-sized
            // outer wrapper) could.
            <div aria-hidden style={{position:'sticky',right:0,alignSelf:'stretch',width:0,flexShrink:0,zIndex:2,pointerEvents:'none'}}>
              <div style={{position:'absolute',top:'50%',right:14,transform:'translateY(-50%)',width:44,height:44,borderRadius:'50%',background:'rgba(20,20,20,0.55)',border:'1px solid rgba(255,255,255,0.25)',backdropFilter:'blur(4px)',WebkitBackdropFilter:'blur(4px)',display:'flex',alignItems:'center',justifyContent:'center',boxShadow:'0 4px 14px rgba(0,0,0,0.45)',animation:'rbArrowPulse 1.6s ease-in-out infinite'}}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.95)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 6 15 12 9 18"/></svg>
              </div>
            </div>
          )}
        </div>
      </div>
      <style jsx>{`
        .rb-scroll-row::-webkit-scrollbar { display: none; }
        .rb-scroll-row { scrollbar-width: none; -ms-overflow-style: none; }
        @keyframes rbArrowPulse {
          0%, 100% { opacity: 0.55; transform: translate(0,-50%); }
          50% { opacity: 1; transform: translate(4px,-50%); }
        }
      `}</style>
    </div>
  );
}

// ── Empty-category state: turns "nobody yet" into an invitation ───────────────
// Shown in a category card when it has no entries (the card already names the
// category above it). Deliberately quiet: neutral type and a hairline outline
// button that only picks up the brand pink on hover, so a row of empty cards
// doesn't shout. The button goes straight to submitting a drive and stops the
// click so it doesn't also open the whole category leaderboard.
function EmptySlot({ weekly }) {
  return (
    <div className="rb-empty-slot" style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',textAlign:'center',gap:10,padding:'18px 10px'}}>
      {/* Weekly cards skip the headline: the invitation line below says it all. */}
      {!weekly && (
        <>
          <div style={{fontFamily:SANS,fontSize:11,fontWeight:600,letterSpacing:2,color:TXT,textTransform:'uppercase',lineHeight:1.4}}>
            No one has set the mark
          </div>
          <div style={{width:24,height:1,background:BDR}} />
        </>
      )}
      <div style={{fontFamily:SANS,fontSize:12,color:MUT,lineHeight:1.55,maxWidth:200}}>
        {weekly ? 'Post a drive now and you lead the board.' : 'Post a drive and your name goes first.'}
      </div>
      <Link
        href="/submit"
        onClick={e => { e.stopPropagation(); if (typeof window !== 'undefined' && window.gtag) window.gtag('event', 'homepage_empty_slot_click', { event_category: 'engagement', section: weekly ? 'weekly' : 'all_time' }); }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = ORG; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.22)'; }}
        style={{fontFamily:SANS,fontSize:10.5,fontWeight:600,letterSpacing:1.5,color:TXT,background:'transparent',border:'1px solid rgba(255,255,255,0.22)',padding:'8px 16px',textDecoration:'none',textTransform:'uppercase',transition:'border-color .15s'}}>
        Post a drive
      </Link>
    </div>
  );
}

// Show the weekly category leaders section on the homepage.
const SHOW_WEEKLY_LEADERS = true;

// 2027 Golf Simulator League launch: 1 Jan 2027 00:00 UTC (the same UTC calendar the
// season/tournament dates use). The hero counts down to this moment and flips itself
// to the "live" version when it passes, so no deploy is needed on the day.
const LEAGUE_LAUNCH_MS = Date.UTC(2027, 0, 1, 0, 0, 0);

// Show the "Registered Clubs & Venues" block on the homepage (flip to true to restore).
const SHOW_REGISTERED_VENUES = false;

// Weekly and all-time rows currently look identical on purpose: same pink
// category labels and section eyebrows, same card border. This is the one
// place to change if you ever want them to differ (e.g. give all_time an
// accent of MUT and a border of BDR for a neutral "hall of records" look).
const VIEW_THEME = {
  weekly:   { accent: ORG, border: 'rgba(255,0,144,0.28)' },
  all_time: { accent: ORG, border: 'rgba(255,0,144,0.28)' },
};

export default function HomePage({ entries: propEntries=[], orgs: propOrgs=[], setDetEnt, cvt, unitLbl, staticEntries=[], staticOrgs=[], drivePhotos=[] }) {
  const entries = staticEntries.length ? staticEntries : propEntries;
  const orgs = staticOrgs.length ? staticOrgs : propOrgs;
  const router = useRouter();
  const approvedOrgs = orgs.filter(o=>o.status==='approved');
  const [openFaq, setOpenFaq] = useState(null);

  // Hero video: desktop/tablet only (≥768px) — on mobile it never even
  // mounts, so there's no video request, decode, or battery/data cost at
  // all, just the (much lighter) poster image as a CSS background. Starts
  // false so SSR/first paint never renders the <video> tag, then syncs to
  // the real viewport on mount.
  const [showHeroVideo, setShowHeroVideo] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    setShowHeroVideo(mq.matches);
    const onChange = e => setShowHeroVideo(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Has the league launched? Checked every 30s and only changes state at the moment
  // of launch (React skips the re-render when the value is unchanged), so the page
  // is not re-rendered every second. The ticking itself lives in <HeroCountdown/>.
  const [leagueLive, setLeagueLive] = useState(false);
  useEffect(() => {
    const check = () => setLeagueLive(Date.now() >= LEAGUE_LAUNCH_MS);
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, []);

  const orgFor = id => orgs.find(o=>o.id===id);

  // Monday-start week boundary — must match the dashboard's getWeekStart/getWeekEnd
  // exactly, or entries near the week edge will show on one page and not the other.
  const getWeekStart = (date = new Date()) => {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    const day = d.getDay(); // 0=Sun, 1=Mon, ...
    const diff = (day === 0 ? -6 : 1) - day;
    d.setDate(d.getDate() + diff);
    return d;
  };
  const getWeekEnd = (weekStart) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 7);
    return d;
  };

  const now = new Date();
  const weekStart = getWeekStart(now);
  const weekEnd = getWeekEnd(weekStart);
  // Display label, e.g. "Week of 10 Aug" — replaces the old arbitrary week-number scheme
  const currentWeekLabel = `Week of ${weekStart.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  // Drives flagged "more evidence required" are left out of the leaders, records and counts.
  const approved = entries.filter(e => !e.evidence_required && approvedOrgs.find(o => o.id === e.orgId));

  // One row per player (their best drive), so the same player can't fill two
  // of the top three places. Key is orgId + player name, matching the
  // leaderboard's own de-duplication.
  const bestPerPlayer = (list) => {
    const best = {};
    list.forEach(e => {
      const k = `${e.orgId}|${String(e.player || '').trim().toLowerCase()}`;
      if (!best[k] || Number(e.dist) > Number(best[k].dist)) best[k] = e;
    });
    return Object.values(best);
  };

  const CATEGORIES = [
    // Men are split at HIGH_HCP_THRESHOLD; Women are one category at any handicap and any age.
    { key:'mens',       label:'Men',                  filter: e => e.gender==='male'   && Number(e.age)>=17 && Number(e.age)<=54 && Number(e.hcp)<HIGH_HCP_THRESHOLD  },
    { key:'mens_hcp',   label:'Men High Handicap',    filter: e => e.gender==='male'   && Number(e.age)>=17 && Number(e.age)<=54 && Number(e.hcp)>=HIGH_HCP_THRESHOLD },
    { key:'womens',     label:'Women',                filter: e => e.gender==='female' },
    { key:'under12',    label:'13 & Under',            filter: e => Number(e.age) < 14 },
    { key:'youth',      label:'Youth (14–16)',         filter: e => Number(e.age) >= 14 && Number(e.age) <= 16 },
    { key:'senior',     label:'Senior (55+)',         filter: e => Number(e.age) >= 55 },
  ];

  const weeklyLeaders = CATEGORIES.map(cat => {
    const top3 = bestPerPlayer(
      approved
        .filter(e => {
          const d = new Date(e.date);
          return d >= weekStart && d < weekEnd;
        })
        .filter(cat.filter)
    ).sort((a,b) => Number(b.dist) - Number(a.dist)).slice(0,3);
    return { ...cat, top3 };
  });

  const allTimeLeaders = CATEGORIES.map(cat => {
    const top3 = bestPerPlayer(approved.filter(cat.filter)).sort((a,b) => Number(b.dist) - Number(a.dist)).slice(0,3);
    return { ...cat, top3 };
  });

  const faqs = [
    {q:'What is Ripping Bombs?',a:"Ripping Bombs is a global registry of longest drives from golf tournaments, events, and simulator sessions around the world — creating a unified leaderboard of the game's biggest hitters."},
    {q:'Who can register and submit?',a:"Anyone. Golf clubs, tournament organisers, driving ranges, and individual golfers with simulator access can all register for free and submit their longest drives to the global leaderboard."},
    {q:'Why should golf courses get involved?',a:"Courses benefit by turning one of golf's most exciting moments — the longest drive — into an ongoing attraction. Run official 'Big Hitter' competitions, increase engagement, attract younger golfers, and be featured as an official Ripping Bombs location."},
    {q:'Why should tournament organisers participate?',a:'Event organisers get an always-on longest drive leaderboard, increased player engagement, shareable results for social media, additional sponsorship opportunities, and a digital footprint beyond the tournament weekend.'},
    {q:'Can I submit simulator drives?',a:'Yes. Individual golfers can register a simulator account and submit drives recorded on a launch monitor or simulator, with a screenshot as evidence. Simulator entries are clearly badged on the leaderboard.'},
    {q:'How are drives verified?',a:'Verification depends on entry type. Club and event submissions require photo or scorecard evidence and are submitted by the organiser. Simulator submissions require a screenshot of the readout as evidence.'},
    {q:"Is this just for professionals?",a:"Not at all. Ripping Bombs is for everyone who plays golf — from casual weekend players to long drive competitors. If you've ever said 'I absolutely smoked that one,' you belong on the leaderboard."},
    {q:"What's the goal of Ripping Bombs?",a:'To create the first global benchmark for driving distance in golf — a system where the best big hitters in the world can be recognised, ranked, and compared internationally.'},
  ];

  const MEDALS = ['🥇','🥈','🥉'];

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };

  // Note: previously had an ItemList schema here for all-time category
  // leaders. Removed — its `position` values reset to 1/2/3 for every
  // category instead of being unique across the whole list (a real Rich
  // Results Test error), and a generic 'Thing'-typed ItemList doesn't
  // qualify for any Google rich result feature regardless, so fixing the
  // numbering would've added a passing-but-still-useless schema block.

  // Maps a homepage category to the exact filter query the /leaderboard page
  // understands (see the matching useEffect there that reads router.query).
  const categoryHref = (key, allTime) => {
    const params = new URLSearchParams();
    // Always explicit (1 or 0): the leaderboard page keeps its view/filters in
    // app-level state, so a link that says nothing could open on whatever the
    // visitor happened to be looking at last time.
    params.set('allTime', allTime ? '1' : '0');
    if (key === 'mens')       { params.set('gender','male');   params.set('hcp','u15'); params.set('age','age:17-54'); }
    else if (key === 'mens_hcp')   { params.set('gender','male');   params.set('hcp','o15'); params.set('age','age:17-54'); }
    else if (key === 'womens')     { params.set('gender','female'); }
    else if (key === 'under12')    { params.set('age','u14'); }
    else if (key === 'youth')      { params.set('age','14-16'); }
    else if (key === 'senior')     { params.set('age','55+'); }
    const qs = params.toString();
    return qs ? `/leaderboard?${qs}` : '/leaderboard';
  };

  // One card and one section layout for BOTH the weekly and all-time rows, so
  // the two can never drift apart again. The only difference is the accent in
  // VIEW_THEME (module level, above the component).
  const leaderCard = (cat, view) => {
    const { top3 } = cat;
    const weekly = view === 'weekly';
    const theme = VIEW_THEME[view];
    const idleBorder = top3.length ? theme.border : BDR;
    return (
      <div
        className="rb-lb-card"
        onClick={()=>{
          if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_category_card_click',{event_category:'engagement',section:view,category:cat.key});
          router.push(categoryHref(cat.key, !weekly));
        }}
        style={{background:BG2,border:`1px solid ${idleBorder}`,padding:'16px 18px',display:'flex',flexDirection:'column',gap:0,width:'100%',minWidth:0,minHeight:220,cursor:'pointer',transition:'border-color .15s'}}
        onMouseEnter={ev=>{ev.currentTarget.style.borderColor='rgba(255,0,144,0.5)';}}
        onMouseLeave={ev=>{ev.currentTarget.style.borderColor=idleBorder;}}>
        <span style={{fontFamily:SANS,fontSize:10,color:theme.accent,fontWeight:700,letterSpacing:1,textTransform:'uppercase',marginBottom:10}}>{cat.label}</span>
        <div style={{flex:1,display:'flex',flexDirection:'column',justifyContent:top3.length===0?'center':'flex-start'}}>
        {top3.length === 0 ? (
          <EmptySlot weekly={weekly} />
        ) : (
          top3.map((e, i) => {
            const org = orgFor(e.orgId);
            return (
              <div key={e.id}
                style={{display:'flex',flexDirection:'column',gap:3,padding:'10px 0',borderBottom:i<top3.length-1?`1px solid ${BDR}`:'none'}}>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}}>
                  <div style={{display:'flex',alignItems:'center',gap:5,minWidth:0,flex:1,overflow:'hidden'}}>
                    <span style={{fontSize:13,flexShrink:0}}>{MEDALS[i]}</span>
                    <span style={{fontFamily:SANS,fontWeight:700,fontSize:13,color:TXT,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{e.player}</span>
                  </div>
                  <div style={{flexShrink:0}}>
                    <span style={{fontFamily:DISP,fontSize:20,color:i===0?ORG:MUT,letterSpacing:.5}}>{cvt(e.dist)}</span>
                    <span style={{fontFamily:SANS,fontSize:11,color:DIM,marginLeft:2}}>{unitLbl}</span>
                  </div>
                </div>
                <div style={{display:'flex',alignItems:'center',gap:5,paddingLeft:19}}>
                  {org?.avatarUrl && <img src={org.avatarUrl} alt={org.courseName || ''} onError={e=>e.target.style.display='none'} style={{width:18,height:18,borderRadius:'50%',objectFit:'cover',flexShrink:0}}/>}
                  {org?.country && <span title={org.country} style={{flexShrink:0,lineHeight:0}}>{cloneElement(countryFlag(org.country),{style:{width:18,height:13,objectFit:'cover',borderRadius:2,display:'block'}})}</span>}
                  <span style={{fontFamily:SANS,fontSize:11,color:DIM,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
                    {e.is_simulator ? <span style={{color:'rgba(255,0,144,0.5)'}}>🖥️ Sim</span> : org?.courseName||'—'}
                  </span>
                </div>
              </div>
            );
          })
        )}
        </div>
      </div>
    );
  };

  const leaderSection = ({ view, eyebrow, title, items, bg, borders }) => {
    const theme = VIEW_THEME[view];
    return (
      <div className="rb-lb-section" style={{background:bg,...borders,padding:'40px 0'}}>
        <div style={{maxWidth:1200,margin:'0 auto',padding:'0 18px'}}>
          <div className="rb-lb-header" style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20,flexWrap:'wrap',gap:10}}>
            <div>
              <div className="rb-lb-eyebrow" style={{fontFamily:SANS,fontSize:10,fontWeight:700,letterSpacing:3,color:theme.accent,textTransform:'uppercase',marginBottom:6}}>{eyebrow}</div>
              <h2 className="rb-lb-title" style={{fontFamily:DISP,fontSize:26,color:TXT,letterSpacing:.5,fontWeight:400}}>{title}</h2>
            </div>
            <button className="rb-lb-more" onClick={()=>{
              if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_full_leaderboard_click',{event_category:'engagement',section:view});
              router.push(view === 'weekly' ? '/leaderboard?allTime=0' : '/leaderboard?allTime=1');
            }} style={{background:'transparent',border:`1px solid ${BDR}`,color:MUT,fontFamily:SANS,fontWeight:600,fontSize:11,padding:'8px 18px',cursor:'pointer',letterSpacing:.5,whiteSpace:'nowrap'}}>Full Leaderboard →</button>
          </div>
          {/* Sponsor banner — all-time section only, between the title row and the category cards */}
          {view === 'all_time' && (
            <div className="rb-sponsor" style={{marginBottom:16}}>
              <div style={{textAlign:'center',fontFamily:SANS,fontSize:10,color:DIM,letterSpacing:1.2,textTransform:'uppercase',marginBottom:6}}>
                Proudly brought to you by
              </div>
              <a
                href={TC_LINK}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={()=>{if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_sponsor_click',{event_category:'engagement',sponsor:'teeclaw',section:view});}}
                style={{display:'flex',alignItems:'stretch',overflow:'hidden',textDecoration:'none',border:`1px solid ${BDR}`,minHeight:48,background:TC_GREEN}}
              >
                {/* Green side: Tee Claw tagline, yellow on green like their bag */}
                <div style={{flex:'1 1 auto',minWidth:0,display:'flex',alignItems:'center',justifyContent:'center',gap:12,padding:'6px 28px 6px 14px'}}>
                  {TEECLAW_LOGO && <img src={TEECLAW_LOGO} alt="Tee Claw Sports" style={{height:30,width:'auto',display:'block',flexShrink:0}}/>}
                  <span style={{fontFamily:SANS,fontSize:'clamp(11px,3.2vw,16px)',fontWeight:500,letterSpacing:.8,color:TC_YELLOW,textTransform:'uppercase',lineHeight:1.25,textAlign:'center'}}>
                    Tee it up with <b style={{fontWeight:800}}>Tee Claw</b>
                  </span>
                </div>
                {/* Yellow side: the offer, on a slanted edge */}
                <div style={{flex:'0 0 auto',background:TC_YELLOW,marginLeft:-14,padding:'6px 14px 6px 30px',clipPath:'polygon(14px 0,100% 0,100% 100%,0 100%)',display:'flex',alignItems:'center',gap:'clamp(8px,2.5vw,14px)'}}>
                  <span style={{fontFamily:DISP,fontSize:'clamp(20px,5.5vw,28px)',color:TC_GREEN,letterSpacing:1,lineHeight:1,whiteSpace:'nowrap'}}>15% OFF</span>
                  <span style={{display:'flex',alignItems:'center',gap:6,background:TC_GREEN_DK,padding:'4px 9px'}}>
                    <span style={{fontFamily:SANS,fontSize:8,fontWeight:800,letterSpacing:1.2,color:'rgba(245,217,10,0.75)',textTransform:'uppercase',lineHeight:1.15}}>Code</span>
                    <span style={{fontFamily:DISP,fontSize:'clamp(18px,5vw,24px)',color:TC_YELLOW,letterSpacing:1.5,lineHeight:1}}>RB15</span>
                  </span>
                </div>
              </a>
            </div>
          )}
          <InfiniteScrollRow items={items} bg={bg} renderItem={cat => leaderCard(cat, view)}/>
        </div>
      </div>
    );
  };

  return (
    <>
      <Head>
        <title>Ripping Bombs | Longest Drive Leaderboard for Simulator Golf</title>
        <meta name="description" content="Compare your longest golf drives on the free global leaderboard for simulator golf and clubs. Submit your drive and track rankings."/>
        <link key="canonical" rel="canonical" href="https://www.rippingbombs.com/"/>

        <meta property="og:title" content="Ripping Bombs | Longest Drive Leaderboard for Simulator Golf"/>
        <meta property="og:description" content="The global home of longest drive competition. Free to join, free to submit — compete across simulator venues and clubs worldwide."/>
        <meta property="og:image" content="https://www.rippingbombs.com/og-image.jpg"/>
        <meta property="og:image:width" content="1200"/>
        <meta property="og:image:height" content="630"/>
        <meta property="og:url" content="https://www.rippingbombs.com/"/>
        <meta property="og:type" content="website"/>
        <meta property="og:site_name" content="Ripping Bombs"/>

        <meta name="twitter:card" content="summary_large_image"/>
        <meta name="twitter:title" content="Ripping Bombs | Longest Drive Leaderboard for Simulator Golf"/>
        <meta name="twitter:description" content="The global home of longest drive competition. Free to join, free to submit — compete across simulator venues and clubs worldwide."/>
        <meta name="twitter:image" content="https://www.rippingbombs.com/og-image.jpg"/>

        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Ripping Bombs',
          url: 'https://www.rippingbombs.com/',
          description: 'The free global leaderboard for longest golf drives — simulator venues and clubs submitting verified drives, ranked by category.',
        }) }}/>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}/>
      </Head>
      <div style={{animation:'fi .4s ease'}}>

        {/* HERO — video bg + condensed header + calculator
            Video is still hotlinked from Pexels — swap for a self-hosted,
            compressed file before this is fully done:
              1. Download the source clip and compress it under 1.5MB, e.g.:
                   ffmpeg -i source.mp4 -vf scale=1280:-1 -an -c:v libx264 \
                     -crf 30 -preset slow -movflags +faststart hero-drive.mp4
                 (silent/no-audio like the how-it-works clip — the video is
                 muted anyway, so there's no reason to ship an audio track)
              2. Drop the result at /public/hero/hero-drive.mp4
              3. Update the <source> src below from the Pexels URL to
                 /hero/hero-drive.mp4
            Same pattern as /public/how-it-works/rip-drive.mp4 — see that
            page's file-header comment for the precedent. */}
        <div id="distance-calculator" className="rb-hero" style={{position:'relative',overflow:'hidden',backgroundImage:'url(https://images.pexels.com/videos/33511561/tee-shot-33511561.jpeg?auto=compress&cs=tinysrgb&h=627&fit=crop&w=1200)',backgroundSize:'cover',backgroundPosition:'center'}}>
          {showHeroVideo && (
            <video autoPlay muted loop playsInline preload="none" poster="https://images.pexels.com/videos/33511561/tee-shot-33511561.jpeg?auto=compress&cs=tinysrgb&h=627&fit=crop&w=1200"
              className="rb-hero-video"
              style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'cover',display:'block',filter:'brightness(0.35)'}}>
              {/* TODO: self-hosted, compressed replacement — see comment above the
                  component for exact steps. Once /public/hero/hero-drive.mp4 exists,
                  swap the src below from the hotlinked Pexels file to it. */}
              <source src="https://videos.pexels.com/video-files/33511561/14252773_2560_1440_60fps.mp4" type="video/mp4"/>
            </video>
          )}
          <div style={{position:'absolute',inset:0,background:'linear-gradient(to bottom,rgba(0,0,0,0.2),rgba(0,0,0,0.7))'}}/>
          <div className="rb-hero-content" style={{position:'relative',zIndex:1,padding:'clamp(28px,5vw,44px) 20px clamp(24px,4vw,36px)',display:'flex',flexDirection:'column',alignItems:'center',textAlign:'center'}}>
            {/* Condensed brand header */}
            <div className="rb-hero-badge" style={{fontFamily:SANS,fontSize:11,fontWeight:700,letterSpacing:4,color:ORG,textTransform:'uppercase',marginBottom:10,background:'rgba(255,0,144,0.15)',border:'1px solid rgba(255,0,144,0.4)',padding:'5px 16px',display:'inline-block'}}>
              {leagueLive ? '2027 Golf Simulator League · Live Now' : '2027 Golf Simulator League · Launching 1 January'}
            </div>
            <h1 className="rb-hero-title" style={{fontFamily:DISP,fontSize:'clamp(36px,6vw,56px)',color:'#ffffff',lineHeight:.95,letterSpacing:3,marginBottom:6,textShadow:'0 4px 32px rgba(0,0,0,0.5)'}}>
              LONG DRIVE LEADERBOARD
            </h1>
            {leagueLive ? (
              <p className="rb-hero-sub" style={{fontFamily:SANS,fontSize:14,color:'rgba(255,255,255,0.75)',maxWidth:460,margin:'0 auto 20px',lineHeight:1.6,letterSpacing:.3}}>
                The 2027 season is under way. Submit one drive a week and climb your category.
              </p>
            ) : (
              <>
                <p className="rb-hero-sub" style={{fontFamily:SANS,fontSize:14,color:'rgba(255,255,255,0.75)',maxWidth:460,margin:'0 auto 18px',lineHeight:1.6,letterSpacing:.3}}>
                  The 2027 Golf Simulator League starts in
                </p>
                <HeroCountdown/>
              </>
            )}
            <div style={{display:'flex',gap:10,justifyContent:'center',flexWrap:'wrap'}}>
              <button onClick={()=>{
                if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_register_click',{event_category:'engagement',location:'hero_countdown'});
                router.push(leagueLive ? '/submit' : '/register');
              }} style={{background:ORG,color:'#000',fontFamily:SANS,fontWeight:700,fontSize:14,padding:'14px 30px',border:'none',cursor:'pointer',letterSpacing:.5}}>
                {leagueLive ? 'SUBMIT YOUR DRIVE →' : 'REGISTER FREE →'}
              </button>
              <button onClick={()=>{
                if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_2027_find_out_more_click',{event_category:'engagement',location:'hero_countdown'});
                router.push(leagueLive ? '/2027-standings' : '/2027-championship');
              }} style={{background:'rgba(0,0,0,0.35)',border:'1px solid rgba(255,255,255,0.3)',color:'#fff',fontFamily:SANS,fontWeight:600,fontSize:14,padding:'13px 26px',cursor:'pointer',letterSpacing:.5}}>
                {leagueLive ? 'View Standings' : 'How the League Works'}
              </button>
            </div>
          </div>
        </div>

        {/* WEEKLY LEADERS — set SHOW_WEEKLY_LEADERS to false to hide */}
        {SHOW_WEEKLY_LEADERS && leaderSection({
          view: 'weekly',
          eyebrow: 'Live from the Registry',
          title: `${currentWeekLabel} — Category Leaders`,
          items: weeklyLeaders,
          bg: '#0e0e0e',
          borders: { borderTop: `1px solid ${BDR}`, borderBottom: `1px solid ${BDR}` },
        })}

        {/* ALL-TIME LEADERS */}
        {leaderSection({
          view: 'all_time',
          eyebrow: 'Hall of Records',
          title: 'All-Time Category Leaders',
          items: allTimeLeaders,
          bg: '#111',
          borders: SHOW_WEEKLY_LEADERS
            ? { borderBottom: `1px solid ${BDR}` }
            : { borderTop: `1px solid ${BDR}`, borderBottom: `1px solid ${BDR}` },
        })}

        {/* REAL DRIVES — latest proof photos, below both leaderboards */}
        <DrivePhotoGrid items={drivePhotos} cvt={cvt} unitLbl={unitLbl}/>

        {/* WHERE DO I RANK — moved out of the hero (now the 2027 countdown) to sit below both leaderboards.
            Computed live against real entries/orgs; registering from here carries the visitor's
            answers through to the real submission form. */}
        <div style={{background:'#0e0e0e',borderBottom:`1px solid ${BDR}`,padding:'clamp(36px,6vw,56px) 20px'}}>
          <div style={{maxWidth:720,margin:'0 auto',display:'flex',flexDirection:'column',alignItems:'center',textAlign:'center'}}>
            <div style={{fontFamily:SANS,fontSize:10,fontWeight:700,letterSpacing:3,color:ORG,textTransform:'uppercase',marginBottom:10}}>Instant rank</div>
            <h2 style={{fontFamily:DISP,fontSize:'clamp(26px,4vw,38px)',color:TXT,letterSpacing:1,lineHeight:1,marginBottom:10,fontWeight:400}}>WHERE WOULD YOUR DRIVE RANK?</h2>
            <p style={{fontFamily:SANS,fontSize:14,color:MUT,maxWidth:460,margin:'0 auto 22px',lineHeight:1.6}}>
              See where your drive ranks against golfers worldwide — instantly.{' '}
              <a href="/sim-distance-real-or-fake" onClick={()=>{if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_sim_link_click',{event_category:'engagement'});}} style={{color:ORG,textDecoration:'underline'}}>
                Think your sim number might be inflated?
              </a>
            </p>
            <InstantRankWidget entries={entries.filter(e => !e.evidence_required)} orgs={orgs}/>
          </div>
        </div>

        {/* LIVE STATS TICKER */}
        {(() => {
          const totalDrives = approved.length;
          const countries = [...new Set(approvedOrgs.map(o=>o.country).filter(Boolean))].length;
          // Competitors = registered player accounts: approved accounts of the player
          // type (registered as 'simulator' in the register flow; venues are 'club').
          // Includes players who haven't submitted a drive yet.
          const competitors = approvedOrgs.filter(o => o.accountType === 'simulator').length;
          const stats = [
            { value: totalDrives, label: 'Drives Submitted' },
            { value: countries,   label: 'Countries' },
            { value: competitors, label: 'Competitors' },
          ];
          return (
            <div style={{background:'#0a0a0a',borderTop:`1px solid ${BDR}`,borderBottom:`1px solid ${BDR}`,padding:'28px 18px'}}>
              <div style={{maxWidth:1000,margin:'0 auto',display:'flex',justifyContent:'center',flexWrap:'wrap'}}>
                {stats.map(({value,label},i)=>(
                  <div key={label} style={{flex:'1 1 160px',textAlign:'center',padding:'12px 24px',borderRight:i<stats.length-1?`1px solid ${BDR}`:'none'}}>
                    <div style={{fontFamily:DISP,fontSize:'clamp(36px,6vw,56px)',color:ORG,letterSpacing:1,lineHeight:1}}>{value}</div>
                    <div style={{fontFamily:SANS,fontSize:10,fontWeight:700,color:MUT,letterSpacing:2,textTransform:'uppercase',marginTop:6}}>{label}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* REGISTERED VENUES — set SHOW_REGISTERED_VENUES to true to show */}
        {SHOW_REGISTERED_VENUES && (() => {
          const clubOrgs = orgs.filter(o => o.accountType === 'club' && o.courseName);
          const entryCountByOrg = {};
          entries.forEach(e => { entryCountByOrg[e.orgId] = (entryCountByOrg[e.orgId] || 0) + 1; });
          const featured = [...clubOrgs]
            .sort((a, b) => (entryCountByOrg[b.id] || 0) - (entryCountByOrg[a.id] || 0))
            .slice(0, 6);
          if (!featured.length) return null;
          return (
            <div style={{background:'#111',borderBottom:`1px solid ${BDR}`,padding:'48px 18px'}}>
              <div style={{maxWidth:1000,margin:'0 auto'}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20,flexWrap:'wrap',gap:10}}>
                  <div>
                    <div style={{fontFamily:SANS,fontSize:10,fontWeight:700,letterSpacing:3,color:MUT,textTransform:'uppercase',marginBottom:6}}>On The Registry</div>
                    <h2 style={{fontFamily:DISP,fontSize:26,color:TXT,letterSpacing:.5,fontWeight:400}}>Registered Clubs &amp; Venues</h2>
                  </div>
                  <Link href="/clubs" style={{textDecoration:'none',background:'transparent',border:`1px solid ${BDR}`,color:MUT,fontFamily:SANS,fontWeight:600,fontSize:11,padding:'8px 18px',cursor:'pointer',letterSpacing:.5,whiteSpace:'nowrap'}}>View All Clubs &amp; Events →</Link>
                </div>
                <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12}}>
                  {featured.map(org => (
                    <Link key={org.id} href={`/clubs/${org.customSlug || nameToSlug(org.courseName)}`} style={{textDecoration:'none',display:'flex',alignItems:'center',gap:10,padding:'14px 16px',background:BG2,border:`1px solid ${BDR}`,transition:'border-color .15s'}}
                      onMouseEnter={e=>e.currentTarget.style.borderColor=ORG}
                      onMouseLeave={e=>e.currentTarget.style.borderColor=BDR}>
                      {org.avatarUrl
                        ? <img src={org.avatarUrl} alt={org.courseName} style={{width:36,height:36,objectFit:'cover',flexShrink:0}}/>
                        : <div style={{width:36,height:36,background:BDR,flexShrink:0,display:'flex',alignItems:'center',justifyContent:'center',fontFamily:DISP,fontSize:16,color:MUT}}>{org.courseName[0]}</div>
                      }
                      <div style={{minWidth:0}}>
                        <div style={{fontFamily:SANS,fontWeight:700,fontSize:13,color:TXT,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{org.courseName}</div>
                        <div style={{fontFamily:SANS,fontSize:11,color:MUT,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{org.location}{org.country && ' '}{org.country && <span style={{display:'inline-block',verticalAlign:'middle',lineHeight:0}}>{cloneElement(countryFlag(org.country),{style:{width:18,height:13,objectFit:'cover',borderRadius:2,display:'block'}})}</span>}</div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* 2027 CHAMPIONSHIP PROMO */}
        <div style={{background:'#120009',borderTop:'1px solid rgba(255,0,144,0.15)',borderBottom:'1px solid rgba(255,0,144,0.15)',padding:'56px 18px'}}>
          <div style={{maxWidth:1000,margin:'0 auto',display:'flex',flexWrap:'wrap',alignItems:'center',gap:32}}>
            <div style={{flex:'1 1 280px',minWidth:0}}>
              <div style={{fontFamily:SANS,fontSize:10,fontWeight:700,letterSpacing:3,color:ORG,textTransform:'uppercase',marginBottom:12}}>{leagueLive ? 'Live now' : 'Launching January 2027'}</div>
              <h2 style={{fontFamily:DISP,fontSize:'clamp(28px,4vw,48px)',color:TXT,letterSpacing:1,lineHeight:1,marginBottom:14,fontWeight:400}}>
                THE WORLD'S BIGGEST<br/><span style={{color:ORG}}>DRIVE COMPETITION</span>
              </h2>
              <div style={{fontFamily:SANS,fontSize:14,color:MUT,lineHeight:1.8,maxWidth:560,marginBottom:20}}>
                The Ripping Bombs 2027 Simulator Championship — six categories, one drive per week, points accumulating all season. Open to any registered simulator user, anywhere in the world, completely free. This could be the largest amateur golf competition ever run.
              </div>
              <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
                {['🥇 100pts','🥈 70pts','🥉 50pts','4th 40pts','5th 30pts','6th 20pts','Any entry 10pts'].map((label,i)=>(
                  <div key={i} style={{fontFamily:SANS,fontSize:11,fontWeight:700,color:i===0?ORG:MUT,background:'rgba(255,255,255,0.04)',border:`1px solid ${i===0?'rgba(255,0,144,0.3)':'rgba(255,255,255,0.08)'}`,padding:'5px 10px',letterSpacing:.3}}>
                    {label}
                  </div>
                ))}
              </div>
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:10,flexShrink:0,width:'100%',maxWidth:260}}>
              <button onClick={()=>{
                if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_2027_find_out_more_click',{event_category:'engagement'});
                router.push('/2027-championship');
              }} style={{background:ORG,color:'#000',fontFamily:SANS,fontWeight:700,fontSize:14,padding:'14px 28px',border:'none',cursor:'pointer',letterSpacing:.5}}>
                FIND OUT MORE →
              </button>
              <button onClick={()=>{
                if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_register_click',{event_category:'engagement',location:'2027_promo'});
                router.push('/register');
              }} style={{background:'transparent',border:`1px solid rgba(255,0,144,0.3)`,color:ORG,fontFamily:SANS,fontWeight:600,fontSize:13,padding:'12px 28px',cursor:'pointer',letterSpacing:.5}}>
                Register Free
              </button>
            </div>
          </div>
        </div>

        <div style={{padding:'0 18px'}}>

          {/* FEATURE CARDS */}
          <div style={{maxWidth:1000,margin:'0 auto',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:16,marginBottom:60,marginTop:60}}>
            {[
              {img:'https://images.pexels.com/photos/10463463/pexels-photo-10463463.jpeg?auto=compress&cs=tinysrgb&w=600',title:'Global Long Drive Standings',body:'Compare verified drives from clubs, tournaments, and simulator sessions worldwide on one unified leaderboard.'},
              {img:'https://images.pexels.com/photos/12642295/pexels-photo-12642295.jpeg?auto=compress&cs=tinysrgb&w=600',title:'Free for Clubs, Events & Individuals',body:'Golf clubs, tournament organisers, driving ranges, and individual simulator golfers can all register and submit for free.'},
              {img:'https://images.pexels.com/photos/6572962/pexels-photo-6572962.jpeg?auto=compress&cs=tinysrgb&w=600',title:'Recognition for Big Hitters',body:"Give golfers a place to showcase huge drives, earn rankings, and represent their club or themselves on a global platform."},
            ].map(({img,title,body})=>(
              <div key={title} style={{background:BG2,border:`1px solid ${BDR}`,overflow:'hidden'}}>
                <div style={{height:160,overflow:'hidden'}}>
                  <img src={img} alt={title} style={{width:'100%',height:'100%',objectFit:'cover',display:'block'}}/>
                </div>
                <div style={{padding:'20px 22px 24px'}}>
                  <div style={{fontFamily:DISP,fontSize:21,color:TXT,letterSpacing:.5,marginBottom:8}}>{title}</div>
                  <div style={{fontFamily:SANS,fontSize:13,color:MUT,lineHeight:1.7}}>{body}</div>
                </div>
              </div>
            ))}
          </div>

          {/* CTA STRIP */}
          <div style={{maxWidth:1000,margin:'0 auto',background:'rgba(255,0,144,0.05)',border:'1px solid rgba(255,0,144,0.2)',padding:'40px 32px',textAlign:'center',marginBottom:60}}>
            <h2 style={{fontFamily:DISP,fontSize:'clamp(24px,5vw,40px)',color:TXT,letterSpacing:1,marginBottom:10,fontWeight:400}}>FREE TO JOIN. FREE TO SUBMIT.</h2>
            <div style={{fontFamily:SANS,fontSize:14,color:MUT,marginBottom:28}}>Built for golfers who love sending it.</div>
            <button onClick={()=>{
              if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_register_click',{event_category:'engagement',location:'bottom_cta_strip'});
              router.push('/register');
            }} style={{background:'transparent',border:`1px solid ${ORG}`,color:ORG,fontFamily:SANS,fontWeight:700,fontSize:14,padding:'14px 36px',borderRadius:0,cursor:'pointer'}}>REGISTER NOW FREE →</button>
          </div>

          {/* FAQ */}
          <div style={{maxWidth:1000,margin:'0 auto',marginBottom:60}}>
            <h2 style={{fontFamily:DISP,fontSize:28,color:TXT,letterSpacing:.5,marginBottom:20,fontWeight:400}}>FAQ</h2>
            <div style={{display:'flex',flexDirection:'column',gap:8}}>
              {faqs.map(({q,a},i)=>(
                <div key={i} style={{background:BG2,border:`1px solid ${openFaq===i?'rgba(255,0,144,0.25)':BDR}`,overflow:'hidden'}}>
                  <button onClick={()=>{
                    if(openFaq!==i && typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_faq_open',{event_category:'engagement',question:q});
                    setOpenFaq(openFaq===i?null:i);
                  }} aria-expanded={openFaq===i} style={{width:'100%',background:'none',border:'none',padding:'16px 20px',display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer',gap:16}}>
                    <span style={{fontFamily:SANS,fontSize:14,fontWeight:600,color:TXT,textAlign:'left'}}>{q}</span>
                    <span style={{fontFamily:SANS,fontSize:18,color:ORG,flexShrink:0,transform:openFaq===i?'rotate(45deg)':'none',transition:'transform .2s'}}>+</span>
                  </button>
                  <div style={{display:'grid',gridTemplateRows:openFaq===i?'1fr':'0fr',transition:'grid-template-rows .2s ease'}}>
                    <div style={{overflow:'hidden'}}>
                      <div style={{padding:'0 20px 18px',fontFamily:SANS,fontSize:13,color:MUT,lineHeight:1.75}}>{a}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
        <EmailSignup/>
      </div>
      <style jsx global>{`
        /* Weekly + all-time leader rows share these. They live in the global
           block on purpose: the cards are built inside helper functions, which
           a component-scoped <style jsx> can't reach. */
        @media (max-width: 640px) {
          .rb-lb-section { padding: 22px 0 26px !important; }
          .rb-lb-header { margin-bottom: 12px !important; }
          .rb-lb-eyebrow { display: none !important; }
          .rb-lb-title { font-size: 20px !important; line-height: 1.15 !important; }
          .rb-lb-more { padding: 10px 16px !important; min-height: 40px !important; }
          .rb-lb-card { min-height: 0 !important; padding: 14px !important; }
        }
      `}</style>
      <style jsx>{`
        @media (max-width: 640px) {
          /* Hero: less vertical padding, tighter title, shorter subtitle */
          .rb-hero-content {
            padding: 20px 18px 24px !important;
          }
          .rb-hero-badge {
            font-size: 9px !important;
            letter-spacing: 2px !important;
            padding: 4px 12px !important;
            margin-bottom: 8px !important;
          }
          .rb-hero-title {
            font-size: clamp(30px, 9vw, 40px) !important;
            letter-spacing: 1px !important;
            margin-bottom: 4px !important;
          }
          .rb-hero-sub {
            margin: 0 auto 16px !important;
            font-size: 12px !important;
          }
          .rb-hero-sub-link {
            display: none !important;
          }

          /* Instant rank widget: tighter fields, stacked result numbers */
          .rb-rank-grid {
            gap: 0 8px !important;
            margin-bottom: 6px !important;
          }
          .rb-rank-grid > div {
            margin-bottom: 8px !important;
          }
          .rb-rank-cta {
            padding: 11px 18px !important;
            font-size: 13px !important;
          }
          .rb-rank-numbers {
            gap: 14px !important;
          }
          .rb-rank-divider {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}

export async function getStaticProps() {
  try {
    const { supabase } = await import('../lib/supabaseClient');

    // Same cap and reasoning as pages/leaderboard.jsx — see the comment
    // there for the full explanation.
    const { data: entries } = await supabase
      .from('entries')
      .select('id, orgId, player, dist, club, hcp, age, gender, is_simulator, date, tournament, evidence_required')
      .order('dist', { ascending: false })
      .limit(1000);

    const { data: orgs } = await supabase
      .from('clubs')
      .select('id, courseName, fullName, avatarUrl, country, location, status, badge, accountType, customSlug')
      .eq('status', 'approved');

    // Latest eligible proof photos for the "Real drives" grid. Failing here (e.g. the
    // hide_from_homepage column doesn't exist yet) must never break the homepage.
    let drivePhotos = [];
    try {
      const { getHomepagePhotoEntries } = await import('../lib/homepagePhotos');
      drivePhotos = await getHomepagePhotoEntries();
    } catch {}

    return {
      props: {
        staticEntries: entries || [],
        staticOrgs: orgs || [],
        drivePhotos,
      },
      revalidate: 600, // rebuild every 10 minutes
    };
  } catch {
    return {
      props: { staticEntries: [], staticOrgs: [], drivePhotos: [] },
      revalidate: 60,
    };
  }
}

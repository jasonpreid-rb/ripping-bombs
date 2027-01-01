import Head from 'next/head';
import Link from 'next/link';
import { useState, useRef, useEffect, cloneElement } from 'react';
import { useRouter } from 'next/router';
import { ORG, MUT, TXT, BG2, BDR, DIM, SANS, DISP, nameToSlug, R_CARD, R_BTN, WRAP, H2, LEAD, SECTION_TOP, btnPrimary, btnGhost, textLink, panel } from '../lib/constants';
import { buildChampionships, currentChampionshipIndex, computeStandings, weekOf, weekBounds, CHAMPIONSHIP_CATEGORIES, POINTS_TABLE, POINTS_FLOOR, WEEKS_PER_CHAMPIONSHIP } from '../lib/championship';
import { fmtDate } from '../lib/constants';
import EmailSignup from '../components/EmailSignup';
import { countryFlag } from '../components/UI';
import PlayerAvatar from '../components/PlayerAvatar';
import { viewForEntry, playerKeyOf, bestDistByPlayer, BOMB_SQUAD_MIN, BOMB_SQUAD_ELITE, ADULT_MIN_AGE, ADULT_AGE_QUERY } from '../lib/categories';
import InstantRankWidget from '../components/InstantRankWidget';
import BombSquadLabel from '../components/BombSquadLabel';

// ── TeeClaw sponsor banner (all-time section) ─────────────────────────────────
// Colours sampled by eye from the Tee Claw lanyard-pack bag — tweak here if needed.
// TEECLAW_LOGO: set to a cropped, text-only logo (e.g. '/teeclaw-wordmark.png'
// in /public) to show it in the banner beside the tagline.
const TC_GREEN = '#0B8A2A';   // bag green
const TC_GREEN_DK = '#064D17';
const TC_YELLOW = '#F5D90A'; // bag yellow
const TC_LINK = 'https://teeclaw.com/rippingbombs';
const TEECLAW_LOGO = null;

// Layout + type tokens (R_CARD, WRAP, H2, LEAD, btnPrimary, panel, ...) now live in lib/constants.js.

// ── Instant rank widget lives in components/InstantRankWidget.jsx (replaced the old percentile calculator that was here) ──────────
// ── Real drives: proof-photo grid ───────────────────────────────────────────────
// Shows the latest eligible proof photos (screens showing the distance) so visitors
// can see real, manually submitted activity. The list comes from getStaticProps
// (lib/homepagePhotos.js decides eligibility); each image loads from
// /api/entry-photo/[id]. Renders nothing when there are no photos.
function DrivePhotoGrid({ items, cvt, unitLbl, bestMap }) {
  const [openId, setOpenId] = useState(null);
  useEffect(() => {
    if (!openId) return;
    const onKey = e => { if (e.key === 'Escape') setOpenId(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId]);
  if (!items || !items.length) return null;

  // Bomb Squad is based on the player's longest drive, so look that up (falls back to this drive's own distance).
  const labelOf = it => viewForEntry(it, bestMap ? bestMap.get(playerKeyOf(it)) : undefined).label;
  const metaOf = it => [labelOf(it), it.date ? fmtDate(it.date) : ''].filter(Boolean)
    .map((p, i) => <span key={i}>{i > 0 && ' · '}<BombSquadLabel text={p} /></span>);
  const open = items.find(it => it.id === openId);

  return (
    <div style={{padding:`${SECTION_TOP} 0 0`}}>
      <div style={WRAP}>
        <div style={{marginBottom:28}}>
          <h2 style={H2}>Real drives, submitted by real players</h2>
          <p style={LEAD}>Every drive on the leaderboard comes with a photo of the screen showing the distance. Here are the latest.</p>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(min(100%,300px),1fr))',gap:16}}>
          {items.map(it => (
            <button key={it.id} type="button" onClick={() => setOpenId(it.id)}
              style={{position:'relative',display:'block',padding:0,border:`1px solid ${BDR}`,borderRadius:R_CARD,background:BG2,cursor:'zoom-in',overflow:'hidden',textAlign:'left',aspectRatio:'4 / 3'}}>
              <img src={it.photoUrl || `/api/entry-photo/${it.id}`} loading="lazy" decoding="async"
                alt={`Photo evidence of a ${cvt(it.dist)} ${unitLbl} drive`}
                style={{width:'100%',height:'100%',objectFit:'cover',display:'block'}}/>
              <div style={{position:'absolute',left:0,right:0,bottom:0,padding:'36px 16px 14px',background:'linear-gradient(to top, rgba(0,0,0,0.85), rgba(0,0,0,0))'}}>
                <div style={{display:'flex',alignItems:'baseline',gap:4}}>
                  <span style={{fontFamily:SANS,fontSize:24,fontWeight:700,color:'#fff',lineHeight:1,fontVariantNumeric:'tabular-nums'}}>{cvt(it.dist)}</span>
                  <span style={{fontFamily:SANS,fontSize:12,color:'rgba(255,255,255,0.7)'}}>{unitLbl}</span>
                  {it.country && <span title={it.country} style={{marginLeft:'auto',lineHeight:0}}>{cloneElement(countryFlag(it.country),{style:{width:18,height:13,objectFit:'cover',borderRadius:2,display:'block'}})}</span>}
                </div>
                <div style={{fontFamily:SANS,fontSize:12,color:'rgba(255,255,255,0.65)',marginTop:4}}>{metaOf(it)}</div>
              </div>
            </button>
          ))}
        </div>
        <Link href="/leaderboard" style={textLink}>See the full leaderboard</Link>
      </div>

      {open && (
        <div role="dialog" aria-modal="true" aria-label="Proof photo" onClick={() => setOpenId(null)}
          style={{position:'fixed',inset:0,zIndex:500,background:'rgba(0,0,0,0.88)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:20,cursor:'zoom-out'}}>
          <img src={open.photoUrl || `/api/entry-photo/${open.id}`} alt={`Photo evidence of a ${cvt(open.dist)} ${unitLbl} drive`}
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
        style={{overflowX:'auto',WebkitOverflowScrolling:'touch',marginLeft:-24,marginRight:-24,paddingLeft:24,paddingRight:24,cursor:'grab',touchAction:'pan-x pan-y'}}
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
          <div style={{fontFamily:SANS,fontSize:14,fontWeight:600,color:TXT,lineHeight:1.4}}>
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
        style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:TXT,background:'transparent',border:'1px solid rgba(255,255,255,0.22)',borderRadius:999,padding:'8px 16px',textDecoration:'none',transition:'border-color .15s'}}>
        Post a drive
      </Link>
    </div>
  );
}

// Countdown to the close of the comp week, styled as a slanted RB scoreboard plate.
// Owns its timer so only this re-renders each second.
function WeekClock({ week, closesAt }) {
  const [nowMs, setNowMs] = useState(null);
  useEffect(() => {
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = nowMs == null ? null : Math.max(0, closesAt - nowMs);
  const units = [['Days', 86400000, Infinity], ['Hrs', 3600000, 24], ['Min', 60000, 60], ['Sec', 1000, 60]];
  const lastDay = left != null && left < 86400000;
  return (
    <div className="rb-clock" role="timer" aria-live="off" aria-label={`Time left in week ${week}`}>
      <div className="rb-clock-label" style={{fontFamily:DISP}}>
        <span>WEEK {week}</span>
        <span style={{color:ORG}}>{lastDay ? 'LAST CHANCE' : 'CLOSES IN'}</span>
      </div>
      <div className="rb-clock-digits">
        {units.map(([label, ms, wrap]) => (
          <div key={label} className="rb-clock-unit">
            <span className="rb-clock-num" style={{fontFamily:DISP}}>
              {left == null ? '--' : String(Math.floor(left / ms) % wrap).padStart(2, '0')}
            </span>
            <span className="rb-clock-cap" style={{fontFamily:SANS}}>{label}</span>
          </div>
        ))}
      </div>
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

// Show the email signup block at the bottom of the homepage.
const SHOW_EMAIL_SIGNUP = false;

// Hero trophy: right-aligned image of the current competition trophy, links to /trophy.
// Shown on desktop (>= 1100px). Set HERO_TROPHY_ON_MOBILE to true to also show a small
// one in the top-right corner on phones and tablets (it can crowd the badge and title).
const HERO_TROPHY_SRC = '/trophy/trophy-2027.webp';
const HERO_TROPHY_ON_MOBILE = false;

// Weekly and all-time rows share one look. The accent is only used for the
// live dot and the #1 rank number — everything else stays neutral.
// Own merch store banner, shown in the weekly section (the TeeClaw sponsor banner
// sits in the all-time one). Set to false to hide it.
const SHOW_MERCH_BANNER = true;
// How far the banner's product photos are zoomed in. Raise for a tighter crop.
const MERCH_ZOOM = 1.35;

const VIEW_THEME = {
  weekly:   { accent: ORG },
  all_time: { accent: ORG },
};

export default function HomePage({ entries: propEntries=[], orgs: propOrgs=[], setDetEnt, cvt, unitLbl, staticEntries=[], staticOrgs=[], drivePhotos=[], merchImages=[], eventEntryIds=[], preview=false, sampleDrives=[], builtAt=0, loggedOrg=null }) {
  const entries = staticEntries.length ? staticEntries : propEntries;
  const orgs = staticOrgs.length ? staticOrgs : propOrgs;
  const router = useRouter();
  const approvedOrgs = orgs.filter(o=>o.status==='approved');
  const [openFaq, setOpenFaq] = useState(null);
  const [boardView, setBoardView] = useState('week'); // points boards: 'week' | 'season'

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
  const [leagueLive, setLeagueLive] = useState(preview || builtAt >= LEAGUE_LAUNCH_MS);
  // Date used for the comp week. Starts at the build time (so server and browser match), then
  // moves to the visitor's clock. Only changes once a day, to avoid needless re-renders.
  const [today, setToday] = useState(builtAt);
  useEffect(() => {
    const check = () => {
      const t = Date.now();
      setLeagueLive(preview || t >= LEAGUE_LAUNCH_MS);
      setToday(prev => Math.floor(prev / 86400000) === Math.floor(t / 86400000) ? prev : t);
    };
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, [preview]);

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

  // Bomb Squad is based on a player's LONGEST drive on the leaderboard (not just the
  // drive in view), so a man who hit 308 stays in Bomb Squad 300+ after a 292.
  const bestMap = bestDistByPlayer(approved);
  const bestOf = e => { const d = bestMap.get(playerKeyOf(e)); return d != null ? d : Number(e.dist); };
  const isAdultMan = e => e.gender === 'male' && Number(e.age) >= ADULT_MIN_AGE;

  const CATEGORIES = [
    // Women and juniors stay in their own categories at any distance.
    { key:'bomb400',    label:'Bomb Squad 400+',      filter: e => isAdultMan(e) && bestOf(e) >= BOMB_SQUAD_ELITE },
    { key:'bomb300',    label:'Bomb Squad 300+',      filter: e => isAdultMan(e) && bestOf(e) >= BOMB_SQUAD_MIN && bestOf(e) < BOMB_SQUAD_ELITE },
    { key:'mens',       label:"Men's Open",           filter: e => isAdultMan(e) && bestOf(e) < BOMB_SQUAD_MIN },
    { key:'womens',     label:'Women',                filter: e => e.gender==='female' },
    { key:'under12',    label:'13 & Under',            filter: e => Number(e.age) < 14 },
    { key:'youth',      label:'Youth (14–16)',         filter: e => Number(e.age) >= 14 && Number(e.age) <= 16 },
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

  // Best drive per player across every category — feeds the top-5 panel in the features section.
  const topFive = bestPerPlayer(approved).sort((a,b) => Number(b.dist) - Number(a.dist)).slice(0,5);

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
    if (key === 'bomb400')         { params.set('gender','male');   params.set('age', ADULT_AGE_QUERY); params.set('best','400+'); }
    else if (key === 'bomb300')    { params.set('gender','male');   params.set('age', ADULT_AGE_QUERY); params.set('best','300-399'); }
    else if (key === 'mens')       { params.set('gender','male');   params.set('age', ADULT_AGE_QUERY); params.set('best','u300'); }
    else if (key === 'womens')     { params.set('gender','female'); }
    else if (key === 'under12')    { params.set('age','u14'); }
    else if (key === 'youth')      { params.set('age','14-16'); }
    const qs = params.toString();
    return qs ? `/leaderboard?${qs}` : '/leaderboard';
  };

  // One card and one section layout for BOTH the weekly and all-time rows, so
  // the two can never drift apart again. The only difference is the accent in
  // VIEW_THEME (module level, above the component).
  // One row layout for every leader list on the page (category cards and the
  // top-5 panel in the feature section). `big` is the larger panel version.
  const leaderRow = (e, i, big) => {
    const org = orgFor(e.orgId);
    return (
      <div key={e.id} style={{display:'flex',alignItems:'center',gap:12,padding:big?'14px 0':'11px 0',borderTop:i===0?'none':`1px solid ${BDR}`}}>
        <span style={{width:big?24:20,flexShrink:0,fontFamily:SANS,fontSize:big?15:13,fontWeight:700,color:i===0?ORG:DIM,fontVariantNumeric:'tabular-nums'}}>{i+1}</span>
        <div style={{minWidth:0,flex:1}}>
          <div style={{fontFamily:SANS,fontWeight:600,fontSize:big?16:14,color:TXT,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{e.player}</div>
          <div style={{display:'flex',alignItems:'center',gap:6,marginTop:3,minWidth:0}}>
            {org?.avatarUrl && <img src={org.avatarUrl} alt={org.courseName || ''} onError={ev=>ev.target.style.display='none'} style={{width:16,height:16,borderRadius:'50%',objectFit:'cover',flexShrink:0}}/>}
            {org?.country && <span title={org.country} style={{flexShrink:0,lineHeight:0}}>{cloneElement(countryFlag(org.country),{style:{width:18,height:13,objectFit:'cover',borderRadius:2,display:'block'}})}</span>}
            <span style={{fontFamily:SANS,fontSize:12,color:DIM,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
              {e.is_simulator ? 'Simulator' : org?.courseName||'—'}
            </span>
          </div>
        </div>
        <div style={{flexShrink:0,fontFamily:SANS,fontVariantNumeric:'tabular-nums'}}>
          <span style={{fontSize:big?22:18,fontWeight:700,color:TXT}}>{cvt(e.dist)}</span>
          <span style={{fontSize:12,color:DIM,marginLeft:3}}>{unitLbl}</span>
        </div>
      </div>
    );
  };

  // One card and one section layout for BOTH the weekly and all-time rows, so
  // the two can never drift apart again.
  const leaderCard = (cat, view) => {
    const { top3 } = cat;
    const weekly = view === 'weekly';
    return (
      <div
        className="rb-lb-card"
        onClick={()=>{
          if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_category_card_click',{event_category:'engagement',section:view,category:cat.key});
          router.push(categoryHref(cat.key, !weekly));
        }}
        style={{background:BG2,border:`1px solid ${BDR}`,borderRadius:R_CARD,padding:'18px 18px 8px',display:'flex',flexDirection:'column',width:'100%',minWidth:0,minHeight:236,cursor:'pointer',transition:'border-color .15s'}}>
        <span style={{fontFamily:SANS,fontSize:15,color:TXT,fontWeight:700,marginBottom:8}}><BombSquadLabel text={cat.label} /></span>
        <div style={{flex:1,display:'flex',flexDirection:'column',justifyContent:top3.length===0?'center':'flex-start'}}>
          {top3.length === 0 ? <EmptySlot weekly={weekly} /> : top3.map((e, i) => leaderRow(e, i, false))}
        </div>
      </div>
    );
  };

  const merchBanner = (section) => SHOW_MERCH_BANNER && (
            <Link
              href="/shop"
              className="rb-merch"
              onClick={()=>{if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_merch_banner_click',{event_category:'engagement',section});}}
              style={{background:ORG,borderRadius:R_CARD-4}}
            >
              {merchImages.length > 0 && (
                <span className="rb-merch-shots" aria-hidden="true">
                  {merchImages.map(src => (
                    <span key={src} className="rb-merch-shot">
                      <img src={src} alt="" loading="lazy" decoding="async" style={{transform:`scale(${MERCH_ZOOM})`}} />
                    </span>
                  ))}
                </span>
              )}
              <span className="rb-merch-copy">
                <span className="rb-merch-title" style={{fontFamily:DISP}}>RIP IT. WEAR IT.</span>
                <span className="rb-merch-sub" style={{fontFamily:SANS}}>Official Ripping Bombs caps, tees and gear</span>
              </span>
              {/* White slanted end, mirroring the TeeClaw banner's offer panel */}
              <span className="rb-merch-end" style={{fontFamily:DISP}}>
                SHOP MERCH
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>
              </span>
            </Link>
  );

  // ── Points race: replaces the weekly leaders once the league is live ──
  const championships = buildChampionships();
  const champIndex = currentChampionshipIndex(championships, today);
  const champ = championships.find(c => c.index === champIndex);
  const compWeek = Math.max(1, weekOf(today, champ));
  const { start: wkStart, end: wkEnd } = weekBounds(compWeek, champ);
  const dayLabel = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  // 'season' = running totals. 'week' = this week's drives only, with the points
  // each player would earn if the week closed now.
  const pointsBoards = leagueLive ? CHAMPIONSHIP_CATEGORIES.map(cat => {
    const table = computeStandings({
      entries: [...approved.filter(e => !eventEntryIds.includes(e.id)), ...sampleDrives],
      clubs: orgs, championships, championshipIndex: champIndex, categoryId: cat.id,
    });
    const rows = boardView === 'season' ? table : table
      .flatMap(p => p.weeks
        .filter(w => w.week === compWeek)
        .map(w => ({ key: p.key, player: p.player, position: w.rank, points: w.points, bestDist: w.best.dist })))
      .sort((x, y) => x.position - y.position);
    const openThisWeek = !table.some(p => p.weeks.some(w => w.week === compWeek));
    return { key: cat.id, label: cat.label, all: rows, rows: rows.slice(0,8), openThisWeek };
  }) : [];

  // Categories nobody has entered this week, shown in the live header.
  const openCount = pointsBoards.filter(c => c.openThisWeek).length;

  // The signed-in player (simulator accounts only: a venue account covers many players)
  const meId = loggedOrg?.accountType === 'simulator' ? String(loggedOrg.id) : null;
  const isMe = p => meId != null && String(p.key).startsWith(`${meId}|`);
  const onAnyBoard = pointsBoards.some(c => c.all.some(isMe));

  // Points rows are keyed "orgId|player name", so the player's country comes from that account.
  const countryOfRow = p => {
    const orgId = String(p.key).split('|')[0];
    return orgs.find(o => String(o.id) === orgId)?.country;
  };

  // One row of a points board. Also used for your own row when you're outside the top 8.
  const pointsRow = (p, i) => {
    const country = countryOfRow(p);
    return (
    <div key={p.key} style={{display:'flex',alignItems:'center',gap:10,padding:'7px 8px',margin:'0 -8px',borderTop:i===0?'none':`1px solid ${BDR}`,fontFamily:SANS,fontVariantNumeric:'tabular-nums',background:isMe(p)?'rgba(255,0,144,0.14)':'transparent',boxShadow:isMe(p)?`inset 3px 0 0 ${ORG}`:'none'}}>
      <span style={{width:18,flexShrink:0,fontSize:13,fontWeight:700,color:i===0?ORG:DIM}}>{p.position}</span>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:14,fontWeight:600,color:TXT,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{p.player}{isMe(p) && <span style={{marginLeft:6,fontSize:9,fontWeight:800,letterSpacing:1,background:ORG,color:'#000',borderRadius:4,padding:'2px 5px',verticalAlign:'middle'}}>YOU</span>}</div>
        <div style={{display:'flex',alignItems:'center',gap:6,fontSize:12,color:DIM,marginTop:3}}>
          {country && <span title={country} style={{flexShrink:0,lineHeight:0}}>{cloneElement(countryFlag(country),{style:{width:18,height:13,objectFit:'cover',borderRadius:2,display:'block'}})}</span>}
          <span>{cvt(p.bestDist)} {unitLbl}</span>
        </div>
      </div>
      <div style={{flexShrink:0}}>
        <span style={{fontSize:20,fontWeight:700,color:i===0?ORG:TXT}}>{p.points}</span>
        <span style={{fontSize:12,color:DIM,marginLeft:3}}>pts</span>
      </div>
    </div>
    );
  };

  // What it takes to climb one place
  const chase = (all, me) => {
    const above = all[all.indexOf(me) - 1];
    if (!above) return '';
    if (boardView === 'week') return `Beat ${cvt(above.bestDist)} ${unitLbl} to move up`;
    const gap = above.points - me.points;
    return gap > 0 ? `${gap} pts to draw level with the place above` : 'Level on points with the place above';
  };

  const pointsCard = (cat) => (
    <div
      className="rb-lb-card"
      onClick={()=>{
        if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_points_card_click',{event_category:'engagement',category:cat.key});
        router.push('/2027-standings');
      }}
      style={{background:BG2,border:`1px solid ${BDR}`,borderRadius:R_CARD,padding:'18px 18px 8px',display:'flex',flexDirection:'column',width:'100%',minWidth:0,minHeight:236,cursor:'pointer'}}
    >
      <span style={{fontFamily:SANS,fontSize:15,color:TXT,fontWeight:700,marginBottom:8}}><BombSquadLabel text={cat.label} /></span>
      {cat.rows.length === 0 ? (
        <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',textAlign:'center',gap:8,paddingBottom:10}}>
          <div style={{fontFamily:DISP,fontSize:44,lineHeight:1,color:ORG}}>{POINTS_TABLE[0]} PTS</div>
          <div style={{fontFamily:SANS,fontSize:13,color:MUT}}>Up for grabs. Be first on the board.</div>
          <Link href="/submit" onClick={e=>e.stopPropagation()} style={{...btnPrimary,fontSize:13,padding:'8px 18px',textDecoration:'none',marginTop:4}}>Submit your drive</Link>
        </div>
      ) : (
        <>
          {cat.rows.map(pointsRow)}
          {(() => {
            const me = cat.all.find(isMe);
            if (!me || cat.rows.includes(me)) return null;
            return (
              <div style={{borderTop:`2px dashed ${BDR}`,marginTop:4,paddingTop:4}}>
                {pointsRow(me, 1)}
                <div style={{fontFamily:SANS,fontSize:12,color:ORG,fontWeight:600,padding:'4px 0'}}>{chase(cat.all, me)}</div>
              </div>
            );
          })()}
        </>
      )}
    </div>
  );

  const pointsSection = () => (
    <div className="rb-lb-section" style={{padding:`${SECTION_TOP} 0 0`}}>
      <div style={WRAP}>
        <div className="rb-lb-header" style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',marginBottom:24,flexWrap:'wrap',gap:12}}>
          <div>
            <div className="rb-lb-eyebrow" style={{display:'flex',alignItems:'center',gap:8,fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:8}}>
              <span style={{width:8,height:8,borderRadius:'50%',background:ORG}}/>
              {champ.name} · {champ.months}
            </div>
            <h2 className="rb-lb-title" style={H2}>The 2027 points race</h2>
          </div>
          <Link className="rb-lb-more" href="/2027-standings" style={{color:ORG,fontFamily:SANS,fontWeight:600,fontSize:15,padding:'8px 0',textDecoration:'none',whiteSpace:'nowrap'}}>View full standings</Link>
        </div>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:10,marginBottom:16}}>
          <div role="group" aria-label="Points view" style={{display:'inline-flex',border:`1px solid ${BDR}`,borderRadius:999,padding:3}}>
            {[['week','This week'],['season','Live standings']].map(([key,label]) => (
              <button key={key} type="button" aria-pressed={boardView===key}
                onClick={()=>{
                  setBoardView(key);
                  if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_points_toggle',{event_category:'engagement',view:key});
                }}
                style={{fontFamily:SANS,fontSize:13,fontWeight:700,border:'none',borderRadius:999,padding:'8px 16px',cursor:'pointer',background:boardView===key?ORG:'transparent',color:boardView===key?'#fff':MUT}}>
                {label}
              </button>
            ))}
          </div>
          <span style={{fontFamily:SANS,fontSize:13,color:MUT}}>
            {boardView === 'week'
              ? `Week ${compWeek}: ${dayLabel(wkStart)} – ${dayLabel(wkEnd)}. Points are provisional until it closes.`
              : 'Season totals, including this week so far.'}
          </span>
        </div>
        {meId && !onAnyBoard && (
          <div style={{fontFamily:SANS,fontSize:14,color:TXT,border:`1px solid ${ORG}`,borderRadius:R_CARD-4,padding:'12px 14px',marginBottom:16}}>
            You’re not on {boardView === 'week' ? 'this week’s board' : 'the board'} yet.{' '}
            <Link href="/submit" style={{color:ORG,fontWeight:700}}>Submit your drive</Link>
          </div>
        )}
        <InfiniteScrollRow items={pointsBoards} cardWidth={256} renderItem={pointsCard}/>
        <div style={{marginTop:16}}>{merchBanner('points')}</div>
      </div>
    </div>
  );

  // ── Live hero: a deliberately different look, so returning visitors see the comp has started ──
  const liveHero = () => (
    <div id="distance-calculator" className="rb-live" style={{background:ORG}}>
      <div className="rb-live-in" style={{...WRAP,padding:'clamp(28px,4vw,40px) 24px'}}>
        <div className="rb-live-copy">
          <div className="rb-live-badge" style={{fontFamily:SANS}}>
            <span className="rb-live-dot" style={{background:ORG}}/>
            Live now · Week {compWeek} of {WEEKS_PER_CHAMPIONSHIP}
          </div>
          <h1 style={{margin:0,fontWeight:400}}>
            <span className="rb-live-kicker" style={{fontFamily:SANS}}>2027 long drive leaderboard</span>
            <span className="rb-live-title" style={{fontFamily:DISP}}>OUTDRIVE<br/>{' '}THE WORLD</span>
          </h1>
          <p className="rb-live-sub" style={{fontFamily:SANS}}>
            Any distance scores. Enter for at least {POINTS_FLOOR} points, win your category for {POINTS_TABLE[0]}.
          </p>
          {openCount > 0 && (
            <p className="rb-live-open" style={{fontFamily:SANS}}>
              {openCount} of {pointsBoards.length} categories {openCount === 1 ? 'has' : 'have'} no leader yet this week. {POINTS_TABLE[0]} points up for grabs{openCount === 1 ? '' : ' in each'}.
            </p>
          )}
          <WeekClock week={compWeek} closesAt={wkEnd + 1}/>
          <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
            <button onClick={()=>{
              if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_register_click',{event_category:'engagement',location:'hero_live'});
              router.push('/submit');
            }} style={{...btnPrimary,background:'#0a0a0a',color:'#fff'}}>Submit your drive</button>
            <button onClick={()=>router.push('/2027-standings')} style={{...btnGhost,background:'transparent',color:'#fff',border:'2px solid #fff'}}>View standings</button>
          </div>
          <p className="rb-live-easy" style={{fontFamily:SANS}}>Free to enter. Just a photo of your sim screen showing the distance.</p>
          <Link href="/trophy" className="rb-live-prize" style={{fontFamily:SANS}}>
            <img src={HERO_TROPHY_SRC} width={466} height={979} alt=""/>
            Play for the 2027 trophy
          </Link>
        </div>
        <Link href="/trophy" className="rb-live-trophy" aria-label="See the 2027 trophy">
          <img src={HERO_TROPHY_SRC} width={466} height={979} alt="The 2027 Golf Simulator League trophy"/>
        </Link>
      </div>
    </div>
  );

  const leaderSection = ({ view, eyebrow, title, items }) => {
    const theme = VIEW_THEME[view];
    return (
      <div className="rb-lb-section" style={{padding:`${SECTION_TOP} 0 0`}}>
        <div style={WRAP}>
          <div className="rb-lb-header" style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',marginBottom:24,flexWrap:'wrap',gap:12}}>
            <div>
              <div className="rb-lb-eyebrow" style={{display:'flex',alignItems:'center',gap:8,fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:8}}>
                {view === 'weekly' && <span style={{width:8,height:8,borderRadius:'50%',background:theme.accent}}/>}
                {eyebrow}
              </div>
              <h2 className="rb-lb-title" style={H2}>{title}</h2>
            </div>
            <button className="rb-lb-more" onClick={()=>{
              if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_full_leaderboard_click',{event_category:'engagement',section:view});
              router.push(view === 'weekly' ? '/leaderboard?allTime=0' : '/leaderboard?allTime=1');
            }} style={{background:'none',border:'none',color:ORG,fontFamily:SANS,fontWeight:600,fontSize:15,padding:'8px 0',cursor:'pointer',whiteSpace:'nowrap'}}>View full leaderboard</button>
          </div>
          {view === 'weekly' && merchBanner('weekly')}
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
                style={{display:'flex',alignItems:'stretch',overflow:'hidden',textDecoration:'none',border:`1px solid ${BDR}`,borderRadius:R_CARD-4,minHeight:48,background:TC_GREEN}}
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
          <InfiniteScrollRow items={items} cardWidth={256} renderItem={cat => leaderCard(cat, view)}/>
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
      <div className="rb-home" style={{animation:'fi .4s ease'}}>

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
        {leagueLive ? liveHero() : (
        <div id="distance-calculator" className="rb-hero" style={{position:'relative',overflow:'hidden',backgroundImage:'url(https://images.pexels.com/videos/33511561/tee-shot-33511561.jpeg?auto=compress&cs=tinysrgb&h=627&fit=crop&w=1200)',backgroundSize:'cover',backgroundPosition:'center'}}>
          {showHeroVideo && (
            <video autoPlay muted loop playsInline preload="none" poster="https://images.pexels.com/videos/33511561/tee-shot-33511561.jpeg?auto=compress&cs=tinysrgb&h=627&fit=crop&w=1200"
              className="rb-hero-video"
              style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'cover',display:'block',filter:'brightness(0.45)'}}>
              {/* TODO: self-hosted, compressed replacement — see comment above the
                  component for exact steps. Once /public/hero/hero-drive.mp4 exists,
                  swap the src below from the hotlinked Pexels file to it. */}
              <source src="https://videos.pexels.com/video-files/33511561/14252773_2560_1440_60fps.mp4" type="video/mp4"/>
            </video>
          )}
          <div style={{position:'absolute',inset:0,background:'linear-gradient(90deg,rgba(0,0,0,0.8) 0%,rgba(0,0,0,0.5) 55%,rgba(0,0,0,0.15) 100%),linear-gradient(to top,rgba(0,0,0,0.5),rgba(0,0,0,0) 45%)'}}/>
          <div className="rb-hero-content" style={{...WRAP,position:'relative',zIndex:1,minHeight:'clamp(440px,66vh,620px)',padding:'48px 24px clamp(36px,6vw,64px)',display:'flex',flexDirection:'column',justifyContent:'flex-end',alignItems:'flex-start',textAlign:'left'}}>
            <div className={`rb-hero-trophy${HERO_TROPHY_ON_MOBILE ? ' rb-hero-trophy-m' : ''}`}>
              <div className="rb-hero-trophy-glow" aria-hidden="true"/>
              <Link href="/trophy" aria-label="See the 2027 trophy" onClick={()=>{if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_trophy_click',{event_category:'engagement',location:'hero'});}} style={{position:'relative',display:'flex',flexDirection:'column',alignItems:'center',textDecoration:'none'}}>
                <img className="rb-hero-trophy-img" src={HERO_TROPHY_SRC} width={466} height={979} decoding="async" alt="The 2027 Golf Simulator League trophy"/>
              </Link>
            </div>
            <h1 className="rb-hero-title" style={{fontFamily:SANS,fontSize:'clamp(40px,7vw,76px)',fontWeight:800,color:'#fff',lineHeight:1.02,letterSpacing:-2,margin:'0 0 16px',maxWidth:760}}>
              Long drive leaderboard
            </h1>
            {leagueLive ? (
              <p className="rb-hero-sub" style={{fontFamily:SANS,fontSize:17,color:'rgba(255,255,255,0.78)',maxWidth:480,margin:'0 0 28px',lineHeight:1.6}}>
                The 2027 season is under way. Submit one drive a week and climb your category.
              </p>
            ) : (
              <>
                <p className="rb-hero-sub" style={{fontFamily:SANS,fontSize:17,color:'rgba(255,255,255,0.78)',maxWidth:480,margin:'0 0 20px',lineHeight:1.6}}>
                  The 2027 Golf Simulator League starts in
                </p>
                <HeroCountdown/>
              </>
            )}
            <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
              <button onClick={()=>{
                if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_register_click',{event_category:'engagement',location:'hero_countdown'});
                router.push(leagueLive ? '/submit' : '/register');
              }} style={btnPrimary}>
                {leagueLive ? 'Submit your drive' : 'Register free'}
              </button>
              <button onClick={()=>{
                if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_2027_find_out_more_click',{event_category:'engagement',location:'hero_countdown'});
                router.push(leagueLive ? '/2027-standings' : '/2027-championship');
              }} style={btnGhost}>
                {leagueLive ? 'View standings' : 'How the league works'}
              </button>
            </div>
          </div>
        </div>
        )}

        {/* WEEKLY LEADERS — set SHOW_WEEKLY_LEADERS to false to hide */}
        {leagueLive ? pointsSection() : SHOW_WEEKLY_LEADERS && leaderSection({
          view: 'weekly',
          eyebrow: currentWeekLabel,
          title: 'Category leaders this week',
          items: weeklyLeaders,
        })}

        {/* ALL-TIME LEADERS */}
        {leaderSection({
          view: 'all_time',
          eyebrow: 'Hall of records',
          title: 'All-time category leaders',
          items: allTimeLeaders,
        })}

        {/* REAL DRIVES — latest proof photos, below both leaderboards */}
        <DrivePhotoGrid items={drivePhotos} cvt={cvt} unitLbl={unitLbl} bestMap={bestMap}/>

        {/* WHERE DO I RANK — moved out of the hero (now the 2027 countdown) to sit below both leaderboards.
            Computed live against real entries/orgs; registering from here carries the visitor's
            answers through to the real submission form. */}
        <div style={{padding:`${SECTION_TOP} 0 0`}}>
          <div style={WRAP}>
            <div style={{...panel,padding:'clamp(28px,5vw,56px) clamp(20px,4vw,48px)',display:'flex',flexDirection:'column',alignItems:'center',textAlign:'center'}}>
              <h2 style={H2}>Where would your drive rank?</h2>
              <p style={{...LEAD,margin:'12px auto 24px',maxWidth:480}}>
                See where your drive ranks against golfers worldwide, instantly.{' '}
                <a href="/sim-distance-real-or-fake" onClick={()=>{if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_sim_link_click',{event_category:'engagement'});}} style={{color:ORG,textDecoration:'underline'}}>
                  Think your sim number might be inflated?
                </a>
              </p>
              <div style={{width:'100%',maxWidth:720}}>
                <InstantRankWidget entries={entries.filter(e => !e.evidence_required)} orgs={orgs}/>
              </div>
            </div>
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
            { value: totalDrives, label: 'Drives submitted' },
            { value: countries,   label: 'Countries' },
            { value: competitors, label: 'Competitors' },
          ];
          return (
            <div style={{padding:`${SECTION_TOP} 0 0`}}>
              <div className="rb-stats" style={{...WRAP,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:'32px 24px',textAlign:'center'}}>
                {stats.map(({value,label})=>(
                  <div key={label}>
                    <div className="rb-stat-num" style={{fontFamily:SANS,fontSize:'clamp(40px,6vw,64px)',fontWeight:700,color:TXT,letterSpacing:-1.5,lineHeight:1,fontVariantNumeric:'tabular-nums'}}>{value}</div>
                    <div className="rb-stat-label" style={{fontFamily:SANS,fontSize:14,color:MUT,marginTop:8}}>{label}</div>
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
        <div style={{padding:`${SECTION_TOP} 0 0`}}>
          <div style={WRAP}>
            <div style={{...panel,padding:'clamp(28px,5vw,56px)',display:'flex',flexWrap:'wrap',alignItems:'center',gap:32}}>
              <div style={{flex:'1 1 320px',minWidth:0}}>
                <div style={{display:'flex',alignItems:'center',gap:8,fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:12}}>
                  <span style={{width:8,height:8,borderRadius:'50%',background:ORG}}/>
                  {leagueLive ? 'Live now' : 'Launching January 2027'}
                </div>
                <h2 style={{...H2,fontSize:'clamp(28px,4vw,44px)',marginBottom:14}}>The world's biggest drive competition</h2>
                <p style={{...LEAD,margin:'0 0 22px',maxWidth:560}}>
                  The Ripping Bombs 2027 Simulator Championship — six categories, one drive per week, points accumulating all season. Open to any registered simulator user, anywhere in the world, completely free. This could be the largest amateur golf competition ever run.
                </p>
                <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                  {[['1st',100],['2nd',70],['3rd',50],['4th',40],['5th',30],['6th',20],['Any entry',10]].map(([label,pts],i)=>(
                    <div key={label} style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:TXT,border:`1px solid ${i===0?ORG:BDR}`,borderRadius:999,padding:'6px 12px'}}>
                      {label} <span style={{color:MUT,fontWeight:500}}>{pts} pts</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{display:'flex',flexDirection:'column',gap:10,flexShrink:0,width:'100%',maxWidth:240}}>
                <Link href="/trophy" aria-label="See the 2027 trophy" onClick={()=>{if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_trophy_click',{event_category:'engagement',location:'2027_promo'});}}
                  style={{display:'flex',justifyContent:'center',marginBottom:10,padding:'8px 0',background:'radial-gradient(closest-side, rgba(255,255,255,0.10), rgba(255,255,255,0))'}}>
                  <img src={HERO_TROPHY_SRC} width={466} height={979} loading="lazy" decoding="async" alt="The 2027 Golf Simulator League trophy"
                    style={{display:'block',height:'clamp(170px,26vw,230px)',width:'auto',filter:'drop-shadow(0 14px 14px rgba(0,0,0,0.6))'}}/>
                </Link>
                <button onClick={()=>{
                  if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_2027_find_out_more_click',{event_category:'engagement'});
                  router.push('/2027-championship');
                }} style={btnPrimary}>
                  Find out more
                </button>
                <button onClick={()=>{
                  if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_register_click',{event_category:'engagement',location:'2027_promo'});
                  router.push('/register');
                }} style={{...btnGhost,background:'transparent',border:`1px solid ${BDR}`}}>
                  Register free
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* FEATURES — three alternating rows: live product UI beside a short pitch */}
        <div style={{padding:`clamp(56px,8vw,112px) 0 0`}}>
          <div style={{...WRAP,display:'flex',flexDirection:'column',gap:'clamp(56px,9vw,112px)'}}>

            {/* 1. Standings — real top five, not a stock photo */}
            <div className="rb-feat-row">
              <div>
                <h2 style={H2}>Global long drive standings</h2>
                <p style={LEAD}>Compare verified drives from clubs, tournaments, and simulator sessions worldwide on one unified leaderboard.</p>
                <Link href="/leaderboard?allTime=1" style={textLink}>View the leaderboard</Link>
              </div>
              <div className="rb-feat-visual">
                {topFive.length ? (
                  <div style={{...panel,padding:'20px 24px 6px'}}>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:6}}>
                      <span style={{fontFamily:SANS,fontSize:15,fontWeight:700,color:TXT}}>All-time top 5</span>
                      <span style={{fontFamily:SANS,fontSize:12,color:DIM}}>All categories</span>
                    </div>
                    {topFive.map((e, i) => leaderRow(e, i, true))}
                  </div>
                ) : (
                  <img src="https://images.pexels.com/photos/10463463/pexels-photo-10463463.jpeg?auto=compress&cs=tinysrgb&w=900" alt="Golfer taking a drive" loading="lazy" style={{width:'100%',aspectRatio:'4 / 3',objectFit:'cover',display:'block',borderRadius:R_CARD+4}}/>
                )}
              </div>
            </div>

            {/* 2. Who it's for — three ways in */}
            <div className="rb-feat-row rev">
              <div>
                <h2 style={H2}>Free for clubs, events and individuals</h2>
                <p style={LEAD}>Golf clubs, tournament organisers, driving ranges, and individual simulator golfers can all register and submit for free.</p>
                <Link href="/register" style={textLink}>Register free</Link>
              </div>
              <div className="rb-feat-visual" style={{...panel,overflow:'hidden'}}>
                {[
                  {title:'Clubs and driving ranges',body:'Run a leaderboard for your venue.',href:'/for-venues'},
                  {title:'Tournament organisers',body:'Host an event with live results.',href:'/register?type=venue'},
                  {title:'Individual golfers',body:'Submit simulator drives and track your rank.',href:'/register'},
                ].map(({title,body,href},i)=>(
                  <Link key={title} href={href} className="rb-feat-item" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:16,padding:'22px 24px',textDecoration:'none',borderTop:i===0?'none':`1px solid ${BDR}`}}>
                    <div style={{minWidth:0}}>
                      <div style={{fontFamily:SANS,fontSize:17,fontWeight:700,color:TXT}}>{title}</div>
                      <div style={{fontFamily:SANS,fontSize:14,color:MUT,marginTop:4,lineHeight:1.5}}>{body}</div>
                    </div>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={MUT} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{flexShrink:0}}><polyline points="9 6 15 12 9 18"/></svg>
                  </Link>
                ))}
              </div>
            </div>

            {/* 3. Recognition */}
            <div className="rb-feat-row">
              <div>
                <h2 style={H2}>Recognition for big hitters</h2>
                <p style={LEAD}>Give golfers a place to showcase huge drives, earn rankings, and represent their club or themselves on a global platform.</p>
                <Link href="/submit" style={textLink}>Submit your drive</Link>
              </div>
              <div className="rb-feat-visual">
                <img src="https://images.pexels.com/photos/6572962/pexels-photo-6572962.jpeg?auto=compress&cs=tinysrgb&w=900" alt="Golfer celebrating a long drive" loading="lazy" style={{width:'100%',aspectRatio:'4 / 3',objectFit:'cover',display:'block',borderRadius:R_CARD+4}}/>
              </div>
            </div>

          </div>
        </div>

        {/* CTA */}
        <div style={{padding:`clamp(56px,8vw,112px) 0 0`}}>
          <div style={WRAP}>
            <div style={{...panel,textAlign:'center',padding:'clamp(40px,7vw,72px) 24px'}}>
              <h2 style={{...H2,fontSize:'clamp(28px,5vw,44px)'}}>Free to join. Free to submit.</h2>
              <p style={{...LEAD,margin:'12px auto 28px'}}>Built for golfers who love sending it.</p>
              <button onClick={()=>{
                if(typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_register_click',{event_category:'engagement',location:'bottom_cta_strip'});
                router.push('/register');
              }} style={btnPrimary}>Register free</button>
            </div>
          </div>
        </div>

        {/* FAQ */}
        <div style={{padding:`clamp(56px,8vw,112px) 24px clamp(56px,8vw,96px)`}}>
          <div style={{maxWidth:760,margin:'0 auto'}}>
            <h2 style={{...H2,marginBottom:24}}>FAQ</h2>
            <div style={{borderTop:`1px solid ${BDR}`}}>
              {faqs.map(({q,a},i)=>(
                <div key={i} style={{borderBottom:`1px solid ${BDR}`}}>
                  <button onClick={()=>{
                    if(openFaq!==i && typeof window!=='undefined'&&window.gtag) window.gtag('event','homepage_faq_open',{event_category:'engagement',question:q});
                    setOpenFaq(openFaq===i?null:i);
                  }} aria-expanded={openFaq===i} style={{width:'100%',background:'none',border:'none',padding:'20px 0',display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer',gap:16}}>
                    <span style={{fontFamily:SANS,fontSize:16,fontWeight:600,color:TXT,textAlign:'left'}}>{q}</span>
                    <span style={{fontFamily:SANS,fontSize:22,color:MUT,flexShrink:0,transform:openFaq===i?'rotate(45deg)':'none',transition:'transform .2s'}}>+</span>
                  </button>
                  <div style={{display:'grid',gridTemplateRows:openFaq===i?'1fr':'0fr',transition:'grid-template-rows .2s ease'}}>
                    <div style={{overflow:'hidden'}}>
                      <div style={{padding:'0 0 22px',fontFamily:SANS,fontSize:15,color:MUT,lineHeight:1.7}}>{a}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        {SHOW_EMAIL_SIGNUP && <EmailSignup/>}
      </div>
      <style jsx global>{`
        .rb-feat-row { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1.1fr); gap: clamp(32px,6vw,80px); align-items: center; }
        .rb-feat-row.rev .rb-feat-visual { order: -1; }
        .rb-merch { display: flex; align-items: stretch; gap: 14px; height: 50px; overflow: hidden; margin-bottom: 16px; border: 1px solid rgba(255,255,255,0.12); text-decoration: none; color: #fff; }
        .rb-merch-shots { display: flex; flex-shrink: 0; gap: 2px; }
        .rb-merch-shot { display: block; width: 72px; height: 100%; overflow: hidden; background: #f2f2f2; }
        .rb-merch-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .rb-merch-copy { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 14px; white-space: nowrap; overflow: hidden; }
        .rb-merch-title { font-size: clamp(18px, 5vw, 28px); line-height: 1; letter-spacing: 1px; }
        .rb-merch-sub { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
        .rb-merch-end { flex-shrink: 0; display: flex; align-items: center; gap: 8px; margin-left: -14px; padding: 0 16px 0 28px; background: #fff; color: #111; font-size: clamp(16px, 4.5vw, 22px); letter-spacing: 1px; white-space: nowrap; clip-path: polygon(14px 0, 100% 0, 100% 100%, 0 100%); }
        .rb-merch-end svg { transition: transform .2s; }
        .rb-merch:hover .rb-merch-end svg { transform: translateX(4px); }
        @media (max-width: 900px) { .rb-merch-sub { display: none; } }
        @media (max-width: 640px) {
          .rb-merch { gap: 8px; }
          .rb-merch-shot { width: 42px; }
          .rb-merch-shot:nth-child(3), .rb-merch-end svg { display: none; }
          .rb-merch-end { margin-left: -8px; padding: 0 10px 0 22px; }
        }
        .rb-live { overflow: hidden; }
        .rb-live-in { display: flex; align-items: center; justify-content: space-between; gap: 32px; color: #fff; }
        .rb-live-copy { min-width: 0; }
        .rb-live-badge { display: inline-flex; align-items: center; gap: 8px; background: #fff; color: #0a0a0a; font-size: 13px; font-weight: 800; letter-spacing: .5px; text-transform: uppercase; padding: 7px 14px; border-radius: 999px; margin-bottom: 14px; }
        .rb-live-dot { width: 9px; height: 9px; border-radius: 50%; animation: rbLive 1.4s ease-in-out infinite; }
        @keyframes rbLive { 50% { opacity: .25; } }
        .rb-live-kicker { display: block; font-size: 14px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 4px; }
        .rb-live-title { display: block; font-size: clamp(56px,7.5vw,88px); line-height: .95; letter-spacing: 1px; color: #0a0a0a; }
        .rb-live-sub { font-size: 17px; font-weight: 600; line-height: 1.55; max-width: 520px; margin: 10px 0 20px; }
        .rb-clock { display: inline-flex; align-items: center; gap: 18px; background: #0a0a0a; color: #fff; padding: 10px 34px 10px 18px; margin-bottom: 18px; clip-path: polygon(0 0, 100% 0, calc(100% - 18px) 100%, 0 100%); }
        .rb-clock-label { display: flex; flex-direction: column; font-size: 22px; line-height: 1; letter-spacing: 1px; white-space: nowrap; }
        .rb-clock-digits { display: flex; }
        .rb-clock-unit { display: flex; flex-direction: column; align-items: center; min-width: 52px; border-left: 1px solid rgba(255,255,255,0.18); }
        .rb-clock-num { font-size: 38px; line-height: 1; font-variant-numeric: tabular-nums; }
        .rb-clock-cap { font-size: 9px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: rgba(255,255,255,0.6); }
        @media (max-width: 640px) {
          .rb-clock { display: flex; justify-content: space-between; gap: 10px; padding: 10px 26px 10px 12px; }
          .rb-clock-label { font-size: 18px; }
          .rb-clock-unit { min-width: 40px; }
          .rb-clock-num { font-size: 30px; }
        }
        .rb-live-open { display: inline-block; background: #fff; color: #0a0a0a; font-size: 14px; font-weight: 800; line-height: 1.4; padding: 8px 12px; margin: 0 0 16px; max-width: 520px; }
        .rb-live-easy { font-size: 13px; font-weight: 600; margin: 12px 0 0; }
        .rb-live-prize { display: inline-flex; align-items: center; gap: 10px; margin-top: 14px; color: #fff; font-size: 14px; font-weight: 800; text-decoration: underline; }
        .rb-live-prize img { height: 56px; width: auto; display: block; }
        .rb-live-trophy { display: none; flex-shrink: 0; margin-right: clamp(0px,4vw,48px); }
        .rb-live-trophy img { display: block; height: 360px; width: auto; filter: drop-shadow(0 18px 18px rgba(0,0,0,0.45)); }
        @media (min-width: 900px) {
          .rb-live-trophy { display: block; }
          .rb-live-prize { display: none; }
          .rb-live-title br { display: none; }
        }
        .rb-feat-item:hover { background: rgba(255,255,255,0.04); }
        .rb-lb-card:hover { border-color: rgba(255,255,255,0.22) !important; }
        .rb-home button:focus-visible, .rb-home a:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        @media (max-width: 820px) {
          .rb-feat-row { grid-template-columns: minmax(0,1fr); }
          .rb-feat-row.rev .rb-feat-visual { order: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .rb-home, .rb-home * { animation: none !important; transition: none !important; }
        }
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
          /* Live stats: keep all three side by side instead of stacking */
          .rb-stats { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 12px !important; }
          .rb-stat-num { font-size: clamp(26px, 8.5vw, 38px) !important; letter-spacing: -1px !important; }
          .rb-stat-label { font-size: 12px !important; line-height: 1.3 !important; margin-top: 6px !important; }
        }
      `}</style>
      <style jsx>{`
        /* Hero trophy (desktop). Height tracks the hero's min-height so it never
           crowds the text column; the hero-content wrapper is position: relative. */
        .rb-hero-trophy { display: none; position: absolute; top: 28px; bottom: 24px; right: clamp(24px,4vw,72px); z-index: 0; flex-direction: column; align-items: center; justify-content: flex-end; }
        .rb-hero-trophy-glow { position: absolute; left: 50%; top: 46%; width: 130%; height: 120%; transform: translate(-50%,-50%); pointer-events: none;
          background: radial-gradient(closest-side, rgba(255,255,255,0.18), rgba(255,255,255,0) 100%); }
        .rb-hero-trophy-img { display: block; height: calc(clamp(440px,66vh,620px) - 100px); width: auto; filter: drop-shadow(0 22px 22px rgba(0,0,0,0.6)); transition: transform .4s ease; }
        .rb-hero-trophy:hover .rb-hero-trophy-img { transform: translateY(-4px); }
        @media (min-width: 1100px) { .rb-hero-trophy { display: flex; } }
        @media (max-width: 1099px) {
          .rb-hero-trophy-m { display: flex; top: 16px; bottom: auto; right: 12px; }
          .rb-hero-trophy-m .rb-hero-trophy-img { height: 150px; }
          .rb-hero-trophy-m .rb-hero-trophy-glow { display: none; }
        }
        @media (max-width: 640px) {
          /* Hero: less vertical padding, tighter title, shorter subtitle */
          .rb-hero-content {
            min-height: 420px !important;
            padding: 20px 20px 32px !important;
          }
          .rb-hero-title {
            font-size: clamp(36px, 11vw, 48px) !important;
            letter-spacing: -1px !important;
            margin-bottom: 12px !important;
          }
          .rb-hero-sub {
            margin: 0 0 16px !important;
            font-size: 15px !important;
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

    // Product photos for the merch banner. A Printful problem must never break the homepage.
    let merchImages = [];
    try {
      const { getShopProducts } = await import('../lib/printful');
      const products = await getShopProducts();
      merchImages = [...new Set(products.map(p => p.variants?.[0]?.images?.[0] || p.image).filter(Boolean))].slice(0, 3);
    } catch (e) {
      console.error('Homepage: could not load merch photos:', e.message);
    }

    // Venue event drives don't score league points.
    let eventEntryIds = [];
    try {
      const { data } = await supabase.from('entries').select('id').not('eventId', 'is', null);
      eventEntryIds = (data || []).map(e => e.id);
    } catch {}

    return {
      props: {
        eventEntryIds,
        builtAt: Date.now(),
        staticEntries: entries || [],
        staticOrgs: orgs || [],
        drivePhotos,
        merchImages,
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

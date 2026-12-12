import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import Head from 'next/head';
import { RBLogoWhite } from './Logo';
import { ORG, MUT, BDR, DIM, SANS, DISP } from '../lib/constants';


// Default social-share (Open Graph / Twitter) tags, inherited by every page that
// renders inside Layout. Each tag has a `key` so next/head de-dupes it: a page's
// own <Head> with the same key overrides this default (page Head renders after
// Layout's because it is a child).
const SITE_URL = 'https://www.rippingbombs.com';
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.png`; // 1200x630, lives in /public

// "Compatible with" marquee — brand logos live in /public/logos/.
// If a logo file is missing or fails to load, falls back to the brand name as text.
const SIM_BRANDS = [
  { name: 'Trackman', logo: '/logos/trackman.svg' },
  { name: 'Garmin Approach', logo: '/logos/garmin.svg' },
  { name: 'GCQuad', logo: '/logos/foresight-sports.svg' },
  { name: 'Full Swing', logo: '/logos/full-swing.svg' },
  { name: 'SkyTrak', logo: '/logos/skytrak.svg' },
];

function MarqueeLogo({ name, logo }) {
  const [failed, setFailed] = useState(false);
  const showLogo = logo && !failed;
  return (
    <div className="brand-chip" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: 34, minWidth: 112, padding: '0 18px', border: '1px solid rgba(255,255,255,0.10)', background: 'rgba(255,255,255,0.02)', transition: 'border-color .2s, background .2s', flexShrink: 0 }}>
      {showLogo ? (
        <div style={{ height: 22, width: 76, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <img
            className="brand-logo"
            src={logo}
            alt={name}
            width={76}
            height={22}
            onError={() => setFailed(true)}
            style={{ maxHeight: '100%', maxWidth: '100%', width: 'auto', height: 'auto', objectFit: 'contain', display: 'block', filter: 'grayscale(1) brightness(0) invert(1)', opacity: 0.55, transition: 'opacity .2s, filter .2s' }}
          />
        </div>
      ) : (
        <span style={{ fontFamily: SANS, fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.5)', letterSpacing: 1.5, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{name}</span>
      )}
    </div>
  );
}

// Mirrors nameToSlug() in pages/profile/[slug].jsx — keep in sync
function nameToSlug(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
}

// ───────────────────────────────────────────────────────────────────────────
// TEMPORARY CHRISTMAS TOUCH — a Santa hat on the logo and a tinsel garland
// draped under the header. Shows itself from 1 Dec to 6 Jan (visitor's local
// date). Preview any time with ?xmas=1 (turn off with ?xmas=0); the choice is
// remembered for the browser tab. To remove it for good, delete everything
// between these two banner comments plus the `xmas` lines in Layout.
// ───────────────────────────────────────────────────────────────────────────
function isChristmasSeason(date = new Date()) {
  const m = date.getMonth(); // 0 = Jan
  return m === 11 || (m === 0 && date.getDate() <= 6);
}

// Deterministic pseudo-random numbers, so the tinsel looks identical on every load.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const TINSEL_W = 300; // one repeat of the garland
const TINSEL_H = 44;

// Each strand is a swag drooping from the top edge, covered in short bristles.
const TINSEL_STRANDS = [
  { swags: 1, sag: 24, count: 300, len: [5, 11], core: '#c98a1c', colors: ['#fff1bd', '#f8d572', '#e9b13a', '#c98a1c'] },
  { swags: 2, sag: 13, count: 190, len: [4, 8], core: '#c4006f', colors: ['#ffd0ea', '#ff7cc6', '#ff2da4', '#e00084'] },
];

function buildTinsel() {
  const rnd = seededRandom(11);
  return TINSEL_STRANDS.map((st) => {
    const sw = TINSEL_W / st.swags;
    const byColor = st.colors.map(() => []);
    const core = [];
    for (let k = 0; k < st.swags; k++) {
      const x0 = k * sw, y0 = 2;
      const cx = x0 + sw / 2, cy = y0 + 2 * st.sag, x2 = x0 + sw;
      core.push(`M${x0} ${y0}Q${cx} ${cy} ${x2} ${y0}`);
      const n = Math.round(st.count / st.swags);
      for (let i = 0; i < n; i++) {
        const t = (i + rnd() * 0.9) / n;
        const mt = 1 - t;
        const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x2;
        const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y0;
        const tx = 2 * mt * (cx - x0) + 2 * t * (x2 - cx);
        const ty = 2 * mt * (cy - y0) + 2 * t * (y0 - cy);
        const ang = Math.atan2(ty, tx) + (rnd() < 0.5 ? -1 : 1) * (Math.PI / 2 + (rnd() - 0.5) * 1.5);
        const len = st.len[0] + rnd() * (st.len[1] - st.len[0]);
        byColor[Math.min(st.colors.length - 1, Math.floor(rnd() * st.colors.length))]
          .push(`M${px.toFixed(1)} ${py.toFixed(1)}l${(Math.cos(ang) * len).toFixed(1)} ${(Math.sin(ang) * len).toFixed(1)}`);
      }
    }
    return { core: core.join(''), coreColor: st.core, bristles: st.colors.map((color, i) => ({ color, d: byColor[i].join('') })) };
  });
}

let tinselCache = null;
const getTinsel = () => (tinselCache = tinselCache || buildTinsel());

const XMAS_CSS = `
.xmas-tinsel{position:absolute;left:0;right:0;top:calc(100% - 1px);height:${TINSEL_H}px;overflow:hidden;pointer-events:none;z-index:1}
.xmas-tinsel svg{display:block;width:100%;height:100%}
.xmas-shine{animation:xmas-shine 6s ease-in-out infinite}
@keyframes xmas-shine{0%{transform:translateX(0)}55%,100%{transform:translateX(115vw)}}
@media (prefers-reduced-motion:reduce){.xmas-shine{display:none}}
`;

function ChristmasTinsel() {
  const layers = getTinsel();
  return (
    <div className="xmas-tinsel" aria-hidden="true">
      <style dangerouslySetInnerHTML={{ __html: XMAS_CSS }} />
      <svg width="100%" height={TINSEL_H}>
        <defs>
          <pattern id="xmas-tinsel-pattern" width={TINSEL_W} height={TINSEL_H} patternUnits="userSpaceOnUse">
            {layers.map((l, i) => (
              <g key={i} fill="none" strokeLinecap="round">
                <path d={l.core} stroke={l.coreColor} strokeWidth="2.2" />
                {l.bristles.map((b) => <path key={b.color} d={b.d} stroke={b.color} strokeWidth="1.15" />)}
              </g>
            ))}
          </pattern>
          <mask id="xmas-tinsel-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height={TINSEL_H}>
            <rect width="100%" height={TINSEL_H} fill="url(#xmas-tinsel-pattern)" />
          </mask>
          <linearGradient id="xmas-shine-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".95" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="100%" height={TINSEL_H} fill="url(#xmas-tinsel-pattern)" />
        {/* A soft glint that sweeps along the tinsel now and then */}
        <g mask="url(#xmas-tinsel-mask)">
          <rect className="xmas-shine" x="-240" y="0" width="240" height={TINSEL_H} fill="url(#xmas-shine-grad)" />
        </g>
      </svg>
    </div>
  );
}

function ChristmasHat() {
  return (
    <svg
      aria-hidden="true"
      width="27"
      height="24"
      viewBox="0 0 60 54"
      style={{ position: 'absolute', right: -1, top: -15, transform: 'rotate(26deg)', transformOrigin: '45% 90%', pointerEvents: 'none' }}
    >
      <defs>
        <linearGradient id="xmas-hat-red" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e8343b" />
          <stop offset="1" stopColor="#b8181e" />
        </linearGradient>
        <radialGradient id="xmas-hat-pom" cx=".4" cy=".35" r=".7">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#d9dce4" />
        </radialGradient>
      </defs>
      <path d="M8 42 C9 27 20 11 35 6 C44 3 52 9 55 21 L49 23 C44 17 40 19 40 25 C40 32 46 38 56 42 Z" fill="url(#xmas-hat-red)" />
      <path d="M8 42 C9 28 17 15 28 9 C22 20 20 31 21 42 Z" fill="#7d0f14" opacity=".25" />
      <g fill="#fff">
        <rect x="3" y="39" width="56" height="9" rx="4.5" />
        <circle cx="7" cy="43.5" r="5" /><circle cx="16" cy="44.5" r="4.8" /><circle cx="26" cy="45" r="4.8" />
        <circle cx="36" cy="45" r="4.8" /><circle cx="46" cy="44.5" r="4.8" /><circle cx="55" cy="43.5" r="5" />
      </g>
      <rect x="4" y="39" width="54" height="2.4" rx="1.2" fill="#000" opacity=".09" />
      <circle cx="53.5" cy="23" r="6.2" fill="url(#xmas-hat-pom)" />
    </svg>
  );
}
// ─── end temporary Christmas touch ─────────────────────────────────────────

export default function Layout({ children, loggedOrg, onLogout, unit, setUnit, onAdminClick, pendingCount, onExitImpersonation }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  // Temporary Christmas touch — see the banner comment above isChristmasSeason.
  const [xmas, setXmas] = useState(false);
  useEffect(() => {
    if (!router.isReady) return;
    let force = router.query.xmas;
    try {
      if (force === '1' || force === '0') sessionStorage.setItem('rb_xmas', force);
      else force = sessionStorage.getItem('rb_xmas');
    } catch {}
    setXmas(force === '1' ? true : force === '0' ? false : isChristmasSeason());
  }, [router.isReady, router.query.xmas]);
  const isM = unit === 'm';
  const isActive = path => router.pathname === path;
  // Admin "view as" vs. an owner managing one of their own leaderboards.
  const adminView = !!loggedOrg?._impersonating && typeof window !== 'undefined' && window.localStorage.getItem('rb_admin_auth') === '1';

  // Close the menu with Escape (the click-away overlay handles mouse/touch).
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = e => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  // Menu links. They are ALWAYS rendered into the page HTML (the panel is hidden
  // with CSS, not unmounted) so search engines see every link on every page.
  // 'dup-desktop' items are already in the desktop top bar, so the dropdown hides
  // them there; on mobile they stay (the bar is replaced by the bottom tab bar).
  const MENU_EXPLORE = [
    ['How It Works', '/how-it-works', 'dup-desktop'],
    ['Leaderboard', '/leaderboard', 'dup-desktop'],
    ['Free Tracker', '/golf-drive-distance-tracker', ''],
    ['Hall of Fame', '/hall-of-fame', ''],
    ['For Venues', '/for-venues', ''],
    ['Create Your Own Leaderboard', '/create-your-own-golf-leaderboard', ''],
    ['Contact', '/contact', ''],
  ];
  const menuLink = (label, href, cls = '') => (
    <Link key={href} href={href} className={`menu-item ${cls}`.trim()} onClick={() => setMenuOpen(false)}
      style={isActive(href) ? { background: ORG, borderColor: ORG, color: '#111' } : undefined}>{label}</Link>
  );

  const NavBtn = ({ href, label }) => (
    <Link href={href} onClick={() => setMenuOpen(false)} style={{ display: 'inline-block', textDecoration: 'none', background: isActive(href) ? ORG : 'transparent', border: isActive(href) ? 'none' : '1px solid rgba(255,255,255,0.15)', color: isActive(href) ? '#111' : 'rgba(255,255,255,0.7)', fontFamily: SANS, fontWeight: 600, fontSize: 12, padding: '7px 16px', borderRadius: 0, cursor: 'pointer', letterSpacing: .3 }}>{label}</Link>
  );

  const UnitToggle = () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
      <span onClick={() => setUnit('yds')} style={{ fontFamily: SANS, fontSize: 12, fontWeight: 700, cursor: 'pointer', color: isM ? 'rgba(255,255,255,0.4)' : '#fff', userSelect: 'none' }}>yds</span>
      <div onClick={() => setUnit(isM ? 'yds' : 'm')} style={{ width: 42, height: 24, borderRadius: 12, background: isM ? ORG : 'rgba(255,255,255,0.2)', cursor: 'pointer', position: 'relative', border: '1px solid rgba(255,255,255,0.25)', flexShrink: 0 }}>
        <div style={{ position: 'absolute', top: 2, left: isM ? 18 : 2, width: 18, height: 18, borderRadius: '50%', background: '#fff', transition: 'left .22s' }}/>
      </div>
      <span onClick={() => setUnit('m')} style={{ fontFamily: SANS, fontSize: 12, fontWeight: 700, cursor: 'pointer', color: isM ? '#fff' : 'rgba(255,255,255,0.4)', userSelect: 'none' }}>m</span>
    </div>
  );

  return (
    <div className="site-shell" style={{ minHeight: '100vh', background: '#1a1a1a', color: '#f0f0f0', fontFamily: SANS }}>

      <Head>
        <meta key="og:site_name" property="og:site_name" content="Ripping Bombs" />
        <meta key="og:type" property="og:type" content="website" />
        <meta key="og:image" property="og:image" content={DEFAULT_OG_IMAGE} />
        <meta key="og:image:width" property="og:image:width" content="1200" />
        <meta key="og:image:height" property="og:image:height" content="630" />
        <meta key="og:image:alt" property="og:image:alt" content="Ripping Bombs — the global home of competition longest drives" />
        <meta key="twitter:card" name="twitter:card" content="summary_large_image" />
        <meta key="twitter:image" name="twitter:image" content={DEFAULT_OG_IMAGE} />
      </Head>

      {/* Impersonation banner — an admin viewing as another account, or an owner managing one of their leaderboards */}
      {loggedOrg?._impersonating && (
        <div style={{ background: adminView ? '#f59e0b' : ORG, padding: '9px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, position: 'relative', zIndex: 102, flexWrap: 'wrap' }}>
          <span style={{ fontFamily: SANS, fontSize: 12, fontWeight: 700, color: '#111', letterSpacing: .5, textTransform: 'uppercase' }}>
            {adminView
              ? <>👁 Viewing as {loggedOrg.courseName || loggedOrg.fullName} — Admin Mode</>
              : <>Managing {loggedOrg.courseName || loggedOrg.fullName}</>}
          </span>
          <button onClick={onExitImpersonation} style={{ background: '#111', border: 'none', color: adminView ? '#f59e0b' : ORG, fontFamily: SANS, fontWeight: 700, fontSize: 11, padding: '5px 12px', cursor: 'pointer' }}>{adminView ? 'Exit to Admin' : 'Back to my account'}</button>
        </div>
      )}

      {/* Announcement Banner — hidden on mobile via .promo-banner CSS rule */}
      {!bannerDismissed && (
        <div className="promo-banner" style={{ background: ORG, padding: '9px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 101 }}>
          <Link href="/register" style={{ textDecoration: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontFamily: SANS, fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: .5, textTransform: 'uppercase' }}>
              Submit Your Drive — Rank Globally, Instantly — FREE
            </span>
            <span style={{ fontFamily: SANS, fontSize: 11, fontWeight: 600, color: '#000', textDecoration: 'underline' }}>Register now</span>
          </Link>
          <button onClick={() => setBannerDismissed(true)} style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', fontSize: 16, cursor: 'pointer', lineHeight: 1, padding: '0 4px' }}>✕</button>
        </div>
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .desktop-nav{display:flex}
        .bottom-tabbar{display:none}
        @media(max-width:680px){
          .desktop-nav{display:none!important}
          .promo-banner{display:none!important}
          .site-header{padding:10px 14px!important}
          .mobile-how-it-works{display:flex!important}
          main{padding-bottom:calc(64px + env(safe-area-inset-bottom))!important}
          .bottom-tabbar{
            display:flex!important;
            position:fixed;left:0;right:0;bottom:0;z-index:200;
            background:rgba(14,14,14,0.98);
            border-top:1px solid rgba(255,255,255,0.08);
            backdrop-filter:blur(16px);
            padding:6px 6px calc(6px + env(safe-area-inset-bottom));
            justify-content:space-between;
            align-items:flex-end;
          }
        }
        .menu-btn{display:inline-flex;align-items:center;gap:8px;position:relative;background:transparent;border:1px solid rgba(255,255,255,0.15);color:rgba(255,255,255,0.8);font-family:${SANS};font-weight:600;font-size:12px;padding:7px 14px;letter-spacing:.3px;cursor:pointer;border-radius:0}
        .menu-btn:hover,.menu-btn[aria-expanded="true"]{border-color:${ORG};color:#fff}
        .more-panel{position:absolute;top:100%;left:0;right:0;display:none;flex-direction:column;gap:10px;padding:16px 22px 20px;background:rgba(14,14,14,0.98);border-bottom:1px solid rgba(255,255,255,0.08);z-index:99;max-height:calc(100vh - 70px);overflow-y:auto}
        .more-panel.open{display:flex;animation:slideDown .2s ease}
        .menu-item{display:block;text-decoration:none;text-align:left;background:transparent;border:1px solid rgba(255,255,255,0.12);color:rgba(255,255,255,0.8);font-family:${SANS};font-weight:600;font-size:14px;padding:12px 16px;border-radius:0;cursor:pointer;width:100%;box-sizing:border-box}
        .menu-sep{display:none}
        .menu-unit{display:flex;align-items:center;justify-content:space-between;padding:6px 2px;font-family:${SANS};font-size:12px;color:rgba(255,255,255,0.5)}
        @media(min-width:681px){
          .more-panel{left:auto;right:22px;width:290px;padding:6px;gap:0;border:1px solid rgba(255,255,255,0.1);box-shadow:0 14px 34px rgba(0,0,0,0.5)}
          .menu-item{border:none;font-size:13px;padding:11px 14px}
          .menu-item:hover{background:rgba(255,255,255,0.06)}
          .menu-sep{display:block;height:1px;background:rgba(255,255,255,0.08);margin:6px 8px}
          .menu-unit{padding:8px 14px}
          .dup-desktop{display:none!important}
        }
        @media(max-width:680px){.desktop-only-item{display:none!important}}
        @keyframes fi{from{opacity:0}to{opacity:1}}
        @keyframes slideDown{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}
        .brand-row:hover .brand-logo{opacity:1;filter:grayscale(1) brightness(0) invert(1);}
        .brand-row:hover .brand-chip{border-color:rgba(255,0,144,0.25);background:rgba(255,0,144,0.04);}

        /* Print mode — used by pages that render a print-only asset (e.g.
           /increase-bookings-poster) inside <main>. These use display:none
           rather than visibility:hidden so the hidden elements don't
           reserve layout space, which was previously causing a phantom
           blank page. The page itself only needs to render its own
           content in <main> — no fixed/absolute positioning required. */
        @media print {
          .site-shell { min-height: 0 !important; }
          .promo-banner, .site-header, .more-panel, .brand-marquee, .bottom-tabbar, footer {
            display: none !important;
          }
          main { margin: 0 !important; padding: 0 !important; }
        }
      `,
        }}
      />

      {/* HEADER */}
      <header className="site-header" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(14,14,14,0.97)', position: 'sticky', top: 0, zIndex: 100, backdropFilter: 'blur(16px)', padding: '14px 22px' }}>
        {xmas && <ChristmasTinsel />}
        <Link href="/" style={{ display: 'inline-flex', position: 'relative' }}>
          <RBLogoWhite height={30}/>
          {xmas && <ChristmasHat />}
        </Link>
        <nav aria-label="Primary" className="desktop-nav" style={{ gap: 10, alignItems: 'center' }}>
          <NavBtn href="/how-it-works" label="How It Works"/>
          <NavBtn href="/leaderboard" label="Leaderboard"/>
          {loggedOrg
            ? <><NavBtn href="/dashboard" label="Dashboard"/><NavBtn href="/submit" label="Submit Drive"/></>
            : <><NavBtn href="/login" label="Login"/><Link href="/register" style={{ textDecoration: 'none', display: 'inline-block', background: 'transparent', border: `1px solid ${ORG}`, color: ORG, fontFamily: SANS, fontWeight: 700, fontSize: 12, padding: '7px 16px', borderRadius: 0, cursor: 'pointer' }}>Register</Link></>
          }
          <button type="button" className="menu-btn" aria-expanded={menuOpen} aria-controls="site-menu" onClick={() => setMenuOpen(m => !m)}>
            <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true" focusable="false"><path d="M0 1h16M0 6h16M0 11h16" stroke="currentColor" strokeWidth="1.5"/></svg>
            Menu
            {pendingCount > 0 && <span style={{ position: 'absolute', top: -4, right: -4, width: 9, height: 9, background: ORG, borderRadius: '50%', display: 'block' }}/>}
          </button>
        </nav>
        <div className="mobile-how-it-works" style={{ display: 'none', alignItems: 'center', gap: 8 }}>
          <Link href="/how-it-works" style={{ textDecoration: 'none', display: 'inline-block', background: 'transparent', border: `1px solid ${ORG}`, color: ORG, fontFamily: SANS, fontWeight: 700, fontSize: 11, padding: '7px 12px', borderRadius: 0, cursor: 'pointer', letterSpacing: .3, whiteSpace: 'nowrap' }}>
            How It Works
          </Link>
          {!loggedOrg && (
            <Link href="/register" style={{ textDecoration: 'none', display: 'inline-block', background: ORG, border: `1px solid ${ORG}`, color: '#111', fontFamily: SANS, fontWeight: 700, fontSize: 11, padding: '7px 12px', borderRadius: 0, cursor: 'pointer', letterSpacing: .3, whiteSpace: 'nowrap' }}>
              Register
            </Link>
          )}
        </div>

        {/* Menu panel: a dropdown on desktop, a full-width sheet on mobile. Always in the
            HTML (hidden with CSS when closed) so its links stay crawlable. */}
        <nav id="site-menu" aria-label="Site menu" className={`more-panel${menuOpen ? ' open' : ''}`}>
          {MENU_EXPLORE.map(([label, href, cls]) => menuLink(label, href, cls))}
          <div className={`menu-sep${loggedOrg ? '' : ' dup-desktop'}`}/>
          {loggedOrg ? <>
            {menuLink('Dashboard', '/dashboard', 'dup-desktop')}
            {menuLink('Submit Drive', '/submit', 'dup-desktop')}
            <button type="button" className="menu-item" onClick={() => { onLogout(); setMenuOpen(false); }} style={{ color: '#f87171', borderColor: 'rgba(220,80,80,0.3)' }}>Log Out</button>
          </> : <>
            {menuLink('Login', '/login', 'dup-desktop')}
            {menuLink('Register', '/register', 'dup-desktop')}
          </>}
          <div className="menu-sep"/>
          <div className="menu-unit"><span>Distance units</span><UnitToggle/></div>
          <button type="button" className="menu-item desktop-only-item" onClick={() => { setMenuOpen(false); onAdminClick(); }} style={{ color: 'rgba(255,255,255,0.5)' }}>
            Admin{pendingCount > 0 && <span style={{ marginLeft: 8, background: ORG, color: '#111', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 8 }}>{pendingCount}</span>}
          </button>
        </nav>
      </header>

      {/* Click-away layer behind the open menu (sits under the sticky header). */}
      {menuOpen && <div aria-hidden="true" onClick={() => setMenuOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 98 }}/>}

      <main>{children}</main>

      {/* Bottom tab bar — mobile only, app-style nav */}
      <nav aria-label="Bottom navigation" className="bottom-tabbar">
        {[
          { href: '/', label: 'Home', icon: '⌂' },
          { href: '/leaderboard', label: 'Ranks', icon: '☰' },
        ].map(t => (
          <Link key={t.href} href={t.href} onClick={() => setMenuOpen(false)} style={{ textDecoration: 'none', flex: 1, color: isActive(t.href) ? ORG : 'rgba(255,255,255,0.55)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '11px 0 8px', cursor: 'pointer' }}>
            <span style={{ fontSize: 18, lineHeight: 1 }}>{t.icon}</span>
            <span style={{ fontFamily: SANS, fontSize: 10, fontWeight: 600 }}>{t.label}</span>
          </Link>
        ))}

        {/* Center raised submit button */}
        <Link href="/submit" onClick={() => setMenuOpen(false)} style={{ textDecoration: 'none', flex: 1, display: 'flex', justifyContent: 'center', position: 'relative', top: -16, cursor: 'pointer' }}>
          <span style={{ width: 50, height: 50, borderRadius: '50%', background: ORG, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, color: '#111', boxShadow: '0 4px 16px rgba(255,0,144,0.45)', border: '3px solid #1a1a1a' }}>＋</span>
        </Link>

        <Link href={loggedOrg ? '/dashboard' : '/login'} onClick={() => setMenuOpen(false)} style={{ textDecoration: 'none', flex: 1, color: isActive('/dashboard') ? ORG : 'rgba(255,255,255,0.55)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '11px 0 8px', cursor: 'pointer' }}>
          <span style={{ fontSize: 18, lineHeight: 1 }}>☻</span>
          <span style={{ fontFamily: SANS, fontSize: 10, fontWeight: 600 }}>{loggedOrg ? 'Dashboard' : 'Login'}</span>
        </Link>

        <button onClick={() => setMenuOpen(m => !m)} style={{ flex: 1, background: 'none', border: 'none', color: menuOpen ? ORG : 'rgba(255,255,255,0.55)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '11px 0 8px', cursor: 'pointer' }}>
          <span style={{ fontSize: 18, lineHeight: 1 }}>⋯</span>
          <span style={{ fontFamily: SANS, fontSize: 10, fontWeight: 600 }}>More</span>
        </button>
      </nav>

      <div className="brand-marquee" style={{ background:'#0e0e0e', borderTop:'1px solid rgba(255,255,255,0.06)', borderBottom:'1px solid rgba(255,255,255,0.06)', padding:'18px 16px' }}>
        <Link href="/supported-simulators" style={{ textDecoration: 'none', display: 'block', fontFamily:SANS, fontSize:9, fontWeight:700, letterSpacing:2, color:'rgba(255,255,255,0.18)', textTransform:'uppercase', textAlign:'center', marginBottom:12, cursor:'pointer' }}>Compatible with →</Link>
        <div className="brand-row" style={{ display:'flex', flexWrap:'wrap', justifyContent:'center', gap:10 }}>
          {SIM_BRANDS.map((brand, i) => (
            <MarqueeLogo key={i} name={brand.name} logo={brand.logo}/>
          ))}
        </div>
      </div>
      <SiteFooter/>
    </div>
  );
}

function SiteFooter() {
  const [enquiry, setEnquiry] = useState({ name: '', email: '', message: '' });
  const [sent, setSent] = useState(false);

  async function sendEnquiry() {
    if (!enquiry.name||!enquiry.email||!enquiry.message) return;
    try {
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'contact',
          subject: `Ripping Bombs Enquiry from ${enquiry.name}`,
          message: `Name: ${enquiry.name}\nEmail: ${enquiry.email}\n\nMessage:\n${enquiry.message}`,
        }),
      });
      setSent(res.ok ? 'success' : 'error');
      if (res.ok) setEnquiry({ name: '', email: '', message: '' });
    } catch {
      setSent('error');
    }
    setTimeout(() => setSent(false), 5000);
  }

  const inp = (val, onChange, placeholder, type='text', multi=false) => {
    const s = { width:'100%', background:'rgba(255,255,255,0.07)', border:'1px solid rgba(255,255,255,0.12)', padding:'9px 12px', color:'#fff', fontFamily:SANS, fontSize:13, outline:'none', resize:'none', boxSizing:'border-box' };
    return multi ? <textarea value={val} onChange={onChange} placeholder={placeholder} rows={3} style={s}/> : <input type={type} value={val} onChange={onChange} placeholder={placeholder} style={s}/>;
  };

  return (
    <footer style={{ background: '#0e0e0e', borderTop: '1px solid rgba(255,255,255,0.07)' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto', padding: '52px 18px 32px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 36, marginBottom: 40 }}>
          <div>
            <RBLogoWhite height={32}/>
            <div style={{ fontFamily: SANS, fontSize: 12, color: 'rgba(255,255,255,0.45)', marginTop: 14, marginBottom: 20, lineHeight: 1.7 }}>The global home of competition longest drives. Free to join, free to submit.</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[['Leaderboard','/leaderboard'],['Free Distance Tracker','/golf-drive-distance-tracker'],['All Guides & Leaderboards','/resources'],['Clubs & Events','/clubs'],['For Venues','/for-venues'],['Create Your Own Leaderboard','/create-your-own-golf-leaderboard'],['Register','/register'],['Login','/login'],['Contact Us','/contact']].map(([l,h]) => (
                <Link key={h} href={h} style={{ fontFamily: SANS, fontSize: 12, color: 'rgba(255,255,255,0.55)', textDecoration: 'none' }} onMouseEnter={e=>e.target.style.color=ORG} onMouseLeave={e=>e.target.style.color='rgba(255,255,255,0.55)'}>{l}</Link>
              ))}
            </div>
          </div>
          <div>
            <div style={{ fontFamily: SANS, fontSize: 10, fontWeight: 700, letterSpacing: 1.5, color: DIM, marginBottom: 12, textTransform: 'uppercase' }}>Leaderboards</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {[['Global Leaderboard','/leaderboard'],['Hall of Fame','/hall-of-fame'],['Biggest Hitters By Country','/biggest-hitters-by-country'],["Longest Men's Drives",'/longest-mens-drive'],["Longest Women's Drives",'/longest-womens-drive'],['Low Handicap','/longest-drive-low-handicap'],['Mid Handicap','/longest-drive-mid-handicap'],['High Handicap','/longest-drive-high-handicap'],['Seniors (55+)','/longest-drive-seniors'],['Under 12','/longest-drive-juniors-u12'],['Youth (13-16)','/longest-drive-juniors-13-16']].map(([l,h]) => (
                <Link key={h} href={h} style={{ display: 'block', fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.4)', textDecoration: 'none' }} onMouseEnter={e=>e.target.style.color=ORG} onMouseLeave={e=>e.target.style.color='rgba(255,255,255,0.4)'}>{l}</Link>
              ))}
            </div>
          </div>
          <div>
            <div style={{ fontFamily: SANS, fontSize: 10, fontWeight: 700, letterSpacing: 1.5, color: DIM, marginBottom: 12, textTransform: 'uppercase' }}>Golf Guides</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 20 }}>
              {[['Average Drive Distance','/average-golf-drive-distance-by-age'],['Longest Drives This Week','/longest-drives-this-week'],['How Far Do I Drive Compared To Others?','/how-far-do-i-drive-compared-to-others'],['Longest Drive Ever','/longest-golf-drive-ever'],['What Is A Good Drive?','/what-is-a-good-drive-in-golf'],['Long Drive Competition Guide','/golf-longest-drive-competition'],['Long Drive Equipment','/long-drive-golf-equipment'],['Supported Simulators','/supported-simulators']].map(([l,h]) => (
                <Link key={h} href={h} style={{ display: 'block', fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.4)', textDecoration: 'none' }} onMouseEnter={e=>e.target.style.color=ORG} onMouseLeave={e=>e.target.style.color='rgba(255,255,255,0.4)'}>{l}</Link>
              ))}
            </div>
            <div style={{ fontFamily: SANS, fontSize: 10, fontWeight: 700, letterSpacing: 1.5, color: DIM, marginBottom: 10, textTransform: 'uppercase' }}>Follow Us</div>
            <div style={{ display: 'flex', gap: 10 }}>
              <a href="https://www.instagram.com/rippingbombs/" target="_blank" rel="noreferrer" aria-label="Instagram" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, borderRadius: '50%', border: `1px solid ${ORG}`, textDecoration: 'none', transition: 'background .15s' }} onMouseEnter={e=>e.currentTarget.style.background='rgba(255,0,144,0.12)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={ORG} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
              </a>
              <a href="https://www.facebook.com/rippingbombs/" target="_blank" rel="noreferrer" aria-label="Facebook" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, borderRadius: '50%', border: `1px solid ${ORG}`, textDecoration: 'none', transition: 'background .15s' }} onMouseEnter={e=>e.currentTarget.style.background='rgba(255,0,144,0.12)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill={ORG}><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
              </a>
            </div>
          </div>
          <div>
            <div style={{ fontFamily: DISP, fontSize: 18, color: '#fff', letterSpacing: 1, marginBottom: 14 }}>GET IN TOUCH</div>
            {sent === 'success'
              ? <div style={{ background: 'rgba(255,0,144,0.1)', border: '1px solid rgba(255,0,144,0.3)', padding: 16, fontFamily: SANS, fontSize: 13, color: ORG }}>✓ Message sent!</div>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {inp(enquiry.name, e=>setEnquiry({...enquiry,name:e.target.value}), 'Your name')}
                  {inp(enquiry.email, e=>setEnquiry({...enquiry,email:e.target.value}), 'Your email', 'email')}
                  {inp(enquiry.message, e=>setEnquiry({...enquiry,message:e.target.value}), 'Your message...', 'text', true)}
                  <button onClick={sendEnquiry} style={{ background: 'transparent', border: `1px solid ${ORG}`, color: ORG, fontFamily: SANS, fontWeight: 700, fontSize: 12, padding: '10px 20px', cursor: 'pointer', letterSpacing: .5 }}>Send Enquiry →</button>
                </div>
            }
          </div>
        </div>
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 20, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>© 2026 rippingbombs.com · HRH Collective LTD</span>
            <Link href="/about" style={{ fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.3)', textDecoration: 'none' }} onMouseEnter={e=>e.target.style.color=ORG} onMouseLeave={e=>e.target.style.color='rgba(255,255,255,0.3)'}>About</Link>
            <Link href="/how-verification-works" style={{ fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.3)', textDecoration: 'none' }} onMouseEnter={e=>e.target.style.color=ORG} onMouseLeave={e=>e.target.style.color='rgba(255,255,255,0.3)'}>How Verification Works</Link>
            <Link href="/privacy" style={{ fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.3)', textDecoration: 'none' }} onMouseEnter={e=>e.target.style.color=ORG} onMouseLeave={e=>e.target.style.color='rgba(255,255,255,0.3)'}>Privacy</Link>
            <Link href="/terms" style={{ fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.3)', textDecoration: 'none' }} onMouseEnter={e=>e.target.style.color=ORG} onMouseLeave={e=>e.target.style.color='rgba(255,255,255,0.3)'}>Terms</Link>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: SANS, fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>The global home of competition longest drives</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

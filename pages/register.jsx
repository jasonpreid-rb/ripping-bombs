import { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { COUNTRIES, ORG, MUT, TXT, BG3, BDR, DIM, SANS } from '../lib/constants';
import { Card, Field, Btn } from '../components/UI';
import GoogleLoginButton from '../components/GoogleLoginButton';

const SIMULATORS = [
  "Trackman","Flightscope","GCQuad","Full Swing","Foresight Sports",
  "SkyTrak","Uneekor","Bushnell Launch Pro","Garmin Approach","Other"
];

// Optional Instagram handle — used to tag players in the weekly results posts.
// Adults only: no social handle is collected from anyone under HANDLE_MIN_AGE.
const HANDLE_MIN_AGE = 18;

// Accepts "@name", "name" or a pasted instagram.com link and keeps just the name.
function cleanHandle(v) {
  return String(v || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@+/, '')
    .replace(/[^A-Za-z0-9._]/g, '')
    .slice(0, 30);
}

// Whole years from a yyyy-mm-dd string (parsed by hand so time zones can't shift
// the day). Returns null while the date is empty or incomplete.
function ageFromDob(dob) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob || '');
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 1900) return null;
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age--;
  return age < 0 ? null : age;
}

// Leaderboard-owner tier copy — kept in sync with the Free / TV Display comparison on the dashboard.
// Players don't get a tier box: Premium isn't live yet, so there's nothing for them to decide.
const VENUE_TIER = {
  freeLabel: 'Free Leaderboard',
  freeItems: [
    'Your own leaderboard page — categories, ages, divisions',
    'Listed on Ripping Bombs, selectable by players',
    'Appears on the global leaderboard',
  ],
  paidLabel: 'TV Display & Sponsors',
  paidBadge: 'Free for 3 months',
  paidPrice: '$49/mo after',
  paidItems: [
    'Live leaderboard on a TV or big screen, always up to date',
    'Add a sponsor\u2019s logo to your screen',
    'Sell the sponsor slot to a local business — it typically covers the subscription with margin left over',
    'Run your own branded competitions — e.g. a youth long-drive night — with a shareable link, QR code and entry criteria',
  ],
  note: 'Every leaderboard starts on the free tier — upgrade to TV Display & Sponsors anytime from your dashboard, no card required to register.',
};

// ?type= values that open the leaderboard-owner form. The backend type stays
// 'club' for everyone who runs a leaderboard — venues, friends, workplaces,
// event committees — only the wording in the UI differs.
const CLUB_TYPES = ['club', 'venue', 'leaderboard', 'group'];

// Only ever follow a redirect that stays on this site.
const safeRedirect = v =>
  typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : null;

const track = (name, params = {}) => {
  if (typeof window !== 'undefined' && window.gtag) {
    window.gtag('event', name, { event_category: 'registration', ...params });
  }
};

// Venue logos are stored as base64 in the clubs row, so a raw phone photo can
// make the insert fail. Shrink to at most `max` px on the long side first.
function shrinkImage(file, max = 512) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const w0 = img.naturalWidth || max;
        const h0 = img.naturalHeight || max;
        const scale = Math.min(1, max / Math.max(w0, h0));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w0 * scale));
        canvas.height = Math.max(1, Math.round(h0 * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable image')); };
    img.src = url;
  });
}

const labelStyle = { display: 'block', fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, marginBottom: 5 };
const sectionStyle = { fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, marginTop: 6, marginBottom: 14, paddingTop: 18, borderTop: `1px solid ${BDR}` };
const helperStyle = { fontFamily: SANS, fontSize: 11, color: DIM, marginTop: -8, marginBottom: 14, lineHeight: 1.5 };

// Defined at module level (not inside the page component) so React keeps the
// same element between renders instead of remounting it on every keystroke.
function CountrySelect({ value, onChange }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={labelStyle}>
        Country <span style={{ color: ORG }}>*</span>
      </label>
      <div style={{ position: 'relative' }}>
        <select
          name="country"
          autoComplete="country"
          value={value}
          onChange={e => onChange(e.target.value)}
          style={{ width: '100%', background: BG3, border: `1px solid ${BDR}`, padding: '10px 36px 10px 14px', color: value ? TXT : DIM, fontFamily: SANS, fontSize: 14, outline: 'none', appearance: 'none', boxSizing: 'border-box', borderRadius: 8 }}
        >
          <option value="">Select country...</option>
          {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
        <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: DIM, fontSize: 10 }}>▾</span>
      </div>
    </div>
  );
}

function TierPreview() {
  const t = VENUE_TIER;
  const colStyle = { flex: '1 1 220px', minWidth: 0 };
  const headStyle = { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 };
  const tierLabelStyle = { fontFamily: SANS, fontSize: 13, fontWeight: 600 };
  const itemStyle = { display: 'flex', gap: 7, fontFamily: SANS, fontSize: 11.5, color: MUT, lineHeight: 1.5, marginBottom: 5 };
  const badgeStyle = { background: 'rgba(255,0,144,0.15)', color: ORG, border: '1px solid rgba(255,255,255,0.14)', borderRadius: 20, padding: '1px 7px', fontSize: 9, fontWeight: 700, letterSpacing: .3, whiteSpace: 'nowrap' };

  return (
    <div style={{ border: `1px solid ${BDR}`, background: BG3, padding: '16px 16px 14px', marginBottom: 14, borderRadius: 8 }}>
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div style={colStyle}>
          <div style={headStyle}>
            <span style={{ ...tierLabelStyle, color: MUT }}>{t.freeLabel}</span>
          </div>
          {t.freeItems.map(item => (
            <div key={item} style={itemStyle}>
              <span style={{ color: DIM }}>✓</span>
              <span>{item}</span>
            </div>
          ))}
        </div>
        <div style={colStyle}>
          <div style={headStyle}>
            <span style={{ ...tierLabelStyle, color: ORG }}>{t.paidLabel}</span>
            <span style={badgeStyle}>{t.paidBadge}</span>
          </div>
          {t.paidItems.map(item => (
            <div key={item} style={itemStyle}>
              <span style={{ color: ORG }}>✓</span>
              <span>{item}</span>
            </div>
          ))}
          <div style={{ fontFamily: SANS, fontSize: 11, marginBottom: 5 }}>
            <Link href="/golf-longest-drive-competition" style={{ color: ORG, textDecoration: 'underline' }}>
              See how venues run these events
            </Link>
          </div>
          <div style={{ fontFamily: SANS, fontSize: 11, color: TXT, marginTop: 4 }}>
            <strong style={{ color: ORG }}>{t.paidPrice}</strong>
          </div>
        </div>
      </div>
      <div style={{ fontFamily: SANS, fontSize: 10.5, color: DIM, marginTop: 12, paddingTop: 10, borderTop: `1px solid ${BDR}`, lineHeight: 1.5 }}>
        {t.note}
      </div>
    </div>
  );
}

export default function RegisterPage({ reg, setReg, doRegister }) {
  const router = useRouter();
  const redirectTo = router.isReady ? safeRedirect(router.query.redirect) : null;
  const isSimulator = reg.type !== 'club';
  const dobAge = ageFromDob(reg.dob);
  const canTagHandle = dobAge === null || dobAge >= HANDLE_MIN_AGE;

  // Arriving from the homepage rank widget (`dist` param) or the GPS tracker
  // (redirect back to /submit) means they're definitely a player, so the
  // player/venue switch is hidden for them.
  const playerFlow = router.isReady && (typeof router.query.dist === 'string' || (redirectTo || '').startsWith('/submit'));

  // 'auto'   → show the form only if the URL already settled the type
  // 'choose' → the visitor tapped "Change", show the chooser again
  // 'form'   → the visitor picked a type on the chooser
  const [stage, setStage] = useState('auto');

  // Outreach links (?type=venue / ?type=player) and the player hand-offs above
  // already know who is registering, so they skip the chooser.
  const typeParam = router.isReady && typeof router.query.type === 'string' ? router.query.type.toLowerCase() : '';
  const urlType = playerFlow || ['player', 'simulator'].includes(typeParam)
    ? 'simulator'
    : CLUB_TYPES.includes(typeParam) ? 'club' : null;
  const showForm = stage === 'form' || (stage === 'auto' && urlType !== null);

  const [showPw, setShowPw] = useState(false);
  const [showTiers, setShowTiers] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [error, setError] = useState(null); // { msg, code }
  const [logoErr, setLogoErr] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  // Field setter. Functional update so async work (country lookup, logo
  // resize) can never overwrite something the user typed in the meantime.
  const set = (key, value) => {
    setReg(r => ({ ...r, [key]: value }));
    if (error) setError(null);
  };

  // One-time setup from the URL:
  //  • ?type=club (or venue) opens the venue form — use this in outreach links
  //  • the rank widget / tracker hand-offs force the player form and prefill
  const initRef = useRef(false);
  useEffect(() => {
    if (!router.isReady || initRef.current) return;
    initRef.current = true;
    const { name, country, gender, dist, type } = router.query;
    const rd = safeRedirect(router.query.redirect);
    const fromPlayerFlow = typeof dist === 'string' || (rd || '').startsWith('/submit');
    const wantsVenue = typeof type === 'string' && CLUB_TYPES.includes(type.toLowerCase());
    const wantsPlayer = typeof type === 'string' && ['player', 'simulator'].includes(type.toLowerCase());
    setReg(r => ({
      ...r,
      type: fromPlayerFlow || wantsPlayer ? 'simulator' : wantsVenue ? 'club' : r.type,
      fullName: typeof name === 'string' && name ? name : r.fullName,
      country: typeof country === 'string' && country ? country : r.country,
      gender: typeof gender === 'string' && gender ? gender : r.gender,
    }));
    track('register_view', { source: fromPlayerFlow ? 'player_flow' : wantsVenue ? 'venue_link' : 'direct' });
  }, [router.isReady, router.query]);

  // Pre-select the country from the request's location so most people never
  // have to open the long dropdown. Never overrides a value already set, and
  // does nothing if the lookup fails or the code isn't in COUNTRIES.
  const geoRef = useRef(false);
  useEffect(() => {
    if (geoRef.current) return;
    geoRef.current = true;
    fetch('/api/geo')
      .then(r => r.json())
      .then(({ country }) => {
        if (!country) return;
        const match = COUNTRIES.find(c => String(c.code).toUpperCase() === country);
        if (match) setReg(r => (r.country ? r : { ...r, country: match.code }));
      })
      .catch(() => {});
  }, []);

  // Picking a type on the chooser (or via "Change") always sets reg.type
  // explicitly, so nobody ends up on a default they never selected.
  function pickType(val) {
    setReg(r => ({ ...r, type: val, instagram: '' }));
    setError(null);
    setShowMore(false);
    setStage('form');
    track('register_type_chosen', { account_type: val });
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  }

  function changeType() {
    setError(null);
    setStage('choose');
    track('register_type_change_click');
  }

  function validate() {
    const email = (reg.email || '').trim();
    if (!(reg.fullName || '').trim()) return 'Please enter your name.';
    if (!email) return 'Please enter your email address.';
    if (!/^\S+@\S+\.\S+$/.test(email)) return 'That email address doesn\'t look right — please check it.';
    if (!reg.pw) return 'Please choose a password.';
    if (reg.pw.length < 8) return 'Your password needs at least 8 characters.';
    if (isSimulator) {
      if (!reg.gender) return 'Please select your gender — it places you in the right leaderboard category.';
      if (!reg.dob) return 'Please enter your date of birth — it sets your age category.';
      const d = new Date(reg.dob);
      if (isNaN(d.getTime()) || d.getFullYear() < 1900 || d > new Date()) return 'That date of birth doesn\'t look right — please check it.';
      if (!reg.country) return 'Please select your country.';
    } else {
      if (!(reg.courseName || '').trim()) return 'Please give your leaderboard a name.';
      if (!(reg.location || '').trim()) return 'Please enter your city.';
      if (!reg.country) return 'Please select your country.';
    }
    return null;
  }

  async function handleSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (submittingRef.current) return;

    const problem = validate();
    if (problem) {
      setError({ msg: problem, code: 'validation' });
      track('register_error', { code: 'validation' });
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    track('register_submit', { account_type: reg.type });

    let res;
    try {
      res = await doRegister(redirectTo, { inline: true });
    } catch {
      res = { ok: false, error: 'Something went wrong — please try again.', code: 'exception' };
    }

    if (res && res.ok === false) {
      setError({ msg: res.error || 'Something went wrong — please try again.', code: res.code });
      track('register_error', { code: res.code || 'unknown' });
      submittingRef.current = false;
      setSubmitting(false);
      return;
    }
    // Success: doRegister has already logged the user in and is redirecting.
    track('register_success', { account_type: reg.type });
  }

  async function onLogo(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const data = await shrinkImage(file);
      set('logo', data);
      setLogoErr(null);
    } catch {
      setLogoErr('Couldn\'t read that image — try a PNG or JPG.');
    }
  }

  const loginHref = `/login${redirectTo ? `?redirect=${encodeURIComponent(redirectTo)}` : ''}`;

  // ── Landing: the one and only question ──────────────────────────────────────
  if (!showForm) {
    const optStyle = { flex: '1 1 230px', minWidth: 0, textAlign: 'left', background: BG3, border: `1px solid ${BDR}`, padding: '20px 18px', cursor: 'pointer', fontFamily: SANS, color: TXT, borderRadius: 8 };
    const optTitle = { fontFamily: SANS, fontSize: 22, color: TXT, marginBottom: 6, fontWeight: 700, letterSpacing: -0.2 };
    const optBody = { fontSize: 12.5, color: MUT, lineHeight: 1.55, marginBottom: 14 };
    const optGo = { fontSize: 12, fontWeight: 700, color: ORG, letterSpacing: .3 };
    // The leaderboard option is the one we want people to pick, so it gets the accent border.
    const optStyleFeatured = { ...optStyle, border: `1px solid ${ORG}` };
    return (
      <>
        <Head>
          <title>Register | Ripping Bombs</title>
          <meta name="robots" content="noindex, follow" />
        </Head>
        <div style={{ maxWidth: 540, margin: '0 auto', padding: '40px 24px 96px' }}>
          {router.isReady && (
            <>
              <div style={{ fontFamily: SANS, fontSize: 30, color: TXT, marginBottom: 8, textAlign: 'center', fontWeight: 700, letterSpacing: -0.5 }}>
                What would you like to do?
              </div>
              <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, lineHeight: 1.5, marginBottom: 22, textAlign: 'center' }}>
                Run your own leaderboard, or jump on one and start competing.
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => pickType('club')} style={optStyleFeatured}>
                  <div style={optTitle}>Run a leaderboard</div>
                  <div style={optBody}>For venues, clubs and ranges — and just as much for friends, family, work colleagues or an event committee. Set one up in a minute and get everyone playing.</div>
                  <div style={optGo}>Start my leaderboard</div>
                </button>
                <button type="button" onClick={() => pickType('simulator')} style={optStyle}>
                  <div style={optTitle}>Play &amp; compete</div>
                  <div style={optBody}>For individual golfers. Submit your longest drives and see where you rank.</div>
                  <div style={optGo}>Create a player account</div>
                </button>
              </div>
              <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginTop: 20, textAlign: 'center' }}>
                Already have an account?{' '}
                <Link href={loginHref} style={{ color: ORG, textDecoration: 'underline' }}>Log in</Link>
              </div>
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <Head>
        <title>Register | Ripping Bombs</title>
        <meta name="description" content="Start your own longest drive leaderboard for your venue, club, friends or workplace — or create a player account to compete. Free to join." />
        <meta name="robots" content="noindex, follow" />
        <meta key="og:title" property="og:title" content="Register | Ripping Bombs" />
        <meta key="og:description" property="og:description" content="Start your own longest drive leaderboard for your venue, club, friends or workplace — or create a player account to compete. Free to join." />
        <meta key="og:url" property="og:url" content="https://www.rippingbombs.com/register" />
        <meta key="og:image" property="og:image" content="https://www.rippingbombs.com/og-default.png" />
        <meta key="og:image:width" property="og:image:width" content="1200" />
        <meta key="og:image:height" property="og:image:height" content="630" />
        <meta key="twitter:card" name="twitter:card" content="summary_large_image" />
        <meta key="twitter:image" name="twitter:image" content="https://www.rippingbombs.com/og-default.png" />
      </Head>

      <div style={{ maxWidth: 540, margin: '0 auto', padding: '40px 24px 96px' }}>

        {/* Shows which kind of account this is, with a way back to the chooser.
            Hidden for the player hand-offs (rank widget / GPS tracker). */}
        {!playerFlow && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, border: `1px solid ${BDR}`, background: BG3, padding: '10px 14px', marginBottom: 22, fontFamily: SANS, fontSize: 12.5, borderRadius: 8 }}>
            <span style={{ color: MUT }}>
              Signing up to <strong style={{ color: TXT }}>{isSimulator ? 'play & compete' : 'run a leaderboard'}</strong>
            </span>
            <button type="button" onClick={changeType} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: SANS, fontSize: 12.5, fontWeight: 700, color: ORG, textDecoration: 'underline', borderRadius: 8 }}>
              Change
            </button>
          </div>
        )}

        <div style={{ fontFamily: SANS, fontSize: 28, color: TXT, marginBottom: 6, fontWeight: 700, letterSpacing: -0.5 }}>
          {isSimulator ? 'Create your free account' : 'Start your own leaderboard'}
        </div>
        <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, marginBottom: 6, lineHeight: 1.5 }}>
          {redirectTo
            ? "One quick step and you'll be right back to submitting your drive."
            : `Free to join · No card required · Approved instantly · About ${isSimulator ? '30 seconds' : 'a minute'}`}
        </div>
        <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginBottom: 20 }}>
          Already have an account?{' '}
          <Link href={loginHref} style={{ color: ORG, textDecoration: 'underline' }}>Log in</Link>
        </div>

        {/* Google sign-up. Players land on their dashboard; people starting a
            leaderboard land on the "name your leaderboard" step. Kept outside
            the <form> so its button can never submit the email form by accident. */}
        {(
          <div style={{ marginBottom: 18 }}>
            <div style={{ maxWidth: 340, margin: '0 auto' }}>
              <GoogleLoginButton
                showDivider={false}
                redirectTo={isSimulator ? (redirectTo || '/dashboard') : '/setup-leaderboard'}
                label="Sign up with Google"
              />
              {!isSimulator && (
                <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, marginTop: 8, textAlign: 'center', lineHeight: 1.5 }}>
                  Creates your account, then you name your leaderboard.
                </div>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '18px 0 0', fontFamily: SANS, fontSize: 11, color: DIM }}>
              <span style={{ flex: 1, height: 1, background: BDR }} />
              <span>or sign up with email</span>
              <span style={{ flex: 1, height: 1, background: BDR }} />
            </div>
          </div>
        )}

        <Card>
          {/* A real <form> so Enter submits and password managers offer to save the login */}
          <form onSubmit={handleSubmit} noValidate>

            {/* Venues only: pricing is shown for transparency, but kept collapsed */}
            {!isSimulator && (
              <>
                <button
                  type="button"
                  onClick={() => setShowTiers(s => !s)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', background: 'none', border: `1px solid ${BDR}`, padding: '10px 14px', marginBottom: 14, cursor: 'pointer', fontFamily: SANS, fontSize: 11.5, color: MUT, textAlign: 'left' }}
                >
                  <span style={{ color: ORG }}>{showTiers ? '▾' : '▸'}</span>
                  <span>What's included — Free vs TV Display &amp; Sponsors</span>
                </button>
                {showTiers && <TierPreview />}
              </>
            )}

            {/* Account — identical for players and venues, so autofill fills it in one go */}
            <Field
              label="Your Full Name"
              name="name"
              autoComplete="name"
              value={reg.fullName}
              onChange={e => set('fullName', e.target.value)}
              placeholder="e.g. James Hargreaves"
              required
            />
            {isSimulator && (
              <div style={helperStyle}>This is the name shown next to your drives on the leaderboard.</div>
            )}

            <Field
              label="Email Address"
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={reg.email}
              onChange={e => set('email', e.target.value)}
              placeholder="you@example.com"
              required
            />

            <Field
              label="Password"
              type={showPw ? 'text' : 'password'}
              name="password"
              autoComplete="new-password"
              value={reg.pw}
              onChange={e => set('pw', e.target.value)}
              placeholder="At least 8 characters"
              required
              suffix={
                <button
                  type="button"
                  onClick={() => setShowPw(s => !s)}
                  style={{ background: 'none', border: 'none', color: DIM, fontFamily: SANS, fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 0, borderRadius: 8 }}
                >
                  {showPw ? 'Hide' : 'Show'}
                </button>
              }
            />

            {isSimulator ? (
              <>
                <div style={sectionStyle}>For your leaderboard category</div>

                <div style={{ marginBottom: 14 }}>
                  <label style={labelStyle}>
                    Gender <span style={{ color: ORG }}>*</span>
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {['male', 'female'].map(g => (
                      <button key={g} type="button" onClick={() => set('gender', g)}
                        style={{ flex: 1, padding: '10px', background: reg.gender === g ? 'transparent' : BG3, border: `1px solid ${reg.gender === g ? ORG : BDR}`, color: reg.gender === g ? ORG : MUT, fontFamily: SANS, fontWeight: 600, fontSize: 12, cursor: 'pointer', textTransform: 'capitalize', borderRadius: 8 }}>
                        {g === 'male' ? '♂ Male' : '♀ Female'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Captured once here so age is worked out automatically on every
                    drive instead of being re-entered (and possibly mistyped). */}
                <Field
                  label="Date of Birth"
                  type="date"
                  name="bday"
                  autoComplete="bday"
                  value={reg.dob}
                  onChange={e => {
                    const v = e.target.value;
                    const a = ageFromDob(v);
                    setReg(r => ({ ...r, dob: v, ...(a !== null && a < HANDLE_MIN_AGE ? { instagram: '' } : {}) }));
                    if (error) setError(null);
                  }}
                  required
                />
                <div style={helperStyle}>
                  Used to work out your age category — you won't need to enter it again on future drives.
                </div>

                <CountrySelect value={reg.country} onChange={v => set('country', v)} />

                <button
                  type="button"
                  onClick={() => setShowMore(s => !s)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', padding: 0, margin: '2px 0 14px', cursor: 'pointer', fontFamily: SANS, fontSize: 12, color: MUT }}
                >
                  <span style={{ color: ORG }}>{showMore ? '−' : '+'}</span>
                  <span>{canTagHandle ? 'Add your simulator, city & Instagram (optional)' : 'Add your simulator & city (optional)'}</span>
                </button>
                {showMore && (
                  <>
                    <div style={{ marginBottom: 14 }}>
                      <label style={{ ...labelStyle, color: DIM, fontWeight: 500 }}>Simulator Brand</label>
                      <div style={{ position: 'relative' }}>
                        <select
                          value={reg.simulator}
                          onChange={e => set('simulator', e.target.value)}
                          style={{ width: '100%', background: BG3, border: `1px solid ${BDR}`, padding: '10px 36px 10px 14px', color: reg.simulator ? TXT : DIM, fontFamily: SANS, fontSize: 14, outline: 'none', appearance: 'none', boxSizing: 'border-box', borderRadius: 8 }}
                        >
                          <option value="">Select simulator...</option>
                          {SIMULATORS.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: DIM, fontSize: 10 }}>▾</span>
                      </div>
                    </div>
                    <Field
                      label="Location / City"
                      autoComplete="address-level2"
                      value={reg.location}
                      onChange={e => set('location', e.target.value)}
                      placeholder="e.g. London, UK"
                    />
                    {canTagHandle && (
                      <>
                        <Field
                          label="Instagram Handle"
                          name="instagram"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          value={reg.instagram || ''}
                          onChange={e => set('instagram', cleanHandle(e.target.value))}
                          placeholder="yourhandle (no @ needed)"
                        />
                        <div style={helperStyle}>
                          Optional. Used to tag you in our weekly results posts. Leave it blank if you'd rather not be tagged.
                        </div>
                      </>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <div style={sectionStyle}>Your leaderboard</div>

                <Field
                  label="Leaderboard Name"
                  autoComplete="organization"
                  value={reg.courseName}
                  onChange={e => set('courseName', e.target.value)}
                  placeholder="e.g. The Hargreaves Cup, Acme Long Drive, Augusta Simulators"
                  required
                />
                <div style={helperStyle}>
                  A venue, club, group of friends, workplace or event — whatever you're running.
                </div>
                <Field
                  label="City / Town"
                  autoComplete="address-level2"
                  value={reg.location}
                  onChange={e => set('location', e.target.value)}
                  placeholder="Augusta, Georgia"
                  required
                />
                <CountrySelect value={reg.country} onChange={v => set('country', v)} />

                <button
                  type="button"
                  onClick={() => setShowMore(s => !s)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', padding: 0, margin: '2px 0 14px', cursor: 'pointer', fontFamily: SANS, fontSize: 12, color: MUT }}
                >
                  <span style={{ color: ORG }}>{showMore ? '−' : '+'}</span>
                  <span>Add your role &amp; logo (optional)</span>
                </button>
                {showMore && (
                  <>
                    <Field
                      label="Your Role / Position"
                      autoComplete="organization-title"
                      value={reg.position}
                      onChange={e => set('position', e.target.value)}
                      placeholder="e.g. Organiser, Club Secretary, Head Pro"
                    />
                    <div style={{ marginBottom: 14 }}>
                      <label style={labelStyle}>Logo</label>
                      <div style={{ border: '1px dashed rgba(255,255,255,0.14)', padding: 16, background: 'rgba(255,255,255,0.03)', textAlign: 'center', borderRadius: 16 }}>
                        {reg.logo
                          ? <><img src={reg.logo} alt="" style={{ maxHeight: 80, maxWidth: '100%', marginBottom: 6, objectFit: 'contain' }}/><div style={{ fontFamily: SANS, fontSize: 11, color: ORG }}>Logo added</div></>
                          : <div style={{ color: DIM, fontFamily: SANS, fontSize: 12 }}>No logo selected</div>
                        }
                        <input
                          type="file"
                          accept="image/*"
                          onChange={onLogo}
                          style={{ display: 'block', margin: '8px auto 0', fontFamily: SANS, fontSize: 11, color: MUT }}
                        />
                        {logoErr && <div style={{ fontFamily: SANS, fontSize: 11, color: '#ff8a8a', marginTop: 6 }}>{logoErr}</div>}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, margin: '6px 0 12px', textAlign: 'center', lineHeight: 1.5 }}>
              By registering, you agree to our{' '}
              <a href="/terms" style={{ color: MUT, textDecoration: 'underline' }}>Terms</a>
              {' '}and{' '}
              <a href="/privacy" style={{ color: MUT, textDecoration: 'underline' }}>Privacy Policy</a>.
            </div>

            {/* Inline error, right above the button — easy to see on mobile, and
                it stays put instead of disappearing like a toast. */}
            {error && (
              <div role="alert" style={{ border: '1px solid rgba(255,90,90,0.5)', background: 'rgba(255,90,90,0.08)', color: '#ff8a8a', fontFamily: SANS, fontSize: 12.5, lineHeight: 1.5, padding: '10px 12px', marginBottom: 12 }}>
                {error.msg}
                {error.code === 'email_exists' && (
                  <>
                    {' '}
                    <Link href={loginHref} style={{ color: ORG, textDecoration: 'underline', fontWeight: 700 }}>Log in instead</Link>
                  </>
                )}
              </div>
            )}

            <Btn full onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Creating account…' : (isSimulator ? 'Create Account' : 'Create My Leaderboard')}
            </Btn>
            {/* Guarantees Enter-to-submit even if Btn doesn't render a real submit button */}
            <button type="submit" tabIndex={-1} aria-hidden style={{ display: 'none' }} />

            <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, marginTop: 12, textAlign: 'center' }}>
              No waiting around — every account is approved instantly.
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}

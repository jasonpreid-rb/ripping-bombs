import { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { supabase } from '../lib/supabaseClient';
import { COUNTRIES, ORG, MUT, TXT, BG3, BDR, DIM, SANS, DISP } from '../lib/constants';
import { Card, Field, Btn } from '../components/UI';

// Place at: pages/setup-leaderboard.jsx
//
// "Name your leaderboard" — one short step that turns a signed-in player
// account into the owner of a new leaderboard. Reached after Google sign-up
// on the "Run a leaderboard" path, and from the "Your leaderboards" card on
// the player dashboard (for anyone who signs up as a player first and decides
// later that they want to run one).

const labelStyle = { display: 'block', fontFamily: SANS, fontSize: 11, fontWeight: 600, color: MUT, marginBottom: 5, textTransform: 'uppercase', letterSpacing: .8 };
const helperStyle = { fontFamily: SANS, fontSize: 11, color: DIM, marginTop: -8, marginBottom: 14, lineHeight: 1.5 };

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
          style={{ width: '100%', background: BG3, border: `1px solid ${BDR}`, padding: '10px 36px 10px 14px', color: value ? TXT : DIM, fontFamily: SANS, fontSize: 14, outline: 'none', appearance: 'none', WebkitAppearance: 'none', borderRadius: 0, boxSizing: 'border-box' }}
        >
          <option value="">Select country...</option>
          {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
        <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: DIM, fontSize: 10 }}>▾</span>
      </div>
    </div>
  );
}

export default function SetupLeaderboardPage({ onImpersonate }) {
  const router = useRouter();

  // 'checking' | 'google' | 'password' | 'venue' | 'none'
  const [mode, setMode] = useState('checking');
  const [owner, setOwner] = useState(null); // { fullName, email }
  const [f, setF] = useState({ courseName: '', location: '', country: '', pw: '' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(false);

  const set = (k, v) => { setF(x => ({ ...x, [k]: v })); if (error) setError(null); };

  // Work out who is signed in and how they can prove it to the server.
  useEffect(() => {
    let alive = true;
    (async () => {
      let cur = null;
      try { cur = JSON.parse(localStorage.getItem('rb_club') || 'null'); } catch {}

      // Already inside a leaderboard (or an admin "view as") — nothing to set up here.
      if (cur?._impersonating) { router.replace('/dashboard'); return; }

      const { data } = await supabase.auth.getSession();
      const session = data?.session;

      if (session?.access_token) {
        // Same call the dashboard makes: loads/links/creates the account row,
        // so it exists before we ask the server to attach a leaderboard to it.
        try {
          const res = await fetch('/api/auth/sync-google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          });
          if (res.ok) {
            const org = await res.json();
            if (!alive) return;
            if (org?.accountType === 'club') { setMode('venue'); return; }
            setOwner({ fullName: org?.fullName || '', email: org?.email || '' });
            setMode('google');
            return;
          }
        } catch {}
        if (alive) setMode('none');
        return;
      }

      if (!alive) return;
      if (cur?.accountType === 'simulator') {
        setOwner({ fullName: cur.fullName || '', email: cur.email || '' });
        setMode('password');
      } else if (cur?.accountType === 'club') {
        setMode('venue');
      } else {
        setMode('none');
      }
    })();
    return () => { alive = false; };
  }, []);

  // Pre-select the country from the request's location, as the register page does.
  const geoRef = useRef(false);
  useEffect(() => {
    if (geoRef.current) return;
    geoRef.current = true;
    fetch('/api/geo')
      .then(r => r.json())
      .then(({ country }) => {
        if (!country) return;
        const match = COUNTRIES.find(c => String(c.code).toUpperCase() === country);
        if (match) setF(x => (x.country ? x : { ...x, country: match.code }));
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e) {
    if (e?.preventDefault) e.preventDefault();
    if (submitting) return;

    const courseName = f.courseName.trim();
    if (courseName.length < 2) return setError('Please give your leaderboard a name.');
    if (!f.location.trim()) return setError('Please enter your city or town.');
    if (!f.country) return setError('Please select your country.');
    if (mode === 'password' && !f.pw) return setError('Please confirm your password.');

    setSubmitting(true);
    setError(null);
    try {
      const headers = { 'Content-Type': 'application/json' };
      const payload = { courseName, location: f.location.trim(), country: f.country };

      if (mode === 'google') {
        const { data } = await supabase.auth.getSession();
        if (!data?.session?.access_token) throw new Error('Your session has expired — please sign in again.');
        headers.Authorization = `Bearer ${data.session.access_token}`;
      } else {
        payload.ownerEmail = owner?.email;
        payload.pw = f.pw;
      }

      const res = await fetch('/api/leaderboards/create', { method: 'POST', headers, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || 'Something went wrong — please try again.');
      setCreated(json);
    } catch (err) {
      setError(err.message || 'Something went wrong — please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const shareUrl = created ? `https://www.rippingbombs.com/clubs/${created.customSlug}` : '';

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  const wrap = { maxWidth: 540, margin: '0 auto', padding: '28px 18px 80px' };
  const heading = { fontFamily: DISP, fontSize: 28, color: TXT, letterSpacing: .5, marginBottom: 6 };
  const sub = { fontFamily: SANS, fontSize: 13, color: MUT, marginBottom: 20, lineHeight: 1.5 };

  return (
    <>
      <Head>
        <title>Start your leaderboard | Ripping Bombs</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>

      <div style={wrap}>
        {mode === 'checking' && <div style={sub}>One moment…</div>}

        {mode === 'none' && (
          <>
            <div style={heading}>Sign in to start a leaderboard</div>
            <div style={sub}>You'll need an account first — it's free to join and takes about 30 seconds.</div>
            <Btn full onClick={() => router.push('/register?type=player')}>Create an account →</Btn>
            <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginTop: 14, textAlign: 'center' }}>
              Already have one? <Link href="/login" style={{ color: ORG, textDecoration: 'underline' }}>Log in</Link>
            </div>
          </>
        )}

        {mode === 'venue' && (
          <>
            <div style={heading}>This account already runs a leaderboard</div>
            <div style={sub}>
              Venue accounts are set up as a leaderboard from the start. To run another one, create a personal player
              account with a different email address.
            </div>
            <Btn full onClick={() => router.push('/dashboard')}>Back to my dashboard →</Btn>
          </>
        )}

        {(mode === 'google' || mode === 'password') && !created && (
          <>
            <div style={heading}>Name your leaderboard</div>
            <div style={sub}>
              For your friends, family, work colleagues, a club or an event. Free to start — takes about a minute.
            </div>

            <Card>
              <form onSubmit={handleSubmit} noValidate>
                <Field
                  label="Leaderboard Name"
                  autoComplete="organization"
                  value={f.courseName}
                  onChange={e => set('courseName', e.target.value)}
                  placeholder="e.g. The Hargreaves Cup, Acme Long Drive, Friday Night Sim League"
                  required
                />
                <div style={helperStyle}>You'll get a link to share with everyone who's playing.</div>

                <Field
                  label="City / Town"
                  autoComplete="address-level2"
                  value={f.location}
                  onChange={e => set('location', e.target.value)}
                  placeholder="Augusta, Georgia"
                  required
                />

                <CountrySelect value={f.country} onChange={v => set('country', v)} />

                {mode === 'password' && (
                  <>
                    <Field
                      label="Confirm your password"
                      type="password"
                      name="password"
                      autoComplete="current-password"
                      value={f.pw}
                      onChange={e => set('pw', e.target.value)}
                      required
                    />
                    <div style={helperStyle}>Just to check it's really you.</div>
                  </>
                )}

                {error && (
                  <div role="alert" style={{ border: '1px solid rgba(255,90,90,0.5)', background: 'rgba(255,90,90,0.08)', color: '#ff8a8a', fontFamily: SANS, fontSize: 12.5, lineHeight: 1.5, padding: '10px 12px', marginBottom: 14 }}>
                    {error}
                  </div>
                )}

                <Btn full onClick={handleSubmit} disabled={submitting}>
                  {submitting ? 'Creating…' : 'Create My Leaderboard →'}
                </Btn>
                <button type="submit" tabIndex={-1} aria-hidden style={{ display: 'none' }} />
              </form>
            </Card>

            <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginTop: 14, textAlign: 'center' }}>
              <Link href="/dashboard" style={{ color: MUT, textDecoration: 'underline' }}>Not now — take me to my dashboard</Link>
            </div>
          </>
        )}

        {created && (
          <>
            <div style={heading}>Your leaderboard is live</div>
            <div style={sub}>
              <strong style={{ color: TXT }}>{created.courseName}</strong> is ready. Share this link with everyone who's playing:
            </div>

            <Card>
              <div style={{ fontFamily: SANS, fontSize: 13, color: TXT, wordBreak: 'break-all', marginBottom: 14 }}>{shareUrl}</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Btn onClick={copyLink}>{copied ? 'Copied ✓' : 'Copy link'}</Btn>
                <a href={`/clubs/${created.customSlug}`} target="_blank" rel="noopener noreferrer"
                   style={{ fontFamily: SANS, fontSize: 13, color: TXT, border: `1px solid ${BDR}`, padding: '10px 16px', textDecoration: 'none' }}>
                  View leaderboard
                </a>
              </div>
            </Card>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
              {typeof onImpersonate === 'function' && (
                <Btn full onClick={() => onImpersonate(created)}>Manage this leaderboard →</Btn>
              )}
              <Btn full onClick={() => router.push('/dashboard')}>Back to my dashboard</Btn>
            </div>
          </>
        )}
      </div>
    </>
  );
}

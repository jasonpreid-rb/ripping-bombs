// pages/knockout/dashboard.jsx
// Venue dashboard for knockout competitions: sign in, create an event, see your events.
import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { supabase } from '../../lib/supabaseClient';
import { TXT, MUT, ORG, BG3, BDR, DIM, SANS, DISP } from '../../lib/constants';
import { Card, Btn } from '../../components/UI';

const KEY = 'ko_session';
const input = { width: '100%', boxSizing: 'border-box', background: BG3, color: TXT, fontFamily: SANS, fontSize: 14, border: `1px solid ${BDR}`, borderRadius: 8, padding: '10px 12px' };
const lbl = { fontFamily: SANS, fontSize: 12, color: MUT, display: 'block', margin: '12px 0 4px' };
const h = { fontFamily: DISP, fontWeight: 400, color: TXT, margin: '0 0 8px' };
const blank = () => ({ name: '', gender: 'any', min_age: '', max_age: '', min_hcp: '', max_hcp: '', max_players: '' });
const fmt = (iso, tz) => { try { return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz || undefined }); } catch { return '—'; } };

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`/api/knockout/${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Something went wrong'); e.status = res.status; throw e; }
  return data;
}

export default function KnockoutDashboard() {
  const [token, setToken] = useState(null);
  const [org, setOrg] = useState(null);
  const [events, setEvents] = useState([]);
  const [ready, setReady] = useState(false);
  const [login, setLogin] = useState({ email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
  const [f, setF] = useState({ name: '', startsAt: '', closesAt: '', preset: 'rb', custom: [blank()], attempts: 3, rule: 'best', unit: 'yd' });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const row = (i, k) => (e) => setF((p) => ({ ...p, custom: p.custom.map((c, j) => (j === i ? { ...c, [k]: e.target.value } : c)) }));

  const signOut = useCallback(() => { localStorage.removeItem(KEY); setToken(null); setOrg(null); setEvents([]); }, []);
  const load = useCallback(async (t) => {
    try { setEvents((await api('my-events', { token: t })).events); } catch (e) { if (e.status === 401) signOut(); else setMsg(e.message); }
  }, [signOut]);
  const start = useCallback(async (session) => {
    localStorage.setItem(KEY, JSON.stringify(session));
    setToken(session.token); setOrg(session.org); setMsg('');
    await load(session.token);
  }, [load]);

  useEffect(() => {
    (async () => {
      try {
        const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (saved?.token) { await start(saved); return; }
        const { data, error } = await supabase.auth.getSession();
console.log('[Knockout auth check]', {
  hasSession: !!data?.session,
  hasAccessToken: !!data?.session?.access_token,
  error: error?.message || null
}); // already signed in with Google on the main site
        if (data?.session?.access_token) await start(await api('auth/google', { method: 'POST', body: { accessToken: data.session.access_token } }));
      } catch (e) { if (e.message) setMsg(e.message); }
      setReady(true);
    })().finally(() => setReady(true));
  }, [start]);

  async function signIn() {
    setBusy(true); setMsg('');
    try { await start(await api('auth/login', { method: 'POST', body: login })); } catch (e) { setMsg(e.message); }
    setBusy(false);
  }

  async function create() {
    setBusy(true); setMsg(''); setCreated(null);
    try {
      if (f.name.trim().length < 3) throw new Error('Give the event a name (at least 3 characters)');
      if (!f.startsAt || !f.closesAt) throw new Error('Choose the event date and the registration cut-off');
      const categories = f.preset === 'open' ? [{ name: 'Open' }] : f.preset === 'custom' ? f.custom.filter((c) => c.name.trim()) : undefined;
      if (f.preset === 'custom' && !categories.length) throw new Error('Add at least one category');
      const out = await api('create-event', { method: 'POST', token, body: {
        name: f.name.trim(), startsAt: new Date(f.startsAt).toISOString(), registrationClosesAt: new Date(f.closesAt).toISOString(), timezone: tz,
        registrationOpen: true, attemptsPerPlayer: Number(f.attempts), scoringRule: f.rule, distanceUnit: f.unit,
        ...(f.preset === 'rb' ? { preset: 'rb' } : { categories }),
      } });
      setCreated(out.event); await load(token);
      setF((p) => ({ ...p, name: '' }));
    } catch (e) { if (e.status === 401) signOut(); setMsg(e.message); }
    setBusy(false);
  }

  const link = (slug) => `${typeof window !== 'undefined' ? window.location.origin : 'https://www.rippingbombs.com'}/k/${slug}`;
  const copy = (slug) => navigator.clipboard?.writeText(link(slug)).then(() => setMsg('Link copied'));
  const pill = (t, on) => <span style={{ fontFamily: SANS, fontSize: 11, color: on ? ORG : DIM, border: `1px solid ${on ? ORG : BDR}`, borderRadius: 20, padding: '2px 9px', marginRight: 6 }}>{t}</span>;

  return (
    <>
      <Head><title>Knockout dashboard | Ripping Bombs</title><meta name="robots" content="noindex" /></Head>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '32px 18px 80px' }}>
        <h1 style={{ ...h, fontSize: 30, textAlign: 'center', letterSpacing: 1 }}>Knockout dashboard</h1>
        {!ready ? null : !token ? (
          <Card>
            <h2 style={{ ...h, fontSize: 20 }}>Sign in</h2>
            <div style={{ fontFamily: SANS, fontSize: 13, color: MUT }}>Use your Ripping Bombs venue account. Signed in with Google on the main site? Just reload this page.</div>
            <label style={lbl}>Email</label><input style={input} type="email" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} autoComplete="email" />
            <label style={lbl}>Password</label><input style={input} type="password" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} autoComplete="current-password" onKeyDown={(e) => e.key === 'Enter' && signIn()} />
            <div style={{ marginTop: 14 }}><Btn full onClick={signIn}>{busy ? 'Signing in…' : 'Sign in'}</Btn></div>
            {msg && <div style={{ fontFamily: SANS, fontSize: 13, color: '#f87171', marginTop: 10 }}>{msg}</div>}
          </Card>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: SANS, fontSize: 13, color: MUT, margin: '6px 0 18px' }}>
              <span>Signed in as <b style={{ color: TXT }}>{org?.name}</b></span>
              <a onClick={signOut} style={{ color: ORG, cursor: 'pointer' }}>Sign out</a>
            </div>

            <Card>
              <h2 style={{ ...h, fontSize: 20 }}>Create an event</h2>
              <label style={lbl}>Name of event</label><input style={input} value={f.name} onChange={set('name')} placeholder="e.g. Calgary Qualifier" />
              <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginTop: 6 }}>Venue: {org?.location || org?.name}. Times are in your time zone ({tz}).</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div><label style={lbl}>Event date and time</label><input style={input} type="datetime-local" value={f.startsAt} onChange={set('startsAt')} /></div>
                <div><label style={lbl}>Registration cut-off</label><input style={input} type="datetime-local" value={f.closesAt} onChange={set('closesAt')} /></div>
              </div>

              <label style={lbl}>Categories (each is drawn and played separately)</label>
              {[['rb', 'The six Ripping Bombs categories'], ['open', 'One open category'], ['custom', 'My own categories']].map(([k, t]) => (
                <label key={k} style={{ display: 'block', fontFamily: SANS, fontSize: 14, color: TXT, padding: '3px 0' }}><input type="radio" checked={f.preset === k} onChange={() => setF({ ...f, preset: k })} /> {t}</label>
              ))}
              {f.preset === 'custom' && (
                <div style={{ marginTop: 8 }}>
                  {f.custom.map((c, i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 6, marginBottom: 8, paddingBottom: 8, borderBottom: `1px solid ${BDR}` }}>
                      <input style={input} placeholder="Name" value={c.name} onChange={row(i, 'name')} />
                      <select style={input} value={c.gender} onChange={row(i, 'gender')}><option value="any">Any gender</option><option value="male">Male</option><option value="female">Female</option></select>
                      <input style={input} type="number" placeholder="Min age" value={c.min_age} onChange={row(i, 'min_age')} />
                      <input style={input} type="number" placeholder="Max age" value={c.max_age} onChange={row(i, 'max_age')} />
                      <input style={input} type="number" placeholder="Handicap from" value={c.min_hcp} onChange={row(i, 'min_hcp')} />
                      <input style={input} type="number" placeholder="Handicap below" value={c.max_hcp} onChange={row(i, 'max_hcp')} />
                      <input style={input} type="number" placeholder="Max players" value={c.max_players} onChange={row(i, 'max_players')} />
                      {f.custom.length > 1 && <a onClick={() => setF({ ...f, custom: f.custom.filter((_, j) => j !== i) })} style={{ color: ORG, cursor: 'pointer', fontFamily: SANS, fontSize: 12, alignSelf: 'center' }}>Remove</a>}
                    </div>
                  ))}
                  <a onClick={() => setF({ ...f, custom: [...f.custom, blank()] })} style={{ color: ORG, cursor: 'pointer', fontFamily: SANS, fontSize: 13 }}>+ Add a category</a>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                <div><label style={lbl}>Attempts each</label><input style={input} type="number" min="1" max="10" value={f.attempts} onChange={set('attempts')} /></div>
                <div><label style={lbl}>Scoring</label><select style={input} value={f.rule} onChange={set('rule')}><option value="best">Best attempt</option><option value="sum">Total</option><option value="average">Average</option></select></div>
                <div><label style={lbl}>Distance unit</label><select style={input} value={f.unit} onChange={set('unit')}><option value="yd">Yards</option><option value="m">Metres</option></select></div>
              </div>
              <div style={{ marginTop: 16 }}><Btn full onClick={create}>{busy ? 'Creating…' : 'Create event'}</Btn></div>
              {msg && <div style={{ fontFamily: SANS, fontSize: 13, color: /copied/i.test(msg) ? ORG : '#f87171', marginTop: 10 }}>{msg}</div>}
            </Card>

            {created && (
              <div style={{ margin: '16px 0', border: `1px solid ${ORG}`, borderRadius: 10, padding: 14, fontFamily: SANS, fontSize: 14, color: TXT }}>
                <b>{created.name}</b> is ready. Your sign-up link:<div style={{ color: ORG, margin: '6px 0', wordBreak: 'break-all' }}>{link(created.slug)}</div>
                <a onClick={() => copy(created.slug)} style={{ color: ORG, cursor: 'pointer' }}>Copy link</a>
              </div>
            )}

            <h2 style={{ ...h, fontSize: 20, marginTop: 28 }}>Your events</h2>
            {!events.length && <div style={{ fontFamily: SANS, fontSize: 13, color: DIM }}>No events yet.</div>}
            {events.map((e) => (
              <Card key={e.id}>
                <div style={{ fontFamily: DISP, fontSize: 18, color: TXT }}>{e.name}</div>
                <div style={{ fontFamily: SANS, fontSize: 12, color: MUT, margin: '2px 0 8px' }}>{fmt(e.starts_at, e.timezone)} · {e.location_name || ''}</div>
                <div style={{ marginBottom: 8 }}>
                  {pill(e.status)}{pill(`${e.approved} confirmed`)}{e.pending > 0 && pill(`${e.pending} pending`, true)}{pill(`${e.categories.length} categor${e.categories.length === 1 ? 'y' : 'ies'}`)}
                </div>
                <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginBottom: 8 }}>Leaderboard publishing: {e.cv_publish ? 'on' : 'waiting for Ripping Bombs approval'}</div>
                <a href={`/k/${e.slug}`} target="_blank" rel="noreferrer" style={{ color: ORG, fontFamily: SANS, fontSize: 13, marginRight: 14 }}>View public page</a>
                <a onClick={() => copy(e.slug)} style={{ color: ORG, fontFamily: SANS, fontSize: 13, cursor: 'pointer' }}>Copy sign-up link</a>
              </Card>
            ))}
          </>
        )}
      </div>
    </>
  );
}

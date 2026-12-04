// pages/knockout/dashboard.jsx
// Venue dashboard for knockout competitions: sign in, create an event, see your events.
import { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import { supabase } from '../../lib/supabaseClient';
import { TXT, MUT, ORG, BG3, BDR, DIM, SANS, DISP } from '../../lib/constants';
import { Card, Btn } from '../../components/UI';
import VenueBanner, { useVenueBrand } from '../../components/VenueBanner';

const KEY = 'ko_session';
// Admin page for one event: pages/knockout/manage/[id].jsx
const manageUrl = (e) => `/knockout/manage/${e.id}`;
const input = { width: '100%', boxSizing: 'border-box', background: BG3, color: TXT, fontFamily: SANS, fontSize: 16, minHeight: 44, border: `1px solid ${BDR}`, borderRadius: 8, padding: '10px 12px' };
const lbl = { fontFamily: SANS, fontSize: 12, color: MUT, display: 'block', margin: '12px 0 4px' };
const h = { fontFamily: DISP, fontWeight: 400, color: TXT, margin: '0 0 8px' };
const blank = () => ({ name: '', gender: 'any', min_age: '', max_age: '', min_hcp: '', max_hcp: '', max_players: '' });
const fmt = (iso, tz) => { try { return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz || undefined }); } catch { return '—'; } };

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const CLOSE_OPTS = [['1h', '1 hour before', 3600e3], ['1d', '1 day before', 86400e3], ['2d', '2 days before', 2 * 86400e3], ['1w', '1 week before', 7 * 86400e3], ['0', 'At the start time', 0]];
const closeMs = (k) => (CLOSE_OPTS.find((o) => o[0] === k) || CLOSE_OPTS[1])[2];
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const Fld = ({ label, children }) => <div><label style={lbl}>{label}</label>{children}</div>;
const sect = { fontFamily: DISP, fontSize: 16, color: TXT, margin: '26px 0 0', paddingTop: 14, borderTop: `1px solid ${BDR}` };

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`/api/knockout/${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Something went wrong'); e.status = res.status; throw e; }
  return data;
}

export default function KnockoutDashboard() {
  const [token, setToken] = useState(null);
  const [org, setOrg] = useState(null);
  const brand = useVenueBrand(org?.id);
  const [events, setEvents] = useState([]);
  const [ready, setReady] = useState(false);
  const [login, setLogin] = useState({ email: '', password: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
  const [f, setF] = useState({ name: '', venueName: '', address: '', details: '', startDate: '', startTime: '18:00', closeMode: '1d', preset: 'open', custom: [blank()], attempts: 3, rule: 'best', unit: 'yd' });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const row = (i, k) => (e) => setF((p) => ({ ...p, custom: p.custom.map((c, j) => (j === i ? { ...c, [k]: e.target.value } : c)) }));

  useEffect(() => { if (org) setF((p) => (p.venueName ? p : { ...p, venueName: org.location || org.name || '' })); }, [org]);
  const startD = f.startDate ? new Date(`${f.startDate}T${f.startTime}`) : null;
  const closeLabel = startD && !isNaN(startD) ? fmt(new Date(startD.getTime() - closeMs(f.closeMode)).toISOString(), tz) : '';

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
      if (!f.venueName.trim()) throw new Error('Enter the venue name');
      if (f.address.trim().length < 5) throw new Error('Enter the venue address');
      const start = f.startDate ? new Date(`${f.startDate}T${f.startTime}`) : null;
      if (!start || isNaN(start)) throw new Error('Choose the event date');
      if (start <= new Date()) throw new Error('The event needs to be in the future');
      const closes = new Date(start.getTime() - closeMs(f.closeMode));
      if (closes <= new Date()) throw new Error('That sign-up cut-off has already passed. Choose a shorter cut-off or a later date');
      if (f.preset === 'custom') {
        f.custom.forEach((c, i) => { if (!c.name.trim() && Object.entries(c).some(([k, v]) => k !== 'gender' && v !== '')) throw new Error(`Category ${i + 1} needs a name`); });
      }
      const categories = f.preset === 'custom' ? f.custom.filter((c) => c.name.trim()) : [{ name: 'Open' }];
      if (f.preset === 'custom' && !categories.length) throw new Error('Give your category a name');
      const out = await api('create-event', { method: 'POST', token, body: {
        name: f.name.trim(), locationName: f.venueName.trim(), address: f.address.trim(), details: f.details.trim(), startsAt: start.toISOString(), registrationClosesAt: closes.toISOString(), timezone: tz,
        registrationOpen: true, attemptsPerPlayer: Number(f.attempts), scoringRule: f.rule, distanceUnit: f.unit,
        categories,
      } });
      setCreated(out.event); await load(token); setShowCreate(false); window.scrollTo({ top: 0, behavior: 'smooth' });
      setF((p) => ({ ...p, name: '', details: '' }));
    } catch (e) { if (e.status === 401) signOut(); setMsg(e.message); }
    setBusy(false);
  }

  async function del(e) {
    setBusy(true); setMsg('');
    try {
      await api('delete-event', { method: 'POST', token, body: { eventId: e.id } });
      setConfirmDel(null);
      await load(token);
      setMsg('Event deleted');
    } catch (err) { if (err.status === 401) signOut(); else setMsg(err.message); }
    setBusy(false);
  }

  const link = (slug) => `${typeof window !== 'undefined' ? window.location.origin : 'https://www.rippingbombs.com'}/k/${slug}`;
  const copy = (slug) => navigator.clipboard?.writeText(link(slug)).then(() => setMsg('Link copied'));
  const pill = (t, on) => <span style={{ fontFamily: SANS, fontSize: 11, color: on ? ORG : DIM, border: `1px solid ${on ? ORG : BDR}`, borderRadius: 20, padding: '2px 9px', marginRight: 6 }}>{t}</span>;

  return (
    <>
      <Head>
        <title>Knockout dashboard | Ripping Bombs</title>
        <meta name="robots" content="noindex" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <style>{`
        .ko-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .ko-btn { display: flex; align-items: center; justify-content: center; min-height: 42px; padding: 0 12px; border: 1px solid ${BDR}; border-radius: 8px; color: ${ORG}; font-family: ${SANS}; font-size: 13px; cursor: pointer; text-decoration: none; text-align: center; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        .ko-primary { background: ${ORG}; border-color: ${ORG}; color: #fff; font-weight: 600; }
        .ko-danger-outline { color: #f87171; }
        .ko-danger { background: #dc2626; border-color: #dc2626; color: #fff; font-weight: 600; }
        .ko-rise { animation: ko-rise .45s cubic-bezier(.2,.7,.2,1) both; }
        @keyframes ko-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        .ko-lift { transition: transform .2s ease; }
        .ko-lift:hover { transform: translateY(-2px); }
        .ko-btn { transition: transform .15s ease, background-color .2s ease, border-color .2s ease, opacity .2s ease; }
        .ko-btn:hover { border-color: ${ORG}; }
        .ko-btn:active { transform: scale(.96); }
        .ko-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
        .ko-tile { position: relative; text-align: left; background: ${BG3}; color: ${TXT}; border: 1px solid ${BDR}; border-radius: 12px; padding: 14px 44px 14px 14px; cursor: pointer; font-family: ${SANS}; display: flex; flex-direction: column; gap: 3px; transition: border-color .2s ease, transform .15s ease, box-shadow .2s ease; -webkit-tap-highlight-color: transparent; }
        .ko-tile:hover { border-color: ${ORG}; }
        .ko-tile:active { transform: scale(.98); }
        .ko-tile.on { border-color: ${ORG}; box-shadow: 0 0 0 1px ${ORG}, 0 6px 18px rgba(0,0,0,.25); }
        .ko-tile-t { font-size: 15px; font-weight: 600; }
        .ko-tile-d { font-size: 12px; color: ${MUT}; line-height: 1.35; }
        .ko-tick { position: absolute; top: 12px; right: 12px; width: 22px; height: 22px; border-radius: 50%; border: 1px solid ${BDR}; display: flex; align-items: center; justify-content: center; font-size: 12px; color: transparent; transition: background-color .2s ease, border-color .2s ease, color .2s ease, transform .25s cubic-bezier(.3,1.6,.5,1); }
        .ko-tile.on .ko-tick { background: ${ORG}; border-color: ${ORG}; color: #fff; transform: scale(1.1); }
        @media (prefers-reduced-motion: reduce) { .ko-rise { animation: none; } .ko-lift, .ko-btn, .ko-tile, .ko-tick { transition: none; } }
        @media (min-width: 640px) { .ko-actions { display: flex; flex-wrap: wrap; } .ko-btn { padding: 0 16px; } }
      `}</style>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '24px 14px 80px' }}>
        <h1 style={{ ...h, fontSize: 'clamp(24px, 7vw, 30px)', textAlign: 'center', letterSpacing: 1 }}>Knockout dashboard</h1>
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
            <VenueBanner brand={brand} name={org?.name} sub={org?.location} />
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontFamily: SANS, fontSize: 13, color: MUT, margin: '6px 0 18px' }}>
              <span>Signed in as <b style={{ color: TXT }}>{org?.name}</b></span>
              <a onClick={signOut} style={{ color: ORG, cursor: 'pointer' }}>Sign out</a>
            </div>

            {created && (
              <div style={{ margin: '16px 0', border: `1px solid ${ORG}`, borderRadius: 10, padding: 14, fontFamily: SANS, fontSize: 14, color: TXT }}>
                <b>{created.name}</b> is ready. Your sign-up link:<div style={{ color: ORG, margin: '6px 0', wordBreak: 'break-all' }}>{link(created.slug)}</div>
                <a onClick={() => copy(created.slug)} style={{ color: ORG, cursor: 'pointer' }}>Copy link</a>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '8px 0 12px' }}>
              <h2 style={{ ...h, fontSize: 20, margin: 0 }}>Your events</h2>
              {events.length > 0 && <Btn onClick={() => setShowCreate((s) => !s)}>{showCreate ? 'Close' : '+ New event'}</Btn>}
            </div>
            {msg && !showCreate && events.length > 0 && <div style={{ fontFamily: SANS, fontSize: 13, color: /copied|deleted/i.test(msg) ? ORG : '#f87171', marginBottom: 10 }}>{msg}</div>}

            {(showCreate || !events.length) && (
              <div className="ko-rise" style={{ marginBottom: 20 }}>
            <Card>
              <h2 style={{ ...h, fontSize: 20 }}>Create an event</h2>
              <Fld label="Name of event"><input style={input} value={f.name} onChange={set('name')} placeholder="e.g. Calgary Qualifier" /></Fld>

              <div style={sect}>Where</div>
              <Fld label="Venue name"><input style={input} value={f.venueName} onChange={set('venueName')} placeholder="Venue hosting this event" /></Fld>
              <Fld label="Address"><input style={input} value={f.address} onChange={set('address')} placeholder="Street, city, postcode" autoComplete="street-address" /></Fld>
              <Fld label="Details for players (optional)"><textarea style={{ ...input, minHeight: 84, resize: 'vertical' }} value={f.details} onChange={set('details')} placeholder="Parking, which bay, what to bring, entry fee and how to pay…" /></Fld>

              <div style={sect}>When</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Fld label="Date"><input style={input} type="date" min={todayStr()} value={f.startDate} onChange={set('startDate')} /></Fld>
                <Fld label="Start time"><select style={input} value={f.startTime} onChange={set('startTime')}>{TIMES.map((t) => <option key={t} value={t}>{t}</option>)}</select></Fld>
              </div>
              <Fld label="Sign-ups close"><select style={input} value={f.closeMode} onChange={set('closeMode')}>{CLOSE_OPTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Fld>
              <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginTop: 6 }}>{closeLabel ? `Sign-ups close ${closeLabel}. ` : ''}Times are in your time zone ({tz}).</div>

              <div style={sect}>Categories</div>
              <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, margin: '4px 0 10px' }}>Each category is drawn and played separately.</div>
              <div role="radiogroup" aria-label="Categories" className="ko-tiles">
                {[['open', 'One open category', 'Everyone plays together in a single draw'], ['custom', 'My own categories', 'Set gender, age and handicap limits']].map(([k, t, d]) => (
                  <button key={k} type="button" role="radio" aria-checked={f.preset === k} className={`ko-tile${f.preset === k ? ' on' : ''}`} onClick={() => setF({ ...f, preset: k })}>
                    <span className="ko-tick" aria-hidden="true">✓</span>
                    <span className="ko-tile-t">{t}</span>
                    <span className="ko-tile-d">{d}</span>
                  </button>
                ))}
              </div>
              {f.preset === 'custom' && (
                <div style={{ marginTop: 12 }}>
                  {f.custom.map((c, i) => (
                    <div key={i} className="ko-rise" style={{ border: `1px solid ${BDR}`, borderRadius: 10, padding: '4px 14px 14px', marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                        <span style={{ fontFamily: SANS, fontSize: 13, color: TXT, fontWeight: 600 }}>Category {i + 1}</span>
                        {f.custom.length > 1 && <a onClick={() => setF({ ...f, custom: f.custom.filter((_, j) => j !== i) })} style={{ color: ORG, cursor: 'pointer', fontFamily: SANS, fontSize: 12 }}>Remove</a>}
                      </div>
                      <Fld label="Name"><input style={input} placeholder="e.g. Men's Open" value={c.name} onChange={row(i, 'name')} /></Fld>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0 12px' }}>
                        <Fld label="Gender"><select style={input} value={c.gender} onChange={row(i, 'gender')}><option value="any">Any</option><option value="male">Male</option><option value="female">Female</option></select></Fld>
                        <Fld label="Max players"><input style={input} type="number" min="1" placeholder="No limit" value={c.max_players} onChange={row(i, 'max_players')} /></Fld>
                        <Fld label="Min age"><input style={input} type="number" min="0" placeholder="None" value={c.min_age} onChange={row(i, 'min_age')} /></Fld>
                        <Fld label="Max age"><input style={input} type="number" min="0" placeholder="None" value={c.max_age} onChange={row(i, 'max_age')} /></Fld>
                        <Fld label="Handicap from"><input style={input} type="number" placeholder="None" value={c.min_hcp} onChange={row(i, 'min_hcp')} /></Fld>
                        <Fld label="Handicap below"><input style={input} type="number" placeholder="None" value={c.max_hcp} onChange={row(i, 'max_hcp')} /></Fld>
                      </div>
                    </div>
                  ))}
                  <a onClick={() => setF({ ...f, custom: [...f.custom, blank()] })} style={{ color: ORG, cursor: 'pointer', fontFamily: SANS, fontSize: 13 }}>+ Add a category</a>
                </div>
              )}

              <div style={sect}>Format</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                <div><label style={lbl}>Attempts each</label><input style={input} type="number" min="1" max="10" value={f.attempts} onChange={set('attempts')} /></div>
                <div><label style={lbl}>Scoring</label><select style={input} value={f.rule} onChange={set('rule')}><option value="best">Best attempt</option><option value="sum">Total</option><option value="average">Average</option></select></div>
                <div><label style={lbl}>Distance unit</label><select style={input} value={f.unit} onChange={set('unit')}><option value="yd">Yards</option><option value="m">Metres</option></select></div>
              </div>
              <div style={{ marginTop: 16 }}><Btn full onClick={create}>{busy ? 'Creating…' : 'Create event'}</Btn></div>
              {msg && <div style={{ fontFamily: SANS, fontSize: 13, color: /copied/i.test(msg) ? ORG : '#f87171', marginTop: 10 }}>{msg}</div>}
            </Card>
              </div>
            )}

            {!events.length && <div style={{ fontFamily: SANS, fontSize: 13, color: DIM, marginBottom: 12 }}>No events yet. Create your first one above.</div>}
            {events.map((e, i) => (
              <div key={e.id} className="ko-rise ko-lift" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
              <Card>
                <a href={manageUrl(e)} style={{ textDecoration: 'none', display: 'block' }}>
                  <div style={{ fontFamily: DISP, fontSize: 18, color: TXT }}>{e.name}</div>
                  <div style={{ fontFamily: SANS, fontSize: 12, color: MUT, margin: '2px 0 8px' }}>{fmt(e.starts_at, e.timezone)}{e.location_name ? ` · ${e.location_name}` : ''}</div>
                  <div style={{ marginBottom: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {pill(e.status)}{pill(`${e.approved} confirmed`)}{e.pending > 0 && pill(`${e.pending} pending approval`, true)}{pill(`${e.categories.length} categor${e.categories.length === 1 ? 'y' : 'ies'}`)}
                  </div>
                </a>
                <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginBottom: 12 }}>Leaderboard publishing: {e.cv_publish ? 'on' : 'waiting for Ripping Bombs approval'}</div>
                <div className="ko-actions">
                  <a href={manageUrl(e)} className="ko-btn ko-primary">Manage{e.pending > 0 ? ` (${e.pending})` : ''}</a>
                  <a href={`/k/${e.slug}`} target="_blank" rel="noreferrer" className="ko-btn">Public page</a>
                  <a onClick={() => copy(e.slug)} className="ko-btn">Copy link</a>
                  {confirmDel === e.id ? (
                    <>
                      <a onClick={() => !busy && del(e)} className="ko-btn ko-danger">{busy ? 'Deleting…' : 'Confirm delete'}</a>
                      <a onClick={() => setConfirmDel(null)} className="ko-btn">Cancel</a>
                    </>
                  ) : (
                    <a onClick={() => setConfirmDel(e.id)} className="ko-btn ko-danger-outline">Delete</a>
                  )}
                </div>
                {confirmDel === e.id && (
                  <div style={{ fontFamily: SANS, fontSize: 12, color: '#f87171', marginTop: 8 }}>
                    This permanently deletes the event{e.approved + e.pending > 0 ? `, its ${e.approved + e.pending} registration(s)` : ''} and any draws and results. This can't be undone.
                  </div>
                )}
              </Card>
              </div>
            ))}
          </>
        )}
      </div>
    </>
  );
}

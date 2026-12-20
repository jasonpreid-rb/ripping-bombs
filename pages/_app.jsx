import '../styles/globals.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/bebas-neue/400.css';
import Head from 'next/head';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { Analytics } from '@vercel/analytics/react';
import Layout from '../components/Layout';
import AdminPanel from '../components/AdminPanel';
import LaunchModal from '../components/LaunchModal';
import CookieConsent from '../components/CookieConsent';
import GoogleAnalytics from '../components/GoogleAnalytics';
import { initData, db, makeEditToken, rememberEditToken } from '../lib/data';
import { supabase } from '../lib/supabaseClient';
import { ORGS_KEY, ENT_KEY, SANS, ORG, MUT, BG2, BDR, TXT, DIM, DISP } from '../lib/constants';
import { todayStr } from '../lib/constants';
import { sendRegistrationNotification, sendPlayerSubmissionNotice } from '../lib/email';
import { getEventSubmissionInfo } from '../lib/events';
import { uploadImage } from '../lib/uploadImage';
import { imageUrl } from '../lib/images';
import { viewForPlayerEntry, rankInView } from '../lib/categories';

export default function App({ Component, pageProps }) {
  const router = useRouter();
  const canonicalUrl = `https://www.rippingbombs.com${router.asPath.split('?')[0].split('#')[0]}`;
  const [orgs, setOrgs] = useState([]);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [unit, setUnit] = useState('yds');
  const [loggedOrg, setLoggedOrg] = useState(null);
  // False until the saved-session / Google-session check on first load has
  // finished, so pages can tell "not logged in" apart from "still checking".
  const [authReady, setAuthReady] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminPw, setAdminPw] = useState({ show:false, val:'' });

  async function tryAdminLogin() {
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: adminPw.val }),
      });
      const json = await res.json();
      if (json.ok) {
        localStorage.setItem('rb_admin_auth', '1');
        localStorage.setItem('rb_admin_pw', adminPw.val);
        setShowAdmin(true);
        setAdminPw({ show:false, val:'' });
      } else {
        toast(json.error || 'Incorrect password');
      }
    } catch (e) {
      toast('Login failed, try again');
    }
  }
  const [showLaunch, setShowLaunch] = useState(false);
  const [shareEnt, setShareEnt] = useState(null);
  const [detEnt, setDetEnt] = useState(null);

  // Form state
  const [reg, setReg] = useState({ type:'simulator', fullName:'', position:'', courseName:'', location:'', country:'', email:'', pw:'', logo:'', simulator:'', gender:'', dob:'' });
  const [lgn, setLgn] = useState({ email:'', pw:'' });
  const [form, setForm] = useState({ player:'', dist:'', club:'', hcp:'', age:'', photo:'', date:todayStr(), tournament:'', gender:'male', venueId:'', facility:'', playerEmail:'', eventId:'' });

  // Leaderboard filter state
  const [week, setWeek] = useState(null);
  const [allTime, setAllTime] = useState(false);
  const [fCountry, setFCountry] = useState('');
  const [fHcp, setFHcp] = useState('');
  const [fAge, setFAge] = useState('');
  const [fClub, setFClub] = useState('');
  const [fPlayer, setFPlayer] = useState('');
  const [fGender, setFGender] = useState('');
  const [sortBy, setSortBy] = useState('dist');

  // Loads/links/creates the clubs row for a Supabase Auth (Google) session
  // and makes it the active loggedOrg. Goes through /api/auth/sync-google
  // (service-role, server-side) rather than querying `clubs` directly —
  // linking an existing password account by email requires an UPDATE,
  // which the anon/authenticated roles are no longer permitted to do.
  // Shared by the on-mount check and the live listener below, since both
  // need to do the same lookup.
  async function hydrateFromSupabaseSession(session) {
    if (!session?.access_token) return;
    // An admin "view as" session must never be overwritten by the admin's
    // own Google session — this fires on every page load (INITIAL_SESSION)
    // and on tab refocus (SIGNED_IN), which silently swapped the viewed
    // account back to the admin's own.
    try {
      const cur = JSON.parse(localStorage.getItem('rb_club') || 'null');
      if (cur?._impersonating) return;
    } catch {}
    try {
      const res = await fetch('/api/auth/sync-google', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      if (!res.ok) return;
      const org = await res.json();
      if (org) {
        setLoggedOrg(org);
        // Several pages (dashboard.jsx, etc.) check localStorage['rb_club']
        // directly rather than the loggedOrg prop — mirror doLogin/doRegister
        // here so a Google sign-in is recognized everywhere the same way a
        // password sign-in already is.
        if (typeof window !== 'undefined') {
          localStorage.setItem('rb_club', JSON.stringify(org));
        }
      }
    } catch {}
  }

  useEffect(() => {
    initData().then(({ orgs, entries }) => {
      setOrgs(orgs);
      setEntries(entries);
      setLoading(false);
    });
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem('rb_club');
      if (raw) { try { setLoggedOrg(JSON.parse(raw)); } catch {} }
      if (localStorage.getItem('rb_admin_auth') === '1') setShowAdmin(true);
      if (!sessionStorage.getItem('rb_launch_seen')) {
        setTimeout(() => setShowLaunch(true), 10000);
      }

      // Google-authenticated players: an rb_club (password-based) session
      // always takes priority if one's already active on this initial load.
      if (!raw) {
        supabase.auth.getSession()
          .then(({ data }) => hydrateFromSupabaseSession(data?.session))
          .catch(() => {})
          .finally(() => setAuthReady(true));
        // Safety net: a slow network must never leave pages waiting forever.
        setTimeout(() => setAuthReady(true), 5000);
      } else {
        setAuthReady(true);
      }

      // The OAuth redirect (Google → Supabase → /auth/callback → back here)
      // lands on an already-mounted app, so the one-time check above won't
      // catch a login that completes *after* this effect already ran. This
      // listener catches that case as it happens.
      const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
        // 'SIGNED_IN' fires for a live sign-in while already listening.
        // 'INITIAL_SESSION' fires when Supabase recovers a session from
        // the URL during its own startup — which is what actually happens
        // right after the Google OAuth redirect lands back on the app.
        // Both need to hydrate loggedOrg; missing INITIAL_SESSION was why
        // Google sign-in appeared to succeed (no error) but never logged
        // the user in.
        if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session) {
          hydrateFromSupabaseSession(session);
        }
      });
      return () => listener?.subscription?.unsubscribe();
    }
  }, []);

  const toast = msg => { setToastMsg(msg); setTimeout(() => setToastMsg(null), 3200); };
  const cvt = d => unit === 'm' ? Math.round(d * 0.9144) : d;
  const unitLbl = unit === 'm' ? 'm' : 'yds';
  const approvedOrgs = orgs.filter(o => o.status === 'approved');
  const orgFor = id => orgs.find(o => o.id === id);
  const pendingCount = orgs.filter(o => o.status === 'pending').length;

  // Returns { ok, error?, code? } so the register page can show problems
  // inline next to the button. Without `opts.inline`, failures also raise a
  // toast (the old behaviour), so any other caller keeps working unchanged.
  async function doRegister(redirectTo, opts = {}) {
    const fail = (error, code) => {
      if (!opts.inline) toast(error);
      return { ok: false, error, code };
    };
    const isSimulator = reg.type === 'simulator';
    // Trim: mobile autofill and paste often add a trailing space, which
    // would otherwise become part of the stored email.
    const email = (reg.email || '').trim();
    const fullName = (reg.fullName || '').trim();

    // Validation
    if (!fullName || !email || !reg.pw) return fail('Fill all required fields', 'required');
    if (!isSimulator && (!reg.courseName || !reg.location || !reg.country)) return fail('Fill all required fields', 'required');
    if (reg.pw.length < 8) return fail('Your password needs at least 8 characters', 'password');
    if (orgs.some(o => String(o.email || '').trim().toLowerCase() === email.toLowerCase())) {
      return fail('That email already has an account', 'email_exists');
    }

    const newOrg = {
      id: Date.now().toString(),
      fullName,
      position: isSimulator ? 'Individual / Simulator' : (reg.position || 'Venue operator'),
      courseName: isSimulator ? `${reg.simulator || 'Simulator'} — ${fullName}` : reg.courseName.trim(),
      location: (reg.location || '').trim(),
      country: reg.country || '',
      email,
      pw: reg.pw,
      logo: reg.logo || '',
      status: 'approved',
      badge: isSimulator ? 'simulator' : null,
      accountType: reg.type,
      simulator: reg.simulator || '',
      gender: reg.gender || '',
      dob: reg.dob || null,
    };

    let ok = false;
    try { ok = await db.insertOrg(newOrg); } catch { ok = false; }
    if (!ok) return fail('Registration failed — please try again', 'insert_failed');

    // The password is only needed for the insert above. Keep it out of React
    // state and localStorage — doLogin already hands back an org without it.
    const { pw: _pw, ...safeOrg } = newOrg;

    setOrgs(prev => [...prev, safeOrg]);
    // Fire-and-forget: the account already exists at this point, so a slow
    // or failing notification email must never stall (or break) the sign-up.
    Promise.resolve().then(() => sendRegistrationNotification(safeOrg)).catch(() => {});
    setReg({ type:'simulator', fullName:'', position:'', courseName:'', location:'', country:'', email:'', pw:'', logo:'', simulator:'', gender:'', dob:'' });

    // Every account is auto-approved now — log them straight in and send to the dashboard
    setLoggedOrg(safeOrg);
    localStorage.setItem('rb_club', JSON.stringify(safeOrg));
    toast(isSimulator ? 'Account created! Welcome to Ripping Bombs.' : `Welcome, ${safeOrg.courseName}!`);
    router.push(redirectTo || '/dashboard');
    return { ok: true };
  }

  async function doLogin(redirectTo) {
    // Verified server-side now — orgs state no longer even contains pw
    // (see lib/data.js's CLUBS_SAFE_COLUMNS), and password comparison
    // happens against the hashed value via /api/auth/login, which also
    // transparently migrates any remaining legacy plaintext password.
    let org;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: lgn.email, pw: lgn.pw }),
      });
      const data = await res.json();
      if (!res.ok) { toast(data?.error || 'Invalid credentials'); return; }
      org = data;
    } catch {
      toast('Something went wrong — please try again');
      return;
    }

    // Also open a knockout dashboard session for venue accounts, so the
    // knockout dashboard doesn't ask them to sign in again. Best effort —
    // a failure here must never block the normal login.
    if (org?.accountType === 'club') {
      try {
        const kres = await fetch('/api/knockout/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: lgn.email, password: lgn.pw }),
        });
        if (kres.ok) localStorage.setItem('ko_session', JSON.stringify(await kres.json()));
      } catch {}
    }

    setLoggedOrg(org);
    localStorage.setItem('rb_club', JSON.stringify(org));
    setLgn({ email:'', pw:'' });
    toast(`Welcome, ${org.fullName}!`);
    router.push(redirectTo || '/dashboard');
  }

  // `overrides` lets the caller hand in field values it has just worked out
  // (e.g. a simulator account's name/age/gender) — calling setForm() right
  // before doSubmit() doesn't work, since this function would still read the
  // old `form` from the render it was created in.
  async function doSubmit(overrides = {}) {
    const f = { ...form, ...(overrides && !overrides.nativeEvent ? overrides : {}) };
    if (!loggedOrg) { toast('Not logged in'); return false; }
    if (!f.player || !f.dist || !f.club || !f.hcp || !f.age) { toast('Fill all required fields'); return false; }
    if (!f.photo) { toast('Photo evidence required'); return false; }

    // Re-check the event window — and, for event submissions, the per-event
    // attempt cap instead of the usual weekly limit — right before writing
    // the entry. The UI already blocks both in submit.jsx, but that check
    // runs when the page loads, and someone could sit on the form past the
    // event's end time, or across multiple tabs, before hitting Submit.
    // Fails open (allows the submit) if the event can't be looked up, since
    // a lookup glitch shouldn't block genuine non-event submissions or ones
    // for since-deleted events.
    if (f.eventId) {
      const info = await getEventSubmissionInfo(f.eventId);
      if (info) {
        if (info.status !== 'active') {
          toast(info.status === 'upcoming' ? 'This event has not started yet.' : 'This event has ended — entries are closed.');
          return false;
        }
        if (info.maxEntriesPerPlayer != null) {
          const attemptsUsed = entries.filter(e => e.eventId === f.eventId && e.orgId === loggedOrg.id).length;
          if (attemptsUsed >= info.maxEntriesPerPlayer) {
            toast(`You've used all ${info.maxEntriesPerPlayer} attempts for this event.`);
            return false;
          }
        }
      }
    }

    const isSimulator = loggedOrg.accountType === 'simulator';

    // Upload the proof photo (or the GPS result card) to Supabase Storage and
    // save its URL/path on the entry instead of the base64 image itself.
    let photoUrl = f.photo;
    let photoPath = null;
    if (typeof f.photo === 'string' && f.photo.startsWith('data:')) {
      try {
        const blob = await (await fetch(f.photo)).blob();
        photoPath = await uploadImage(blob, { bucket: 'entry-photos', folder: 'entries' });
        photoUrl = imageUrl('entry-photos', photoPath);
      } catch (err) {
        console.error('PHOTO UPLOAD ERROR:', err);
        toast('Photo upload failed — please try again');
        return false;
      }
    }

    const e = {
      id: Date.now().toString(),
      orgId: loggedOrg.id,
      player: f.player,
      dist: Number(f.dist),
      club: f.club,
      hcp: Number(f.hcp),
      age: Number(f.age),
      photo: photoUrl,
      photo_path: photoPath,
      photo_hash: f.photoHash || null, // null for GPS result cards / unhashed photos (not checked)
      photo_source: f.photoSource === 'gps_card' ? 'gps_card' : 'upload', // 'gps_card' = the tracker's generated result card
      date: f.date,
      tournament: f.tournament,
      gender: f.gender,
      is_simulator: isSimulator,
      venueId: f.venueId || null,
      facility: f.facility || null,
      player_email: f.playerEmail || null,
      eventId: f.eventId || null,
    };

    const ok = await db.insertEntry(e);
    if (!ok) {
      const err = db.lastInsertError;
      const repeatImage = err && err.code === '23505' && String(err.message || err.details || '').includes('photo_hash');
      toast(repeatImage
        ? 'This image has already been submitted. Please upload a new photo of this drive.'
        : 'Submission failed — please try again');
      return false;
    }

    // Per-drive edit token: lets this player add a video link to the drive
    // later (see /api/entries/add-video). Best-effort — if it can't be saved
    // the drive is still submitted, it just can't be edited afterwards.
    let editToken = null;
    try {
      const t = makeEditToken();
      if (await db.saveEditToken(e.id, t)) {
        rememberEditToken(e.id, t);
        editToken = t;
      }
    } catch {}

    if (!isSimulator && e.player_email) {
      sendPlayerSubmissionNotice(e, loggedOrg);
    }

    const updatedEntries = [...entries, { ...e, video_url: null, verification: 'standard' }];
    setEntries(updatedEntries);

    // Rank in the leaderboard view this player belongs to (Bomb Squad 400+/300+, Men's Open,
    // Women, Youth, ...), counted the way the leaderboard counts: approved accounts only,
    // one row per player. Bomb Squad is based on the player's LONGEST drive, so the view is
    // worked out from all their drives, not just this one. rank is 0 if the account isn't
    // on the leaderboard yet.
    const approvedIds = new Set(approvedOrgs.map(o => o.id));
    const view = viewForPlayerEntry({ entries: updatedEntries, isApproved: id => approvedIds.has(id), entry: e });
    const { rank, total } = rankInView({
      entries: updatedEntries, isApproved: id => approvedIds.has(id), entry: e, query: view.query,
    });

    setForm({ player:'', dist:'', club:'', hcp:'', age:'', photo:'', date:todayStr(), tournament:'', gender:'male', venueId:'', facility:'', playerEmail:'', eventId:'' });
    toast('Drive submitted to the World Registry!');
    return { ok: true, rank, total, gender: e.gender, id: e.id, view, editToken };
  }

  function startImpersonation(org) {
    const impersonated = { ...org, _impersonating: true };
    // Stash the admin's own login (if any) so it can be restored on exit,
    // instead of being overwritten and lost.
    try {
      const cur = localStorage.getItem('rb_club');
      if (cur && !JSON.parse(cur)?._impersonating) localStorage.setItem('rb_club_prev', cur);
    } catch {}
    setLoggedOrg(impersonated);
    localStorage.setItem('rb_club', JSON.stringify(impersonated));
    setShowAdmin(false);
    toast(`Viewing as ${org.courseName || org.fullName}`);
    router.push('/dashboard');
  }

  function stopImpersonation() {
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem('rb_club_prev') || 'null'); } catch {}
    localStorage.removeItem('rb_club_prev');
    if (prev) {
      setLoggedOrg(prev);
      localStorage.setItem('rb_club', JSON.stringify(prev));
    } else {
      setLoggedOrg(null);
      localStorage.removeItem('rb_club');
    }
    // Admins go back to the admin panel. Anyone else was managing one of
    // their own leaderboards, so send them back to their own dashboard.
    if (localStorage.getItem('rb_admin_auth') === '1') setShowAdmin(true);
    else router.push('/dashboard');
  }

  async function updateProfileConsent(orgId, consent) {
    const ok = await db.updateOrg(orgId, { profileConsent: consent });
    if (!ok) { toast('Could not save preference — please try again'); return false; }
    setOrgs(prev => prev.map(o => o.id === orgId ? { ...o, profileConsent: consent } : o));
    setLoggedOrg(prev => prev && prev.id === orgId ? { ...prev, profileConsent: consent } : prev);
    if (consent) toast('Profile page created!');
    return true;
  }

  const sharedProps = {
    orgs, setOrgs, entries, setEntries, loading, unit, setUnit, cvt, unitLbl,
    approvedOrgs, orgFor, pendingCount, loggedOrg, setLoggedOrg, authReady,
    toast, shareEnt, setShareEnt, detEnt, setDetEnt,
    reg, setReg, lgn, setLgn, form, setForm,
    doRegister, doLogin, doSubmit, updateProfileConsent,
    week, setWeek, allTime, setAllTime,
    fCountry, setFCountry, fHcp, setFHcp, fAge, setFAge,
    fClub, setFClub, fPlayer, setFPlayer, fGender, setFGender,
    sortBy, setSortBy,
    onImpersonate: startImpersonation,
  };

  // Full-screen TV/kiosk pages render on their own, with no site nav,
  // banner, or footer. Add any future kiosk-style route here.
  const isKioskRoute =
    router.pathname.startsWith('/venue-display/') ||
    router.pathname === '/venue-display-demo';

  if (isKioskRoute) {
    return (
      <>
        <Head>
          <link key="canonical" rel="canonical" href={canonicalUrl} />
          <meta key="viewport" name="viewport" content="width=device-width, initial-scale=1" />
        </Head>
        <Component {...pageProps} {...sharedProps} />
        <Analytics />
      </>
    );
  }

  // NOTE: we intentionally do NOT block rendering on `loading` here.
  // Pages get their own real data via getStaticProps/getServerSideProps
  // (see index.jsx's staticEntries/staticOrgs pattern) and should render
  // immediately, both for SEO (Googlebot's initial HTML must contain real
  // content, not a placeholder) and for perceived performance. `loading`,
  // `orgs`, and `entries` are still passed down via sharedProps so any
  // page that genuinely depends on the client-fetched global store (e.g.
  // admin-adjacent or auth-dependent UI) can show its own local loading
  // state instead of blanking the entire app.

  if (showAdmin) return (
    <AdminPanel orgs={orgs} entries={entries} setOrgs={setOrgs} setEntries={setEntries}
      toast={toast} cvt={cvt} unitLbl={unitLbl} onImpersonate={startImpersonation}
      onClose={() => { setShowAdmin(false); localStorage.removeItem('rb_admin_auth'); localStorage.removeItem('rb_admin_pw'); }}/>
  );

  return (
    <>
      <Head>
        <link key="canonical" rel="canonical" href={canonicalUrl} />
        <meta key="viewport" name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <style jsx global>{`
        :focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; scroll-behavior: auto !important; }
        }
      `}</style>
      <Layout loggedOrg={loggedOrg} onLogout={()=>{ setLoggedOrg(null); localStorage.removeItem('rb_club'); localStorage.removeItem('rb_club_prev'); localStorage.removeItem('ko_session'); supabase.auth.signOut(); router.push('/'); }} unit={unit} setUnit={setUnit}
        onAdminClick={()=>setAdminPw({show:true,val:''})} pendingCount={pendingCount} onExitImpersonation={stopImpersonation}>
        <Component {...pageProps} {...sharedProps}/>
      </Layout>

      {/* Admin password modal */}
      {adminPw.show && (
        <div onClick={()=>setAdminPw({show:false,val:''})} style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.8)',zIndex:700,display:'flex',alignItems:'center',justifyContent:'center',padding:20,backdropFilter:'blur(4px)'}}>
          <div onClick={e=>e.stopPropagation()} style={{background:BG2,border:`1px solid ${BDR}`,borderRadius:20,width:'100%',maxWidth:400,padding:30,position:'relative',boxShadow:'0 24px 80px rgba(0,0,0,0.5)'}}>
            <button onClick={()=>setAdminPw({show:false,val:''})} style={{position:'absolute',top:14,right:16,background:'none',border:'none',color:MUT,fontSize:20,cursor:'pointer'}}>✕</button>
            <div style={{fontFamily:SANS,fontSize:22,fontWeight:700,color:TXT,letterSpacing:-0.3,marginBottom:20}}>Admin access</div>
            <input type="password" value={adminPw.val} onChange={e=>setAdminPw({...adminPw,val:e.target.value})} placeholder="Enter admin password"
              style={{width:'100%',background:'#2e2e2e',border:`1px solid ${BDR}`,borderRadius:8,padding:'11px 14px',color:TXT,fontFamily:SANS,fontSize:15,outline:'none',marginBottom:14,boxSizing:'border-box'}}
              onKeyDown={e=>{if(e.key==='Enter'){tryAdminLogin();}}}/>
            <button onClick={tryAdminLogin}
              style={{background:ORG,border:'none',borderRadius:8,color:'#000',fontFamily:SANS,fontWeight:700,fontSize:14,padding:'12px 22px',cursor:'pointer',width:'100%'}}>
              Enter dashboard
            </button>
          </div>
        </div>
      )}

      {/* Launch modal — hidden */}
      {/* {showLaunch && <LaunchModal onClose={()=>{setShowLaunch(false);sessionStorage.setItem('rb_launch_seen','1');}}/>} */}

      {/* Toast */}
      {toastMsg && (
        <div style={{position:'fixed',bottom:22,right:22,zIndex:9999,background:'#2e2e2e',border:`1px solid ${BDR}`,borderRadius:12,padding:'12px 18px',fontFamily:SANS,fontSize:14,color:TXT,boxShadow:'0 8px 30px rgba(0,0,0,0.4)'}}>
          <span style={{color:ORG,marginRight:6}}>✓</span>{toastMsg}
          <span style={{marginLeft:12,cursor:'pointer',opacity:.6}} onClick={()=>setToastMsg(null)}>✕</span>
        </div>
      )}

      <CookieConsent />
      <GoogleAnalytics />
      <Analytics />
    </>
  );
}

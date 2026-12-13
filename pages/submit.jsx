import Head from 'next/head';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { TXT, MUT, ORG, BG3, BDR, DIM, SANS } from '../lib/constants';
import { tier, todayStr } from '../lib/constants';
import { toCompressedB64 } from '../lib/image';

// SHA-256 of the ORIGINAL file the player picked (before compression, which changes
// the bytes). Saved with the drive so the same image can't be submitted twice.
// Returns null if hashing isn't possible; the drive then just isn't checked.
async function hashFile(file) {
  try {
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}
import { Card, Field, PhotoField, Btn } from '../components/UI';
import { getEventBySlug, checkEligibility, joinEvent, getEventStatus } from '../lib/events';
import { clearPendingDrive, getPendingDrive, YARDS_PER_METER } from '../lib/pendingDrive';
import { db } from '../lib/data';

// Mirrors nameToSlug() in pages/profile/[slug].jsx — keep in sync
function nameToSlug(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-');
}

// Mirrors toSlug() in pages/clubs/[slug].jsx — keep in sync
function venueSlugFor(org) {
  if (!org) return null;
  if (org.customSlug) return org.customSlug;
  if (!org.courseName) return null;
  return org.courseName.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-');
}

// Drives are always stamped with the day they are submitted (the user's local
// date), formatted YYYY-MM-DD. There is no date field on the form, so a drive
// can't be backdated into a past week and old weekly leaderboards stay fixed.
function localToday() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Age is derived from DOB (captured once at registration) as of the drive
// date, rather than re-entered on every submission. Falls back gracefully
// for any pre-existing simulator accounts registered before DOB was collected.
function calcAge(dob, atDateStr) {
  if (!dob) return null;
  const dobDate = new Date(dob);
  const at = atDateStr ? new Date(atDateStr) : new Date();
  let age = at.getFullYear() - dobDate.getFullYear();
  const m = at.getMonth() - dobDate.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < dobDate.getDate())) age--;
  return age;
}

export default function SubmitPage({ loggedOrg, authReady = true, form, setForm, doSubmit, updateProfileConsent, cvt, unitLbl, unit, setUnit, entries=[], approvedOrgs=[] }) {
  const [consent, setConsent] = useState(false);
  const [showProfilePrompt, setShowProfilePrompt] = useState(false);
  const [rankResult, setRankResult] = useState(null);
  const [redirectIn, setRedirectIn] = useState(4);
  // Optional video link added from the success screen (see submitVideo below)
  const [videoOpen, setVideoOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoState, setVideoState] = useState('idle'); // idle | saving | saved | error
  const [videoMsg, setVideoMsg] = useState('');
  const [pendingDest, setPendingDest] = useState(null); // where to go once the profile question is answered
  const [venueLocked, setVenueLocked] = useState(false);
  const [eventData, setEventData] = useState(null); // { event, venue }
  const [eventError, setEventError] = useState('');
  const [formError, setFormError] = useState('');
  const [venueOpen, setVenueOpen] = useState(false); // simulator accounts: venue fields are tucked away until wanted
  const [hcpConfirm, setHcpConfirm] = useState(null); // { from, to } while the confirm prompt is open

  // Distance entry. form.dist is ALWAYS whole yards (that's what doSubmit saves
  // and what the leaderboard stores), whichever unit the player types in.
  // distText is the raw text they've typed in the current unit; null means
  // "show form.dist converted to the current unit" (prefilled values, unit
  // switches, and after the form resets).
  const [distText, setDistText] = useState(null);
  const isMetric = unit === 'm';
  useEffect(() => { setDistText(null); }, [unit]);
  useEffect(() => { if (!form.dist) setDistText(null); }, [form.dist]);
  const hcpConfirmedRef = useRef(false);
  // Double-submit guard. The ref blocks a second tap instantly (state updates are
  // async, so state alone can let a fast second tap through); the state drives the
  // button's "Submitting..." look. Without this, tapping again while the photo
  // upload / save was still running saved the same drive twice.
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const prefilledRef = useRef(false);
  const prefilledClubRef = useRef(false);
  const router = useRouter();
  // Arrived from the /track GPS tracker (see the prefill effect below).
  const fromGps = router.isReady && router.query.src === 'gps';

  // The handicap on this player's most recent drive. Used to pre-fill the
  // field and to ask for confirmation if the new value is different.
  const lastHcp = (() => {
    if (!loggedOrg || loggedOrg.accountType !== 'simulator') return null;
    const mine = entries
      .filter(e => e.orgId === loggedOrg.id && e.hcp !== null && e.hcp !== undefined && e.hcp !== '')
      .sort((a, b) => (new Date(b.date) - new Date(a.date)) || (Number(b.id) - Number(a.id)));
    return mine.length ? Number(mine[0].hcp) : null;
  })();

  useEffect(() => {
    if (prefilledRef.current || lastHcp === null || Number.isNaN(lastHcp)) return;
    prefilledRef.current = true;
    setForm(f => (f.hcp === '' || f.hcp === null || f.hcp === undefined) ? { ...f, hcp: String(lastHcp) } : f);
  }, [lastHcp]);

  // Same idea for the club: most players use the same driver every time.
  const lastClub = (() => {
    if (!loggedOrg || loggedOrg.accountType !== 'simulator') return '';
    const mine = entries
      .filter(e => e.orgId === loggedOrg.id && e.club)
      .sort((a, b) => (new Date(b.date) - new Date(a.date)) || (Number(b.id) - Number(a.id)));
    return mine.length ? String(mine[0].club) : '';
  })();

  useEffect(() => {
    if (prefilledClubRef.current || !lastClub) return;
    prefilledClubRef.current = true;
    setForm(f => (f.club ? f : { ...f, club: lastClub }));
  }, [lastClub]);

  // Event flow: a "Join & Submit" link from /e/[slug] arrives as
  // /submit?event=<slug>. Load the event, lock the venue to the one
  // hosting it, and tag the entry so it counts toward that event's
  // leaderboard rather than being guessed from the date.
  useEffect(() => {
    if (!router.isReady) return;
    const eventSlug = router.query.event;
    if (!eventSlug) return;
    getEventBySlug(eventSlug).then(result => {
      if (!result) { setEventError('This event link may have expired or been removed.'); return; }
      setEventData(result);
      setForm(f => ({ ...f, eventId: result.event.id, venueId: result.venue?.id || f.venueId, tournament: result.event.name }));
      setVenueLocked(true);
    });
  }, [router.isReady, router.query.event]);

  // Auto-connect flow: a venue's QR poster links to /submit?venue=<id>.
  // If that matches a real, approved club, pre-select and lock it so the
  // scanner doesn't have to find their venue in the dropdown manually.
  useEffect(() => {
    if (!router.isReady) return;
    const venueParam = router.query.venue;
    if (!venueParam) return;
    const match = approvedOrgs.find(o => o.accountType === 'club' && String(o.id) === String(venueParam));
    if (match) {
      setForm(f => ({ ...f, venueId: match.id }));
      setVenueLocked(true);
    }
  }, [router.isReady, router.query.venue, approvedOrgs]);

  // Instant-rank widget flow: the homepage teaser sends the visitor to
  // /register?redirect=/submit?dist=<value>&..., and after registering
  // they land back here with that same dist still in the URL. Carry it
  // into the real form so the distance they already saw doesn't need
  // retyping — they still have to add photo/date/club/handicap and
  // actually submit for it to go live.
  useEffect(() => {
    if (!router.isReady) return;
    const distParam = router.query.dist;
    if (typeof distParam === 'string' && !form.dist) {
      setForm(f => ({ ...f, dist: distParam }));
    }
  }, [router.isReady, router.query.dist]);

  // The drive date is never entered by the user — it is always today.
  useEffect(() => {
    const today = localToday();
    if (form.date !== today) setForm(f => ({ ...f, date: today }));
  }, [form.date]);

  // GPS tracker flow: /track sends a measured drive here as
  // /submit?src=gps&dist=<yards>&facility=<place name>&date=<YYYY-MM-DD>
  // (carried through /register?redirect=... for new accounts). dist is
  // handled by the effect above; this pre-fills the venue name. The drive date is always today's date.
  // Everything stays editable, and evidence is still required below.
  useEffect(() => {
    if (!router.isReady || router.query.src !== 'gps') return;
    const { facility, dist } = router.query;
    // The tracker saves a generated result card with the drive. Use it as the
    // evidence photo, but only if it belongs to the distance in the URL.
    const saved = getPendingDrive();
    const card =
      saved && saved.image && Math.round(saved.distanceM * YARDS_PER_METER) === Number(dist)
        ? saved.image
        : null;
    setForm(f => {
      const next = { ...f };
      // Mark it as the tracker's generated card (not a player's own photo) so it can be
      // kept off the homepage proof-photo grid. Cleared again if they upload their own.
      if (card && !f.photo) { next.photo = card; next.photoSource = 'gps_card'; next.photoHash = null; }
      if (typeof facility === 'string' && facility.trim() && !f.facility) {
        next.facility = facility.trim().slice(0, 80);
      }
      return next;
    });
  }, [router.isReady, router.query.src, router.query.facility, router.query.dist]);

  // Hooks must run on every render, so the event eligibility check and the
  // auto-join effect live ABOVE the `!loggedOrg` early return. Previously the
  // effect sat below it, so when loggedOrg arrived a moment after first render
  // React saw a different hook count and threw a client-side exception.
  const eventEligibility = eventData && loggedOrg ? checkEligibility(eventData.event, loggedOrg) : null;

  // Best-effort auto-join: someone may land here with the link shared directly
  // rather than via the "Join" button on the event page. Silent — ineligible
  // players (and, via the server-side check in /api/events/join, players
  // outside the event window) are already blocked below before this matters.
  useEffect(() => {
    if (loggedOrg && eventData && eventEligibility?.eligible) {
      joinEvent(eventData.event.id, loggedOrg).catch(() => {});
    }
  }, [eventData?.event?.id, eventEligibility?.eligible, loggedOrg?.id]);

  // After a successful submit, count down and take the player to the leaderboard where
  // they'll see their name. Skipped while the one-time profile question is still to be
  // asked — answering it does the redirect instead (see the profile prompt below).
  useEffect(() => {
    if (!rankResult?.dest) return;
    if (loggedOrg?.accountType === 'simulator' && loggedOrg.profileConsent === undefined) return;
    // Someone adding a video link needs more than 4 seconds: stop the countdown.
    if (videoOpen) return;
    setRedirectIn(4);
    const tick = setInterval(() => setRedirectIn(s => (s > 1 ? s - 1 : s)), 1000);
    const go = setTimeout(() => { setRankResult(null); router.push(rankResult.dest.path); }, 4000);
    return () => { clearInterval(tick); clearTimeout(go); };
  }, [rankResult, videoOpen]);

  // Reset the video box whenever the success screen closes.
  useEffect(() => {
    if (!rankResult) { setVideoOpen(false); setVideoUrl(''); setVideoState('idle'); setVideoMsg(''); }
  }, [rankResult]);

  if (!loggedOrg) {
    // Still working out whether this browser has a saved or Google session.
    // Showing the login gate before that finishes made signed-in players
    // look logged out. authReady defaults to true, so nothing changes if
    // the prop is ever missing.
    if (!authReady) {
      return (
        <div style={{ padding:'80px 18px', textAlign:'center' }}>
          <div style={{ fontFamily:SANS, fontSize:14, color:MUT }}>Checking your account…</div>
        </div>
      );
    }
    const venueParam = router.query.venue;
    // Keep the venue (QR flow) and the GPS tracker's drive details through
    // login/registration so the player comes back to a pre-filled form.
    const carried = new URLSearchParams();
    if (venueParam) carried.set('venue', String(venueParam));
    if (fromGps) {
      ['src', 'dist', 'facility', 'date'].forEach(k => {
        if (typeof router.query[k] === 'string') carried.set(k, router.query[k]);
      });
    }
    const carriedQS = carried.toString();
    const currentPath = carriedQS ? `/submit?${carriedQS}` : '/submit';
    const redirectQS = `?redirect=${encodeURIComponent(currentPath)}`;
    return (
      <div style={{ padding:'80px 18px', textAlign:'center' }}>
        <div style={{ fontFamily: SANS, fontSize: 28, color: TXT, marginBottom: 12, fontWeight: 700, letterSpacing: -0.5 }}>{fromGps ? 'One Step Left' : 'Not Logged In'}</div>
        <div style={{ fontFamily:SANS, fontSize:14, color:MUT, marginBottom:24 }}>
          {fromGps
            ? "Your GPS-tracked drive is ready. Log in or create a free account to submit it — you'll come right back here."
            : venueParam
            ? "Log in or create a free account to submit your drive — you'll come right back here."
            : 'Please log in to submit a drive.'}
        </div>
        <div style={{ display:'flex', gap:10, justifyContent:'center', flexWrap:'wrap' }}>
          <Btn onClick={()=>router.push(`/login${redirectQS}`)}>Log In</Btn>
          <Btn variant="subtle" onClick={()=>router.push(`/register${redirectQS}`)}>Create Free Account</Btn>
        </div>
      </div>
    );
  }

  const isSimulator = loggedOrg.accountType === 'simulator';

  // Where to send the player after a successful submit:
  //   event drive            -> that event's page
  //   tagged venue (or a venue account's own drives) -> the venue's leaderboard
  //   otherwise              -> the global leaderboard for their category
  // All-time view; change allTime to '0' below for this week's board instead.
  // `highlight` is the new entry's id — the pages use it to find and mark the row.
  const destinationFor = (result, f) => {
    if (f.eventId && router.query.event) {
      return { path: `/e/${router.query.event}`, label: 'event leaderboard' };
    }
    const venue = f.venueId
      ? approvedOrgs.find(o => o.id === f.venueId)
      : (!isSimulator && loggedOrg.status === 'approved' ? loggedOrg : null);
    const slug = venueSlugFor(venue);
    if (venue && slug) {
      return { path: `/clubs/${slug}?highlight=${encodeURIComponent(result.id)}`, label: `${venue.courseName} leaderboard` };
    }
    const q = new URLSearchParams({ allTime: '1', ...result.view.query, highlight: result.id });
    return { path: `/leaderboard?${q.toString()}`, label: `${result.view.label} leaderboard` };
  };

  // Whole yards <-> whole metres. Converting whole metres to yards and back
  // always returns the same whole number, so what the player typed is what the
  // leaderboard shows when it is set to metres.
  const M_PER_YD = 0.9144;
  const MIN_YDS = 50, MAX_YDS = 600;
  const distShown = distText !== null
    ? distText
    : (form.dist ? String(Math.round(Number(form.dist) * (isMetric ? M_PER_YD : 1))) : '');
  const onDistChange = e => {
    const raw = e.target.value;
    setDistText(raw);
    const n = Number(raw);
    if (raw === '' || !Number.isFinite(n)) { setForm(f => ({ ...f, dist: '' })); return; }
    const yds = isMetric ? Math.round(n / M_PER_YD) : Math.round(n);
    setForm(f => ({ ...f, dist: String(yds) }));
  };

  // Event eligibility — only relevant when arriving via an /e/[slug] "Join" link.
  const eventStatus = eventData ? getEventStatus(eventData.event) : null;

  // Once-per-week check for simulator accounts
  const simulatorWeeklyBlock = (() => {
    if (!isSimulator) return null;
    const now = new Date();
    // Get Monday of current week
    const day = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
    monday.setHours(0,0,0,0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23,59,59,999);
    const existingThisWeek = entries.find(e =>
      e.orgId === loggedOrg.id &&
      e.is_simulator === true &&
      new Date(e.date) >= monday &&
      new Date(e.date) <= sunday
    );
    return existingThisWeek || null;
  })();

  // Event attempts — replaces the weekly cap entirely while inside an event's
  // window, so a player who already used their weekly slot elsewhere isn't
  // shut out of a comp night, and can take multiple swings if the venue
  // allowed more than one. maxEntriesPerPlayer of null means unlimited.
  const eventEntryCount = eventData
    ? entries.filter(e => e.eventId === eventData.event.id && e.orgId === loggedOrg.id).length
    : 0;
  const eventAttemptsBlock = eventData && eventData.event.maxEntriesPerPlayer != null && eventEntryCount >= eventData.event.maxEntriesPerPlayer;
  const submissionBlocked = eventData ? eventAttemptsBlock : (isSimulator && simulatorWeeklyBlock);

  const handleSubmit = async () => {
              if (submittingRef.current) return; // a submission is already in flight
              setFormError('');
              if (submissionBlocked) {
                setFormError(eventData
                  ? `You've used all ${eventData.event.maxEntriesPerPlayer} attempts for this event.`
                  : 'You have already submitted a drive this week. Simulator accounts are limited to one submission per week.');
                return;
              }
              {
                const yds = Number(form.dist);
                if (!Number.isFinite(yds) || yds < MIN_YDS || yds > MAX_YDS) {
                  setFormError(`Distance must be between ${MIN_YDS} and ${MAX_YDS} yards (${Math.round(MIN_YDS * M_PER_YD)}–${Math.round(MAX_YDS * M_PER_YD)} m).`);
                  return;
                }
              }
              if (!isSimulator && !form.playerEmail) { setFormError("Please enter the player's email so we can notify them."); return; }
              if (isSimulator && !loggedOrg.dob) { setFormError('Please add your date of birth in your profile before submitting — use the "Complete Profile" button above.'); return; }
              if (!consent) { setFormError(isSimulator ? 'Please confirm your consent before submitting.' : 'Please confirm player consent before submitting.'); return; }
              // Handicap changed since the last drive: ask the player to confirm it first.
              if (isSimulator && lastHcp !== null && !hcpConfirmedRef.current && Number(form.hcp) !== lastHcp) {
                setHcpConfirm({ from: lastHcp, to: Number(form.hcp) });
                return;
              }
              hcpConfirmedRef.current = false;
              // For simulator accounts, take player name, gender, and age straight from the
              // account. Handed to doSubmit directly — a setForm() here wouldn't take effect
              // until the next render, so doSubmit would still see the old, empty values.
              // (If the drive belongs to an event, keep the event's name rather than 'Simulator'.)
              // The date is always stamped as today at the moment of submission.
              const today = localToday();
              const overrides = isSimulator
                ? { player: loggedOrg.fullName, tournament: form.eventId ? form.tournament : 'Simulator', gender: loggedOrg.gender || 'male', age: calcAge(loggedOrg.dob, today), date: today }
                : { date: today };
              // Lock synchronously, before the first await, so a second tap can't slip in.
              submittingRef.current = true;
              setSubmitting(true);
              let result;
              try {
                result = await doSubmit(overrides);
              } finally {
                submittingRef.current = false;
                setSubmitting(false);
              }
              if (result && result.ok) {
                // The tracker's saved copy has now been submitted.
                if (fromGps) clearPendingDrive();
                // Ask the server to rebuild the cached leaderboard pages now instead of
                // waiting for the 10-minute timer. Fire-and-forget: a failure here must
                // never get in the way of the player seeing their rank.
                try { fetch('/api/revalidate-leaderboard', { method: 'POST' }).catch(() => {}); } catch {}
                setRankResult({ ...result, dest: destinationFor(result, form) });
              }
  };

  const submitVideo = async () => {
    if (!rankResult?.editToken) return;
    setVideoState('saving');
    setVideoMsg('');
    const r = await db.addVideo(rankResult.id, rankResult.editToken, videoUrl);
    if (r.ok) {
      setVideoState('saved');
      try { fetch('/api/revalidate-leaderboard', { method: 'POST' }).catch(() => {}); } catch {}
    } else {
      setVideoState('error');
      setVideoMsg(r.error || 'Could not save the link — please try again.');
    }
  };

  if (eventError) {
    return (
      <div style={{ padding: '80px 18px', textAlign: 'center' }}>
        <div style={{ fontFamily: SANS, fontSize: 26, color: TXT, marginBottom: 10, fontWeight: 700, letterSpacing: -0.5 }}>Event Not Found</div>
        <div style={{ fontFamily: SANS, fontSize: 13, color: MUT }}>{eventError}</div>
      </div>
    );
  }

  if (eventData && eventStatus && eventStatus !== 'active') {
    return (
      <div style={{ padding: '80px 18px', textAlign: 'center' }}>
        <div style={{ fontFamily: SANS, fontSize: 26, color: TXT, marginBottom: 10, fontWeight: 700, letterSpacing: -0.5 }}>
          {eventStatus === 'upcoming' ? 'Not Open Yet' : 'Event Ended'}
        </div>
        <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, marginBottom: 20 }}>
          {eventStatus === 'upcoming'
            ? `Entries open ${new Date(eventData.event.startAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`
            : 'This event is no longer accepting entries.'}
        </div>
        <Btn onClick={() => router.push(`/e/${router.query.event}`)}>Back to Event</Btn>
      </div>
    );
  }

  if (eventData && eventEligibility && !eventEligibility.eligible) {
    return (
      <div style={{ padding: '80px 18px', textAlign: 'center' }}>
        <div style={{ fontFamily: SANS, fontSize: 26, color: TXT, marginBottom: 10, fontWeight: 700, letterSpacing: -0.5 }}>Not Eligible</div>
        <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, marginBottom: 20 }}>{eventEligibility.reason}</div>
        <Btn onClick={() => router.push(`/e/${router.query.event}`)}>Back to Event</Btn>
      </div>
    );
  }

  const showVenue = venueOpen || !!form.venueId || !!(form.facility && form.facility.trim());

  // Rendered after Distance for simulator accounts (so the two numbers sit side
  // by side) and in its usual place for club accounts.
  const hcpField = (
    <Field label="Handicap" type="number" value={form.hcp} onChange={e=>setForm({...form,hcp:e.target.value})} placeholder="5" min="-10" max="54" required/>
  );

  return (
    <>
      <Head>
        <title>Submit A Drive | Ripping Bombs</title>
        <meta name="description" content="Submit your longest drive competition result to the Ripping Bombs global leaderboard." />
      </Head>
      <style dangerouslySetInnerHTML={{ __html: `
        @media (max-width: 560px) {
          .submit-grid { grid-template-columns: 1fr !important; }
        }
      ` }} />
      <div style={{ maxWidth:560, margin:'0 auto', padding: '40px 24px 96px' }}>
        <div style={{ fontFamily: SANS, fontSize: 28, color: TXT, marginBottom: 4, fontWeight: 700, letterSpacing: -0.5 }}>Submit a Drive</div>
        <div style={{ fontFamily:SANS, fontSize:12, color:MUT, marginBottom:22 }}>
          {isSimulator
            ? `${loggedOrg.fullName}${loggedOrg.dob ? ` · ${calcAge(loggedOrg.dob, localToday())} yrs` : ''} · Today, ${new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short' })}`
            : `${loggedOrg.courseName} · ${loggedOrg.location}`}
        </div>

        {/* Missing DOB — shown up front with a real link to fix it, rather than
            a passive note buried in the form or a surprise alert() at submit
            time. Most common right after a Google sign-up, which doesn't
            collect DOB. */}
        {isSimulator && !loggedOrg.dob && (
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.14)', padding: '16px 18px', marginBottom: 20, fontFamily: SANS, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, borderRadius: 16 }}>
            <div style={{ fontSize:12, color:TXT, lineHeight:1.6 }}>
              <span style={{ fontWeight:700 }}>Add your date of birth</span> so we can place you in the right age category before you submit.
            </div>
            <Btn onClick={()=>router.push('/dashboard?edit=1')} style={{ whiteSpace:'nowrap' }}>Complete Profile</Btn>
          </div>
        )}

        {/* Event banner — shown when arriving via an /e/[slug] "Join" link */}
        {eventData && (
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.14)', padding: '16px 18px', marginBottom: 20, fontFamily: SANS, borderRadius: 16 }}>
            <div style={{ fontSize:15, fontWeight:700, color:ORG, marginBottom:4 }}>{eventData.event.name}</div>
            <div style={{ fontSize:12, color:MUT, lineHeight:1.6 }}>
              This drive will count toward the event leaderboard, hosted by {eventData.venue?.courseName}.
            </div>
          </div>
        )}

        {/* Post-registration welcome banner */}
        {isSimulator && router.query.welcome === '1' && (
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.14)', padding: '16px 18px', marginBottom: 20, fontFamily: SANS, borderRadius: 16 }}>
            <div style={{ fontSize:15, fontWeight:700, color:ORG, marginBottom:4 }}>🎉 You're in! Submit your first bomb.</div>
            <div style={{ fontSize:12, color:MUT, lineHeight:1.6 }}>
              Fill in the details below — you'll be live on the global leaderboard the moment you submit.
            </div>
          </div>
        )}

        {/* GPS tracker banner — distance and venue name came from /track */}
        {fromGps && (
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.14)', padding: '12px 16px', marginBottom: 20, fontFamily: SANS, fontSize: 12, color: MUT, lineHeight: 1.6, borderRadius: 16 }}>
            📍 <span style={{ fontWeight:700, color:TXT }}>GPS-tracked drive</span> — distance and venue were filled in from the tracker. Check them. Your result card is attached as evidence, or add your own photo.
          </div>
        )}

        {/* Weekly limit block for simulator accounts — doesn't apply during an event; see eventAttemptsBlock instead */}
        {!eventData && isSimulator && simulatorWeeklyBlock && (
          <div style={{ background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.3)', padding: '20px 20px', marginBottom: 20, fontFamily: SANS, borderRadius: 16 }}>
            <div style={{ fontSize:14, fontWeight:700, color:'#f87171', marginBottom:6 }}>⏱ Weekly Submission Limit Reached</div>
            <div style={{ fontSize:12, color:MUT, lineHeight:1.7 }}>
              You've already submitted a drive this week (<span style={{ color:TXT, fontWeight:600 }}>{simulatorWeeklyBlock.dist} yds on {simulatorWeeklyBlock.date}</span>). Simulator accounts are limited to one submission per week. Come back next Monday!
            </div>
          </div>
        )}

        {/* Event attempt count — shown whenever the venue set a per-event cap */}
        {eventData && eventData.event.maxEntriesPerPlayer != null && (
          <div style={{ background: eventAttemptsBlock ? 'rgba(248,113,113,0.06)' : 'rgba(255,0,144,0.06)', border: `1px solid ${eventAttemptsBlock ? 'rgba(248,113,113,0.3)' : 'rgba(255,0,144,0.2)'}`, padding:'14px 18px', marginBottom:20, fontFamily:SANS, fontSize:12, color: eventAttemptsBlock ? '#f87171' : MUT, lineHeight:1.6 }}>
            {eventAttemptsBlock
              ? <>⏱ <span style={{ fontWeight:700 }}>All {eventData.event.maxEntriesPerPlayer} attempts used</span> for this event.</>
              : <>You've used <span style={{ color:TXT, fontWeight:600 }}>{eventEntryCount} of {eventData.event.maxEntriesPerPlayer}</span> attempts for this event.</>}
          </div>
        )}

        <Card>
          <div className="submit-grid" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>

            {/* Event name — locked to "Simulator" for simulator accounts.
                Hidden when the venue came from a QR code (no event involved); tournament is still saved as 'Simulator'. */}
            {isSimulator ? null : (
              <div style={{ gridColumn:'1/-1' }}>
                <Field label="Tournament / Event Name (optional)" value={form.tournament} onChange={e=>setForm({...form,tournament:e.target.value})} placeholder="e.g. Club Championship 2026 — leave blank for a casual round"/>
              </div>
            )}

            {/* Venue name — only for simulator accounts, and only for venues not registered on RB.
                Club/venue accounts don't need this: they ARE the venue, so it'd just duplicate their own org. */}
            {isSimulator && !(venueLocked && form.venueId) && !showVenue && (
              <div style={{ gridColumn:'1/-1' }}>
                <button type="button" onClick={()=>setVenueOpen(true)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: ORG, fontFamily: SANS, fontWeight: 600, fontSize: 12, borderRadius: 8 }}>
                  + Add a venue (optional)
                </button>
              </div>
            )}
            {isSimulator && !(venueLocked && form.venueId) && showVenue && (
              <div style={{ gridColumn:'1/-1' }}>
                <Field label="Venue Name (optional)" value={form.facility||''} onChange={e=>setForm({...form,facility:e.target.value})} placeholder="e.g. TopGolf Manchester, GolfZon World, The Range Dubai"/>
                <div style={{ fontFamily:SANS, fontSize:11, color:DIM, marginTop:5 }}>
                  Only needed if your venue isn't registered on Ripping Bombs. If it's listed below, tag it there instead.
                </div>
              </div>
            )}

            {/* Venue tag — simulator accounts can tag a club venue */}
            {isSimulator && ((venueLocked && form.venueId) || showVenue) && (
              <div style={{ gridColumn: '1/-1' }}>
                <label style={{ display: 'block', fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, marginBottom: 5 }}>
                  Simulator Venue <span style={{ color: DIM, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional)</span>
                </label>

                {venueLocked && form.venueId ? (
                  <>
                    <div style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid rgba(255,255,255,0.14)`, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', borderRadius: 16 }}>
                      <span style={{ fontFamily: SANS, fontSize: 14, color: TXT }}>
                        {'\u2713 '}
                        {approvedOrgs.find(o => o.id === form.venueId)?.courseName || eventData?.venue?.courseName || 'Venue'}
                        <span style={{ color: ORG, fontWeight: 600, marginLeft: 6, fontSize: 11 }}>{eventData ? '(event venue)' : '(from QR code)'}</span>
                      </span>
                      {!eventData && (
                        <button
                          type="button"
                          onClick={() => setVenueLocked(false)}
                          style={{ background: 'none', border: 'none', color: DIM, fontFamily: SANS, fontSize: 11, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
                        >
                          Change
                        </button>
                      )}
                    </div>
                    <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, marginTop: 5 }}>
                      {eventData ? 'This venue is fixed by the event you joined.' : 'This venue was selected automatically from the QR code you scanned.'}
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ position: 'relative' }}>
                      <select
                        value={form.venueId || ''}
                        onChange={e => setForm({ ...form, venueId: e.target.value || null })}
                        style={{ width: '100%', background: BG3, border: `1px solid ${BDR}`, padding: '10px 36px 10px 14px', color: form.venueId ? TXT : DIM, fontFamily: SANS, fontSize: 14, outline: 'none', appearance: 'none', boxSizing: 'border-box', borderRadius: 8 }}
                      >
                        <option value="">No venue / playing at home</option>
                        {approvedOrgs
                          .filter(o => o.accountType === 'club')
                          .sort((a, b) => a.courseName.localeCompare(b.courseName))
                          .map(o => (
                            <option key={o.id} value={o.id}>{o.courseName}{o.location ? ` — ${o.location}` : ''}</option>
                          ))
                        }
                      </select>
                      <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: DIM, fontSize: 10 }}>&#9662;</span>
                    </div>
                    <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, marginTop: 5 }}>
                      Tagging a venue adds your drive to that venue's leaderboard.
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Player name & email — pre-filled/locked for simulator accounts */}
            {isSimulator ? null : (
              <>
                <div style={{ gridColumn:'1/-1' }}>
                  <Field label="Player Name" value={form.player} onChange={e=>setForm({...form,player:e.target.value})} placeholder="Full name" required/>
                </div>
                <div style={{ gridColumn:'1/-1' }}>
                  <Field label="Player Email" type="email" value={form.playerEmail||''} onChange={e=>setForm({...form,playerEmail:e.target.value})} placeholder="player@example.com" required/>
                  <div style={{ fontFamily:SANS, fontSize:11, color:DIM, marginTop:5 }}>
                    We'll let them know their drive is live and how to claim or remove it — not shown publicly.
                  </div>
                </div>
              </>
            )}

            {/* Gender — only shown for club accounts, simulator uses gender from registration */}
            {!isSimulator && (
              <div>
                <label style={{ display: 'block', fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, marginBottom: 5 }}>Gender <span style={{ color:ORG }}>*</span></label>
                <div style={{ display:'flex', gap:8 }}>
                  {['male','female'].map(g=>(
                    <button key={g} type="button" onClick={()=>setForm({...form,gender:g})}
                      style={{ flex: 1, padding: '10px', background: form.gender===g?'transparent':BG3, border: `1px solid ${form.gender===g?ORG:BDR}`, color: form.gender===g?ORG:MUT, fontFamily: SANS, fontWeight: 600, fontSize: 12, cursor: 'pointer', textTransform: 'capitalize', borderRadius: 8 }}>
                      {g==='male'?'♂ Male':'♀ Female'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:5 }}>
                <label htmlFor="rb-dist" style={{ fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT }}>Distance ({isMetric ? 'metres' : 'yards'})</label>
                <div role="group" aria-label="Distance unit" style={{ display:'flex', border:`1px solid ${BDR}` }}>
                  {[['yds','yds'],['m','m']].map(([v,l]) => (
                    <button key={v} type="button" aria-pressed={(isMetric ? 'm' : 'yds') === v} onClick={()=>setUnit && setUnit(v)}
                      style={{ background: (isMetric ? 'm' : 'yds') === v ? ORG : 'transparent', border: 'none', color: (isMetric ? 'm' : 'yds') === v ? '#111' : MUT, fontFamily: SANS, fontWeight: 700, fontSize: 11, padding: '4px 10px', cursor: 'pointer', borderRadius: 8 }}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <input id="rb-dist" type="number" inputMode="numeric" step="1"
                value={distShown} onChange={onDistChange}
                placeholder={isMetric ? '224' : '245'}
                min={isMetric ? Math.round(MIN_YDS * M_PER_YD) : MIN_YDS}
                max={isMetric ? Math.round(MAX_YDS * M_PER_YD) : MAX_YDS}
                required
                style={{ width: '100%', background: BG3, border: `1px solid ${BDR}`, padding: '10px 14px', color: TXT, fontFamily: SANS, fontSize: 16, outline: 'none', boxSizing: 'border-box', borderRadius: 8 }}/>
            </div>
            {isSimulator && hcpField}
            {!isSimulator && (
            <div>
              <label style={{ display: 'block', fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, marginBottom: 5 }}>Date of Drive</label>
              <div style={{ background: BG3, border: `1px solid ${BDR}`, padding: '10px 14px', fontFamily: SANS, fontSize: 14, color: DIM, borderRadius: 8 }}>
                Today ({new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' })})
              </div>
            </div>
            )}
            <div style={{ gridColumn:'1/-1' }}><Field label="Club Brand & Model" value={form.club} onChange={e=>setForm({...form,club:e.target.value})} placeholder="TaylorMade Qi10 LS" required/></div>
            {!isSimulator && hcpField}
            {isSimulator ? null : (
              <Field label="Age" type="number" value={form.age} onChange={e=>setForm({...form,age:e.target.value})} placeholder="34" min="10" max="100" required/>
            )}
          </div>

          {form.dist&&Number(form.dist)>0&&(
            <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.14)', padding: '9px 14px', marginBottom: 14, fontFamily: SANS, fontSize: 12, fontWeight: 600, color: ORG, borderRadius: 16 }}>
              {tier(Number(form.dist))} — {cvt(Number(form.dist))} {unitLbl}
            </div>
          )}

          <PhotoField
            label={fromGps ? "Photo or Screenshot (required)" : isSimulator ? "Simulator Screenshot (required)" : "Photo Evidence (required)"}
            value={form.photo}
            onChange={async e=>{ const file = e.target.files[0]; if (!file) return; const [photo, photoHash] = await Promise.all([toCompressedB64(file), hashFile(file)]); setForm(f => ({ ...f, photo, photoHash, photoSource: 'upload' })); }}
            required
          />

          {/* Consent */}
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.14)', padding: '16px', marginBottom: 16, borderRadius: 16 }}>
            <label style={{ display:'flex', alignItems:'flex-start', gap:12, cursor:'pointer' }}>
              <input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} style={{ width:18, height:18, accentColor:ORG, cursor:'pointer', flexShrink:0, marginTop:2 }}/>
              <div style={{ fontFamily:SANS, fontSize:12, color:MUT, lineHeight:1.6 }}>
                {isSimulator ? (
                  <>
                    I consent to my details, drive data and proof photo being submitted to the Ripping Bombs global leaderboard, and to the photo being shown on the Ripping Bombs website.
                  </>
                ) : (
                  <>
                    <span style={{ fontWeight:700, color:TXT }}>Player Consent Confirmed</span><br/>
                    I confirm that I have notified the player named above and have their approval to submit their personal details and proof photo to the Ripping Bombs global leaderboard, and for the photo to be shown on the Ripping Bombs website.
                  </>
                )}
              </div>
            </label>
          </div>

          {formError && (
            <div style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.4)', padding: '10px 14px', marginBottom: 14, fontFamily: SANS, fontSize: 12, color: '#f87171', lineHeight: 1.5, borderRadius: 16 }}>
              {formError}
            </div>
          )}

          <Btn
            full
            onClick={handleSubmit}
            style={{ opacity:(consent && !submissionBlocked && !submitting)?1:0.5, pointerEvents: submitting ? 'none' : undefined }}
          >
            {submitting ? 'Submitting…' : 'Submit to World Registry'}
          </Btn>
        </Card>
      </div>

      {/* Handicap confirmation — shown when the handicap differs from the player's last drive */}
      {hcpConfirm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.8)', zIndex:700, display:'flex', alignItems:'center', justifyContent:'center', padding:20, backdropFilter:'blur(4px)' }}>
          <div style={{ background: BG3, border: `1px solid ${BDR}`, width: '100%', maxWidth: 420, padding: 28, textAlign: 'center', borderRadius: 8 }}>
            <div style={{ fontFamily: SANS, fontSize: 22, color: TXT, marginBottom: 12, fontWeight: 700, letterSpacing: -0.2 }}>Confirm your handicap</div>
            <p style={{ fontFamily:SANS, fontSize:14, color:MUT, lineHeight:1.6, margin:'0 0 8px' }}>
              Your handicap has changed from <strong style={{ color:TXT }}>{hcpConfirm.from}</strong> to <strong style={{ color:TXT }}>{hcpConfirm.to}</strong>.
            </p>
            <p style={{ fontFamily:SANS, fontSize:12, color:DIM, lineHeight:1.6, margin:'0 0 20px' }}>
              Handicap decides which leaderboard category you're ranked in, so please check it's correct before you submit.
            </p>
            <div style={{ display:'flex', gap:10 }}>
              <Btn full onClick={() => setHcpConfirm(null)} style={{ background:'transparent', border:`1px solid ${BDR}`, color:MUT }}>Go back</Btn>
              <Btn full onClick={() => { hcpConfirmedRef.current = true; setHcpConfirm(null); handleSubmit(); }}>Confirm &amp; submit</Btn>
            </div>
          </div>
        </div>
      )}

      {/* Rank reveal — shown immediately after a successful submission */}
      {rankResult && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.8)', zIndex:700, display:'flex', alignItems:'center', justifyContent:'center', padding:20, backdropFilter:'blur(4px)' }}>
          <div style={{ background: BG3, border: `1px solid ${BDR}`, width: '100%', maxWidth: 440, padding: 30, textAlign: 'center', borderRadius: 8 }}>
            <div style={{ fontFamily: SANS, fontSize: 24, color: TXT, marginBottom: 10, fontWeight: 700, letterSpacing: -0.5 }}>
              🔥 You're Live!
            </div>
            <div style={{ fontFamily:SANS, fontSize:13, color:MUT, lineHeight:1.7, marginBottom:8 }}>
              Your drive just hit the global leaderboard.
            </div>
            {rankResult.rank > 0 && (
              <>
                <div style={{ fontFamily: SANS, fontSize: 42, color: ORG, margin: '14px 0 6px', fontWeight: 800, letterSpacing: -1.5 }}>
                  #{rankResult.rank}
                </div>
                <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, marginBottom: 16 }}>
                  of {rankResult.total} in {rankResult.view.label} Longest Drive
                </div>
              </>
            )}
            {rankResult.editToken && (
              <div style={{ margin:'4px 0 16px', textAlign:'left' }}>
                {videoState === 'saved' ? (
                  <div style={{ fontFamily:SANS, fontSize:12, color:ORG, textAlign:'center', lineHeight:1.6 }}>
                    ▶ Video added. Your drive now shows the Video badge.
                  </div>
                ) : !videoOpen ? (
                  <button
                    type="button"
                    onClick={() => setVideoOpen(true)}
                    style={{ width:'100%', background:'transparent', border:`1px dashed ${BDR}`, color:MUT, fontFamily:SANS, fontSize:12, padding:'10px 12px', cursor:'pointer' }}
                  >
                    🎥 Have a video of this drive? Add the link for a Video badge
                  </button>
                ) : (
                  <div>
                    <div style={{ fontFamily:SANS, fontSize:12, color:MUT, lineHeight:1.6, marginBottom:8 }}>
                      Post it publicly (Instagram, TikTok, YouTube, X or Facebook) and tag <span style={{ color:TXT, fontWeight:600 }}>@rippingbombs</span>, then paste the link:
                    </div>
                    <input
                      type="url"
                      inputMode="url"
                      autoFocus
                      value={videoUrl}
                      onChange={e => { setVideoUrl(e.target.value); if (videoState === 'error') setVideoState('idle'); }}
                      placeholder="https://…"
                      style={{ width:'100%', boxSizing:'border-box', background:'transparent', border:`1px solid ${BDR}`, color:TXT, fontFamily:SANS, fontSize:14, padding:'10px 12px', marginBottom:8 }}
                    />
                    {videoState === 'error' && (
                      <div style={{ fontFamily:SANS, fontSize:12, color:'#ff6b6b', marginBottom:8 }}>{videoMsg}</div>
                    )}
                    <button
                      type="button"
                      onClick={submitVideo}
                      disabled={videoState === 'saving' || !videoUrl.trim()}
                      style={{ width: '100%', background: 'transparent', border: '1px solid rgba(255,255,255,0.14)', color: ORG, fontFamily: SANS, fontSize: 13, fontWeight: 600, padding: '10px 12px', cursor: (videoState === 'saving' || !videoUrl.trim()) ? 'default' : 'pointer', opacity: (videoState === 'saving' || !videoUrl.trim()) ? .5 : 1, borderRadius: 999 }}
                    >
                      {videoState === 'saving' ? 'Saving…' : 'Save video link'}
                    </button>
                  </div>
                )}
              </div>
            )}
            {(() => {
              const needsProfilePrompt = isSimulator && loggedOrg.profileConsent === undefined;
              const dest = rankResult.dest;
              return (
                <>
                  {dest && !needsProfilePrompt && !videoOpen && (
                    <div style={{ fontFamily:SANS, fontSize:12, color:DIM, marginBottom:16 }}>
                      Taking you to the {dest.label} in {redirectIn}…
                    </div>
                  )}
                  <Btn
                    full
                    onClick={() => {
                      const d = rankResult.dest;
                      setRankResult(null);
                      if (needsProfilePrompt) {
                        setPendingDest(d);
                        setShowProfilePrompt(true);
                      } else if (d) {
                        router.push(d.path);
                      }
                    }}
                  >
                    {needsProfilePrompt ? 'Continue' : 'See it now'}
                  </Btn>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Post-submission profile consent prompt — framed as a reward, not a gate */}
      {showProfilePrompt && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.8)', zIndex:700, display:'flex', alignItems:'center', justifyContent:'center', padding:20, backdropFilter:'blur(4px)' }}>
          <div style={{ background: BG3, border: `1px solid ${BDR}`, width: '100%', maxWidth: 440, padding: 30, borderRadius: 8 }}>
            <div style={{ fontFamily: SANS, fontSize: 22, color: TXT, marginBottom: 10, fontWeight: 700, letterSpacing: -0.2 }}>
              🎉 Nice drive!
            </div>
            <div style={{ fontFamily:SANS, fontSize:13, color:MUT, lineHeight:1.7, marginBottom:20 }}>
              Want a shareable public profile page at{' '}
              <span style={{ color:ORG, fontWeight:600 }}>rippingbombs.com/profile/{nameToSlug(loggedOrg.fullName)}</span>{' '}
              showing your stats and submitted drives? It's a great way to track your progress and show off your best results.
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
              <Btn full onClick={async () => { await updateProfileConsent(loggedOrg.id, false); setShowProfilePrompt(false); if (pendingDest) { router.push(pendingDest.path); setPendingDest(null); } }} style={{ background:'transparent', border:`1px solid ${BDR}`, color:MUT }}>
                Not Now
              </Btn>
              <Btn full onClick={async () => { await updateProfileConsent(loggedOrg.id, true); setShowProfilePrompt(false); if (pendingDest) { router.push(pendingDest.path); setPendingDest(null); } }}>
                Yes, Create It
              </Btn>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

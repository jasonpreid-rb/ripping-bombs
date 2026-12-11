import Head from 'next/head';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/router';
import { ORG, MUT, TXT, BG2, BG3, BDR, DIM, SANS, DISP } from '../../lib/constants';
import { fmtDate, tier, toSlug } from '../../lib/constants';
import { supabase } from '../../lib/supabaseClient';
import { BadgePill, countryFlag, Overlay } from '../../components/UI';
import ShareModal from '../../components/ShareModal';

export async function getStaticPaths() {
  return { paths: [], fallback: 'blocking' };
}

export async function getStaticProps({ params }) {
  const { data: entry, error: entryErr } = await supabase
    .from('entries')
    .select('id, orgId, player, dist, club, hcp, age, date, tournament, gender, is_simulator, evidence_required')
    .eq('id', params.id)
    .single();

  if (entryErr || !entry) return { notFound: true };

  const { data: org } = await supabase
    .from('clubs')
    .select('id, courseName, location, country, badge, accountType')
    .eq('id', entry.orgId)
    .single();

  return { props: { staticEntry: entry, staticOrg: org || null }, revalidate: 3600 };
}

export default function DrivePage({ staticEntry, staticOrg, entries, orgs, cvt, unitLbl }) {
  const router = useRouter();
  const { id } = router.query;
  const [shareOpen, setShareOpen] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [photoOpen, setPhotoOpen] = useState(false); // full-size lightbox

  const entry = entries?.find(e => e.id === id) || staticEntry;
  const org = orgs?.find(o => o.id === entry?.orgId) || staticOrg;

  useEffect(() => {
    setPhoto(null);
    setPhotoOpen(false);
    if (!entry?.id) return;

    let cancelled = false;
    supabase
      .from('entries')
      .select('photo')
      .eq('id', entry.id)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data?.photo) setPhoto(data.photo);
      });

    return () => { cancelled = true; };
  }, [entry?.id]);

  useEffect(() => {
    if (!photoOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') setPhotoOpen(false); };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [photoOpen]);

  if (!entry) return (
    <div style={{ padding:'80px 18px', textAlign:'center' }}>
      <h1 style={{ fontFamily:DISP, fontSize:28, color:TXT, marginBottom:12, fontWeight:400 }}>Drive Not Found</h1>
      <button onClick={()=>router.back()} style={{ background:'transparent', border:`1px solid ${ORG}`, color:ORG, fontFamily:SANS, fontWeight:700, fontSize:12, padding:'11px 24px', cursor:'pointer' }}>← Back</button>
    </div>
  );

  const flagged = !!entry.evidence_required;
  const distDisplay = cvt ? cvt(entry.dist) : entry.dist;
  const unit = unitLbl || 'yds';

  return (
    <>
      <Head>
        <title>{`${entry.player} — ${distDisplay} ${unit} | Ripping Bombs`}</title>
        {flagged && <meta name="robots" content="noindex" />}
        <meta name="description" content={`${entry.player} hit ${distDisplay} ${unit} at ${org?.courseName||'a course'} on ${fmtDate(entry.date)}. Verified competition drive on Ripping Bombs.`}/>
        <meta property="og:title" content={`${entry.player} — ${distDisplay} ${unit} | Ripping Bombs`}/>
        <meta property="og:description" content={`${entry.player} hit ${distDisplay} ${unit} at ${org?.courseName||'a course'}. Verified competition drive.`}/>
        <meta property="og:url" content={`https://www.rippingbombs.com/drive/${entry.id}`}/>
      </Head>

      <div style={{ padding:'28px 18px 80px', maxWidth:680, margin:'0 auto' }}>
        <button onClick={()=>router.back()} style={{ background:'none', border:'none', color:ORG, fontFamily:SANS, fontWeight:600, fontSize:13, cursor:'pointer', padding:'0 0 22px', display:'flex', alignItems:'center', gap:6 }}>
          ← Back
        </button>

        <div style={{ background:BG2, border:'1px solid rgba(255,0,144,0.25)', padding:'32px 28px', marginBottom:20, position:'relative', overflow:'hidden' }}>
          <div style={{ position:'absolute', top:0, right:0, width:200, height:200, background:'rgba(255,0,144,0.03)', borderRadius:'0 0 0 200px' }}/>
          {flagged
            ? <div style={{ display:'inline-block', border:`1px solid ${ORG}`, color:ORG, fontFamily:SANS, fontSize:11, fontWeight:700, letterSpacing:1, textTransform:'uppercase', padding:'4px 10px', marginBottom:12 }}>More evidence required</div>
            : <div style={{ fontFamily:SANS, fontSize:10, fontWeight:700, letterSpacing:3, color:ORG, textTransform:'uppercase', marginBottom:12 }}>Verified Competition Drive</div>}
          <h1 style={{ fontFamily:DISP, fontSize:'clamp(28px,6vw,42px)', color:TXT, letterSpacing:.5, lineHeight:1.1, marginBottom:6, fontWeight:400 }}>
            {entry.player}
            {org?.country && countryFlag(org.country)}
          </h1>
          <div style={{ fontFamily:SANS, fontSize:13, color:MUT, marginBottom:24 }}>
            {org?.courseName}{entry.tournament?` · ${entry.tournament}`:''} · {fmtDate(entry.date)}
          </div>

          <div style={{ display:'flex', alignItems:'baseline', gap:10, marginBottom:8 }}>
            <span style={{ fontFamily:DISP, fontSize:'clamp(64px,12vw,96px)', color:ORG, letterSpacing:2, lineHeight:1 }}>{distDisplay}</span>
            <span style={{ fontFamily:SANS, fontSize:18, color:MUT }}>{unit}</span>
          </div>
          <div style={{ fontFamily:SANS, fontSize:13, fontWeight:600, color:ORG, marginBottom:24 }}>{tier(entry.dist)}</div>

          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))', gap:10, marginBottom:20 }}>
            {[['Club',entry.club],['Handicap',entry.hcp],['Age',`${entry.age} yrs`],['Gender',entry.gender==='female'?'♀ Female':'♂ Male'],['Event',entry.tournament||'—'],['Course',org?.courseName||'—'],['Location',org?.location||'—'],['Date',fmtDate(entry.date)]].map(([k,v])=>(
              <div key={k} style={{ background:BG3, padding:'10px 14px' }}>
                <div style={{ fontFamily:SANS, fontSize:9, fontWeight:700, color:DIM, letterSpacing:1.2, marginBottom:3, textTransform:'uppercase' }}>{k}</div>
                <div style={{ fontFamily:SANS, fontSize:13, fontWeight:600, color:TXT }}>{String(v)}</div>
              </div>
            ))}
          </div>

          {org?.badge && <div style={{ marginBottom:16 }}><BadgePill badge={org.badge}/></div>}
          {photo && (
            <button type="button" onClick={()=>setPhotoOpen(true)} aria-label="View full photo"
              style={{ position:'relative', display:'block', width:'100%', padding:0, border:'none', background:'none', cursor:'zoom-in', marginBottom:16 }}>
              <img src={photo} alt="Drive evidence" style={{ width:'100%', maxHeight:240, objectFit:'cover', display:'block' }}/>
              <span style={{ position:'absolute', right:8, bottom:8, background:'rgba(0,0,0,0.7)', color:'#fff', fontFamily:SANS, fontSize:11, fontWeight:700, letterSpacing:.5, padding:'5px 10px' }}>⤢ VIEW FULL PHOTO</span>
            </button>
          )}

          {!flagged && <button onClick={()=>setShareOpen(true)}
            style={{ background:`linear-gradient(135deg,#FF0090,#ff66c4)`, border:'none', color:'#fff', fontFamily:SANS, fontWeight:700, fontSize:13, padding:'14px 24px', cursor:'pointer', letterSpacing:.5, width:'100%' }}>
            ↗ SHARE THIS DRIVE
          </button>}
        </div>

        {org && (
          <div style={{ background:BG2, border:`1px solid ${BDR}`, padding:'16px 20px', marginBottom:20, display:'flex', justifyContent:'space-between', alignItems:'center', cursor:'pointer' }}
            onClick={()=>router.push(`/clubs/${toSlug(org.courseName)}`)}>
            <div>
              <div style={{ fontFamily:SANS, fontWeight:700, fontSize:14, color:TXT }}>{org.courseName}</div>
              <div style={{ fontFamily:SANS, fontSize:12, color:MUT, marginTop:2 }}>{org.location} — View all drives from this club</div>
            </div>
            <span style={{ color:ORG, fontSize:18 }}>›</span>
          </div>
        )}

        <div style={{ background:'#0e0e0e', border:'1px solid rgba(255,0,144,0.2)', padding:'24px 20px', textAlign:'center' }}>
          <div style={{ fontFamily:DISP, fontSize:22, color:'#fff', letterSpacing:1, marginBottom:8 }}>GOT A BIG HITTER AT YOUR CLUB?</div>
          <div style={{ fontFamily:SANS, fontSize:13, color:'rgba(255,255,255,0.5)', marginBottom:16 }}>Register free and submit your competition results to the global leaderboard.</div>
          <button onClick={()=>router.push('/register')} style={{ background:'transparent', border:`1px solid ${ORG}`, color:ORG, fontFamily:SANS, fontWeight:700, fontSize:12, padding:'11px 24px', cursor:'pointer', letterSpacing:.5 }}>
            REGISTER YOUR CLUB FREE →
          </button>
        </div>
      </div>

      {photoOpen && photo && (
        <div role="dialog" aria-modal="true" aria-label="Drive evidence photo" onClick={()=>setPhotoOpen(false)}
          style={{ position:'fixed', inset:0, zIndex:1000, background:'rgba(0,0,0,0.92)', display:'flex', alignItems:'center', justifyContent:'center', padding:16, cursor:'zoom-out' }}>
          <button type="button" onClick={()=>setPhotoOpen(false)} aria-label="Close photo"
            style={{ position:'absolute', top:14, right:14, width:40, height:40, borderRadius:'50%', background:'rgba(255,255,255,0.12)', border:'1px solid rgba(255,255,255,0.25)', color:'#fff', fontSize:18, cursor:'pointer', lineHeight:1 }}>✕</button>
          <img src={photo} alt="Drive evidence (full size)" style={{ maxWidth:'100%', maxHeight:'100%', objectFit:'contain', display:'block' }}/>
        </div>
      )}

      {shareOpen && <ShareModal entry={{ ...entry, photo }} org={org} cvt={cvt||(d=>d)} unitLbl={unit} onClose={()=>setShareOpen(false)}/>}
    </>
  );
}

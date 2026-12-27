import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { SeoPage } from '../components/SeoPageLayout'
import BombSquadLabel from '../components/BombSquadLabel'
import { ORG, MUT, TXT, BG2, BG3, BDR, DIM, SANS, WRAP } from '../lib/constants'
import {
  CHAMPIONSHIP_LIVE, SEASON_YEAR, DIST_UNIT, CHAMPIONSHIP_CATEGORIES, POINTS_TABLE, POINTS_FLOOR,
  buildChampionships, currentChampionshipIndex, weekOf, WEEKS_PER_CHAMPIONSHIP,
} from '../lib/championship'

// "@jason", "jason", "instagram.com/jason/" -> "@jason". Anything that doesn't
// look like a handle returns '' so nothing is shown under the name.
function igHandle(v) {
  let s = String(v || '').trim()
  if (!s) return ''
  s = s.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^(www\.)?instagram\.com\//i, '')
  s = s.split(/[/?#]/)[0].replace(/^@+/, '').trim()
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? '@' + s : ''
}

const fmtDate = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const fmtShort = ts => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function Flag({ code }) {
  if (!code) return <div style={{ width: 28, height: 19, background: BG3, border: `1px solid ${BDR}`, borderRadius: 8 }} />
  return <img src={`https://flagcdn.com/w40/${code}.png`} width={28} height={19} alt={code.toUpperCase()} style={{ display: 'block', objectFit: 'cover' }} />
}

// F1-style: "Sabrina SMITH"
function DriverName({ name, size = 16 }) {
  const parts = String(name || '').trim().split(/\s+/)
  const last = parts.length > 1 ? parts.pop() : null
  return (
    <span style={{ fontFamily: SANS, fontSize: size, color: TXT, letterSpacing: .3 }}>
      {parts.join(' ')}{last && <> <b style={{ textTransform: 'uppercase', fontWeight: 800 }}>{last}</b></>}
    </span>
  )
}

const posColor = p => (p == null ? DIM : p === 1 ? ORG : p <= 3 ? TXT : DIM)

const WEEKS = Array.from({ length: WEEKS_PER_CHAMPIONSHIP }, (_, i) => i + 1)

const CARD_CLIP = 'polygon(0 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%)'

// Top-3 podium: 2nd | 1st | 3rd, winner tallest in the middle
const PODIUM_SLOTS = [
  { pos: 2, h: 58, accent: '#c0c7d0', nameSize: 15, ptsSize: 30 },
  { pos: 1, h: 88, accent: ORG,       nameSize: 18, ptsSize: 40 },
  { pos: 3, h: 42, accent: '#cd7f32', nameSize: 15, ptsSize: 30 },
]

function Podium({ rows, handleOf, onOpen }) {
  if (!rows || rows.length === 0) return null
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.12fr 1fr', gap: 8, alignItems: 'end', marginBottom: 22 }}>
      {PODIUM_SLOTS.map(slot => {
        const r = rows.find(x => x.position === slot.pos)
        if (!r) return <div key={slot.pos} />
        const first = slot.pos === 1
        const handle = handleOf(r)
        return (
          <button
            key={r.key}
            className="rb-pod"
            onClick={() => onOpen(r.key)}
            style={{
              animationDelay: `${(3 - slot.pos) * 120}ms`,
              display: 'flex', flexDirection: 'column', alignItems: 'stretch', padding: 0, border: 'none',
              background: 'transparent', cursor: 'pointer', textAlign: 'center', minWidth: 0,
              filter: first ? 'drop-shadow(0 0 22px rgba(255,0,144,0.35))' : 'none',
            }}
          >
            <div style={{
              padding: first ? '18px 8px 14px' : '14px 8px 12px',
              background: `linear-gradient(180deg, ${BG3} 0%, ${BG2} 100%)`,
              borderTop: `3px solid ${slot.accent}`,
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, minWidth: 0,
            }}>
              <Flag code={r.country} />
              <div style={{ lineHeight: 1.15, wordBreak: 'break-word', maxWidth: '100%' }}>
                <DriverName name={r.player} size={slot.nameSize} />
              </div>
              {handle && (
                <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{handle}</div>
              )}
              <div>
                <div style={{ fontFamily: SANS, fontSize: slot.ptsSize, lineHeight: 1, color: first ? ORG : TXT, fontWeight: 700, letterSpacing: -0.2 }}>{r.points}</div>
                <div style={{ fontFamily: SANS, fontSize: 13, color: DIM, marginTop: 2 }}>pts</div>
              </div>
            </div>
            <div style={{
              height: slot.h, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: first ? `linear-gradient(135deg, ${ORG} 0%, #ff4db8 100%)` : `linear-gradient(180deg, ${BG3} 0%, ${BG2} 100%)`,
              borderTop: `3px solid ${slot.accent}`,
            }}>
              <span style={{ fontFamily: SANS, fontSize: first ? 54 : 40, lineHeight: 1, color: first ? '#000' : slot.accent, fontWeight: 700, letterSpacing: -0.2 }}>{slot.pos}</span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

export default function Standings2027Page({ loggedOrg }) {
  const router = useRouter()
  const preview = router.isReady && router.query.preview === '1'
  const allowed = CHAMPIONSHIP_LIVE || preview
  // In preview the page runs on the CURRENT year so it uses today's real entries.
  // Add &year=2027 to see the actual 2027 calendar (empty until launch).
  const year = preview ? (Number(router.query.year) || new Date().getFullYear()) : SEASON_YEAR
  const champs = useMemo(() => buildChampionships(year), [year])

  const [loaded, setLoaded] = useState({})   // results from /api/championship/standings, by year-championship
  const [error, setError] = useState('')
  const [tIndex, setTIndex] = useState(null)
  const [cat, setCat] = useState('men')
  const [now, setNow] = useState(null)
  const selectedKey = router.isReady && router.query.p ? String(router.query.p) : null

  useEffect(() => { setNow(Date.now()) }, [])

  // Standings are calculated (or read from the archive) on the server.
  useEffect(() => {
    if (!router.isReady || !allowed) return
    if (!tIndex) { setTIndex(currentChampionshipIndex(champs)); return }
    let live = true
    setError('')
    fetch(`/api/championship/standings?year=${year}&index=${tIndex}`)
      .then(r => { if (!r.ok) throw new Error('Could not load standings'); return r.json() })
      .then(d => { if (live) setLoaded(all => ({ ...all, [`${year}-${tIndex}`]: d })) })
      .catch(err => { if (live) setError(err.message) })
    return () => { live = false }
  }, [router.isReady, allowed, year, tIndex, champs])

  const data = loaded[`${year}-${tIndex}`] || null
  const byCat = data ? data.standings : {}
  const rows = byCat[cat] || []
  const scorers = useMemo(() => rows.filter(r => !r.zero), [rows])
  const firstZero = rows.findIndex(r => r.zero)

  // Player's social handle (from their account), or '' if none
  const handleOf = r => igHandle(data?.handles[r.orgId])

  const selected = selectedKey ? rows.find(r => r.key === selectedKey) : null
  const tour = champs.find(t => t.index === tIndex)

  // The week in progress (null unless the championship on screen is live)
  const currentWeek = now != null && tour && now >= tour.start && now <= tour.end ? weekOf(now, tour) : null

  // Bring the current week into view when the table first shows or the selection changes
  const scrollRef = useRef(null)
  const currentHeadRef = useRef(null)
  const hasData = !!data
  useEffect(() => {
    const box = scrollRef.current
    if (!box) return
    const head = currentHeadRef.current
    box.scrollLeft = head ? Math.max(0, head.offsetLeft + head.offsetWidth - box.clientWidth) : 0
  }, [hasData, tIndex, cat, currentWeek, selectedKey])

  // The signed-in player's row (simulator accounts only: a venue account covers many players)
  const meId = loggedOrg?.accountType === 'simulator' ? String(loggedOrg.id) : null
  const isMe = r => meId != null && String(r.orgId) === meId
  const myRow = rows.find(isMe)
  const above = myRow ? rows[rows.indexOf(myRow) - 1] : null

  const openPlayer = key => router.push({ pathname: router.pathname, query: { ...router.query, p: key } }, undefined, { shallow: true })
  const closePlayer = () => { const q = { ...router.query }; delete q.p; router.push({ pathname: router.pathname, query: q }, undefined, { shallow: true }) }

  const pill = active => ({fontFamily:SANS,fontSize:13,fontWeight:600,cursor:'pointer',padding:'9px 14px',background:active ? ORG : 'transparent',color:active ? '#000' : MUT,border:`1px solid ${active ? ORG : BDR}`,borderRadius:8})

  const champStatus = t => {
    if (now == null) return null
    if (now >= t.start && now <= t.end) return 'live'
    return now > t.end ? 'done' : 'soon'
  }

  const sectionLabel = {fontFamily:SANS,fontSize:13,fontWeight:600,color:DIM,marginBottom:8}

  return (
    <SeoPage title="2027 Championship Standings | Ripping Bombs" description="Ripping Bombs 2027 Golf Simulator League standings.">
      <Head><meta name="robots" content="noindex,nofollow" /></Head>
      <style>{`
        @keyframes rbPulse { 0%,100% { opacity: 1; transform: scale(1) } 50% { opacity: .35; transform: scale(.75) } }
        .rb-champ { transition: transform .15s ease, filter .15s ease; }
        .rb-champ:hover { transform: translateY(-2px); filter: brightness(1.15); }
        .rb-chip { transition: transform .12s ease, box-shadow .15s ease, border-color .15s ease; }
        .rb-chip:hover { transform: translateY(-1px); border-color: ${ORG} !important; }
        .rb-pod { transition: transform .15s ease; }
        .rb-pod:hover { transform: translateY(-3px); }
        @keyframes rbIn { from { opacity: 0; transform: translateY(10px) } }
        .rb-row { animation: rbIn .35s ease-out backwards; }
        .rb-pod { animation: rbIn .5s ease-out backwards; }
        @media (prefers-reduced-motion: reduce) { .rb-row, .rb-pod { animation: none; } }
        .rb-table { overflow-x: auto; position: relative; }
        .rb-line { display: flex; align-items: stretch; min-width: 100%; width: max-content; position: relative; }
        .rb-fix { position: sticky; left: 0; z-index: 2; display: flex; flex-shrink: 0; align-items: center; border-right: 1px solid ${BDR}; }
        .rb-pos { width: 48px; padding-left: 12px; }
        .rb-flag { width: 40px; }
        .rb-name { width: 210px; padding: 10px; min-width: 0; overflow-wrap: anywhere; }
        .rb-total { width: 68px; padding-right: 12px; text-align: right; }
        .rb-wk { flex: 1 0 46px; display: flex; align-items: center; justify-content: center; font-family: ${SANS}; font-size: 13px; font-variant-numeric: tabular-nums; }
        @media (max-width: 640px) {
          .rb-pos { width: 36px; padding-left: 8px; }
          .rb-flag { display: none; }
          .rb-name { width: 124px; padding: 8px 6px; }
          .rb-total { width: 56px; padding-right: 8px; }
          .rb-wk { flex-basis: 42px; }
        }
      `}</style>
      <div style={selected ? { maxWidth: 760, margin: '0 auto', padding: '40px 0 80px' } : { ...WRAP, paddingTop: 40, paddingBottom: 80 }}>

        {router.isReady && !allowed && (
          <div style={{ textAlign: 'center', padding: '80px 20px' }}>
            <div style={{ fontFamily: SANS, fontSize: 36, color: TXT, fontWeight: 700, letterSpacing: -0.5 }}>STANDINGS OPEN January 2027</div>
            <div style={{ fontFamily: SANS, fontSize: 14, color: MUT, marginTop: 12 }}>The 2027 Golf Simulator League launches January 1.</div>
          </div>
        )}

        {allowed && (
          <>
            {!CHAMPIONSHIP_LIVE && (
              <div style={{ fontFamily: SANS, fontSize: 11, color: ORG, border: '1px solid rgba(255,255,255,0.14)', padding: '8px 12px', marginBottom: 20 }}>
                PREVIEW — not public, not linked in navigation. Using {year} entries.
              </div>
            )}

            {!selected && (
              <>
                <div style={{ fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, marginBottom: 10 }}>{year} Golf Simulator League · 4 Championships</div>
                <div style={{ fontFamily: SANS, fontSize: 'clamp(32px,6vw,48px)', color: TXT, lineHeight: 1, marginBottom: 28, fontWeight: 700, letterSpacing: -0.5 }}>Championship standings</div>

                {/* Championships: angled race cards */}
                <div style={sectionLabel}>Championship</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 26 }}>
                  {champs.map(t => {
                    const active = tIndex === t.index
                    const status = champStatus(t)
                    return (
                      <button
                        key={t.index}
                        className="rb-champ"
                        onClick={() => setTIndex(t.index)}
                        style={{
                          position: 'relative', textAlign: 'left', cursor: 'pointer', border: 'none',
                          padding: '14px 16px 18px', clipPath: CARD_CLIP,
                          background: active
                            ? `linear-gradient(135deg, ${ORG} 0%, #ff4db8 100%)`
                            : `linear-gradient(180deg, ${BG3} 0%, ${BG2} 100%)`,
                          color: active ? '#000' : TXT,
                          boxShadow: active ? `0 0 28px rgba(255,0,144,0.35)` : 'none',
                        }}
                      >
                        <span style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: active ? '#000' : BDR }} />
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                          <span style={{ fontFamily: SANS, fontSize: 13, fontWeight: 800, opacity: active ? .75 : 1, color: active ? '#000' : DIM }}>
                            Champ {t.index}
                          </span>
                          {status && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: SANS, fontSize: 13, fontWeight: 800, color: active ? '#000' : status === 'live' ? ORG : DIM }}>
                              {status === 'live' && <span style={{ width: 6, height: 6, borderRadius: '50%', background: active ? '#000' : ORG, animation: 'rbPulse 1.4s ease-in-out infinite' }} />}
                              {status === 'live' ? 'Live' : status === 'done' ? 'Done' : 'Soon'}
                            </span>
                          )}
                        </div>
                        <div style={{ fontFamily: SANS, fontSize: 26, lineHeight: 1, fontWeight: 700, letterSpacing: -0.5 }}>{t.months.replace(/ – /g, '–')}</div>
                      </button>
                    )
                  })}
                </div>

                {/* Categories: rounded chips with count bubbles */}
                <div style={sectionLabel}>Category</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 22 }}>
                  {CHAMPIONSHIP_CATEGORIES.map(c => {
                    const active = cat === c.id
                    const count = data ? (byCat[c.id] || []).length : null
                    const empty = count === 0
                    return (
                      <button
                        key={c.id}
                        className="rb-chip"
                        onClick={() => setCat(c.id)}
                        style={{display:'inline-flex',alignItems:'center',gap:10,cursor:'pointer',fontFamily:SANS,fontSize:13,fontWeight:600,padding:'6px 6px 6px 16px',borderRadius:999,background:active ? ORG : 'rgba(255,255,255,0.03)',color:active ? '#000' : empty ? DIM : TXT,border:`1px solid ${active ? ORG : BDR}`,opacity:empty && !active ? .55 : 1,boxShadow:active ? '0 0 18px rgba(255,0,144,0.4)' : 'none'}}
                      >
                        <span><BombSquadLabel text={c.label} dark={active} /></span>
                        {count != null && (
                          <span style={{
                            minWidth: 24, height: 24, padding: '0 7px', borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 11, fontWeight: 800,
                            background: active ? '#000' : empty ? 'transparent' : 'rgba(255,0,144,0.18)',
                            color: active ? ORG : empty ? DIM : ORG,
                            border: empty && !active ? `1px solid ${BDR}` : 'none',
                          }}>{count}</span>
                        )}
                      </button>
                    )
                  })}
                </div>

                {tour && <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginBottom: 16 }}>{tour.name} · {fmtDate(tour.start)} – {fmtDate(tour.end)} · points reset every championship{data?.frozenAt && ` · Final results, archived ${fmtDate(Date.parse(data.frozenAt))}`}</div>}

                {error && <div style={{ fontFamily: SANS, fontSize: 13, color: ORG }}>{error}</div>}
                {!data && !error && <div style={{ fontFamily: SANS, fontSize: 13, color: DIM }}>Loading…</div>}

                {/* Podium: top 3 */}
                {/* Podium is only revealed once the championship has finished */}
                {data && scorers.length > 0 && tour && champStatus(tour) === 'done' && <Podium rows={scorers} handleOf={handleOf} onOpen={openPlayer} />}
                {data && tour && champStatus(tour) === 'live' && (
                  <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginBottom: 16 }}>The podium is revealed when {tour.name} ends on {fmtDate(tour.end)}.</div>
                )}

                {data && myRow && (
                  <button onClick={() => openPlayer(myRow.key)} style={{ display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer', fontFamily: SANS, fontSize: 14, color: TXT, background: 'rgba(255,0,144,0.12)', border: `1px solid ${ORG}`, borderRadius: 8, padding: '12px 14px', marginBottom: 10 }}>
                    {myRow.zero
                      ? <b>You’re not on the board yet. Submit this week’s drive.</b>
                      : <><b>You’re P{myRow.position} with {myRow.points} pts.</b>{above && (above.points > myRow.points ? ` ${above.points - myRow.points} pts behind P${above.position}.` : ` Level on points with P${above.position}.`)}</>}
                  </button>
                )}

                {data && (
                  <div style={{ border: `1px solid ${BDR}` }}>
                    <div className="rb-table" ref={scrollRef}>
                      <div className="rb-line" style={{ background: BG3, borderBottom: `2px solid ${BDR}`, fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT }}>
                        <div className="rb-fix" style={{ background: BG3, borderLeft: '3px solid transparent' }}>
                          <div className="rb-pos">Pos</div>
                          <div className="rb-flag" />
                          <div className="rb-name">Player</div>
                          <div className="rb-total">Total</div>
                        </div>
                        {WEEKS.map(w => (
                          <div key={w} ref={w === currentWeek ? currentHeadRef : null} className="rb-wk"
                            style={w === currentWeek ? { background: ORG, color: '#000', fontWeight: 800 } : undefined}>
                            W{w}
                          </div>
                        ))}
                      </div>
                      {rows.length === 0 && <div style={{ padding: 24, fontFamily: SANS, fontSize: 13, color: DIM }}>No qualifying drives in this championship and category yet.</div>}
                      {rows.map((r, i) => {
                        const handle = handleOf(r)
                        const byWeek = Object.fromEntries((r.weeks || []).map(w => [w.week, w]))
                        const leader = !r.zero && r.position === 1
                        return (
                          <Fragment key={`${tIndex}-${cat}-${r.key}`}>
                          {i === firstZero && (
                            <div style={{ padding: '9px 14px', fontFamily: SANS, fontSize: 12, fontWeight: 600, color: DIM, background: BG2, borderTop: i > 0 ? `1px solid ${BDR}` : 'none', borderBottom: `1px solid ${BDR}` }}>
                              <span style={{ position: 'sticky', left: 14 }}>Registered · no points yet</span>
                            </div>
                          )}
                          <div className="rb-row rb-line" onClick={() => openPlayer(r.key)} style={{
                            animationDelay: `${Math.min(i, 12) * 40}ms`, cursor: 'pointer',
                            borderBottom: i < rows.length - 1 ? `1px solid ${BDR}` : 'none',
                          }}>
                            {/* Pinned: needs a solid background so weeks scroll underneath */}
                            <div className="rb-fix" style={{
                              background: isMe(r) ? `linear-gradient(rgba(255,0,144,0.2), rgba(255,0,144,0.2)), ${BG2}` : leader ? `linear-gradient(rgba(255,0,144,0.08), rgba(255,0,144,0.08)), ${BG2}` : BG2,
                              borderLeft: `3px solid ${isMe(r) ? ORG : r.zero ? 'transparent' : r.position === 1 ? ORG : r.position <= 3 ? MUT : 'transparent'}`,
                            }}>
                              <div className="rb-pos" style={{ fontFamily: SANS, fontSize: 20, color: posColor(r.position), fontWeight: 700 }}>{r.zero ? '–' : r.position}</div>
                              <div className="rb-flag"><Flag code={r.country} /></div>
                              <div className="rb-name">
                                <DriverName name={r.player} size={15} />
                                {isMe(r) && <span style={{marginLeft:6,fontSize:9,fontWeight:800,letterSpacing:1,background:ORG,color:'#000',borderRadius:4,padding:'2px 5px',verticalAlign:'middle'}}>YOU</span>}
                                {handle && <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{handle}</div>}
                              </div>
                              <div className="rb-total" style={{ fontFamily: SANS, fontSize: 22, color: r.zero ? DIM : leader ? ORG : TXT, fontWeight: 700, letterSpacing: -0.5 }}>{r.points}</div>
                            </div>
                            {WEEKS.map(w => {
                              const wk = byWeek[w]
                              const isNow = w === currentWeek
                              const upcoming = currentWeek != null && w > currentWeek
                              return (
                                <div key={w} className="rb-wk" style={{
                                  color: !wk ? DIM : wk.rank === 1 ? ORG : TXT,
                                  fontWeight: wk ? 700 : 400,
                                  background: isNow ? 'rgba(255,0,144,0.12)' : 'transparent',
                                }}>
                                  {wk ? wk.points : upcoming || isNow ? '' : '–'}
                                </div>
                              )
                            })}
                          </div>
                          </Fragment>
                        )
                      })}
                    </div>
                  </div>
                )}
                {data && currentWeek != null && (
                  <div style={{ fontFamily: SANS, fontSize: 12, color: ORG, marginTop: 10 }}>
                    Week {currentWeek} is in progress. Its points are provisional until the week closes.
                  </div>
                )}

                <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, lineHeight: 1.7, marginTop: 14 }}>
                  Weekly points: {POINTS_TABLE.map((p, i) => `${i + 1}${['st', 'nd', 'rd'][i] || 'th'} ${p}`).join(' · ')} · 7th+ {POINTS_FLOOR}. Ties are split by countback (most 1st places, then 2nd places, and so on), then longest drive. Registered players who haven't scored yet are listed on 0 pts. Pink numbers are weekly wins. Tap a player for the drives and distances behind their points.
                </div>
              </>
            )}

            {selected && (
              <>
                <button onClick={closePlayer} style={{ ...pill(false), marginBottom: 20 }}>← Standings</button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 6 }}>
                  <div style={{ fontFamily: SANS, fontSize: 44, color: posColor(selected.position), fontWeight: 800, letterSpacing: -1.5 }}>{selected.zero ? '–' : `P${selected.position}`}</div>
                  <Flag code={selected.country} />
                  <div style={{ minWidth: 0 }}>
                    <DriverName name={selected.player} size={22} />
                    <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginTop: 2 }}>
                      {[
                        handleOf(selected),
                        CHAMPIONSHIP_CATEGORIES.find(c => c.id === cat)?.label,
                        tour ? `${tour.name} (${tour.months})` : '',
                      ].filter(Boolean).map((p, i) => <span key={i}>{i > 0 && ' · '}<BombSquadLabel text={p} /></span>)}
                    </div>
                  </div>
                  <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                    <div style={{ fontFamily: SANS, fontSize: 40, color: ORG, lineHeight: 1, fontWeight: 800, letterSpacing: -1.5 }}>{selected.points}</div>
                    <div style={{ fontFamily: SANS, fontSize: 13, color: DIM }}>pts</div>
                  </div>
                </div>
                <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, margin: '10px 0 20px' }}>
                  {selected.zero
                    ? 'Registered · no drives scored in this championship yet'
                    : <>{selected.weeks.length} week{selected.weeks.length === 1 ? '' : 's'} scored · {selected.wins} win{selected.wins === 1 ? '' : 's'} · best {selected.bestDist} {DIST_UNIT}</>}
                </div>

                {selected.zero ? (
                  <div style={{ border: `1px solid ${BDR}`, padding: 24, fontFamily: SANS, fontSize: 13, color: DIM }}>
                    No drives submitted yet. Points appear here after their first qualifying drive.
                  </div>
                ) : (
                <div style={{ border: `1px solid ${BDR}` }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr 90px 64px 64px', background: BG3, borderBottom: `2px solid ${BDR}` }}>
                    {['Week', 'Drive date', 'Distance', 'Rank', 'Pts'].map((h, i) => (
                      <div key={i} style={{ padding: '10px 12px', fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, textAlign: i >= 2 ? 'right' : 'left' }}>{h}</div>
                    ))}
                  </div>
                  {selected.weeks.map((w, i) => (
                    <div key={w.week} style={{ borderBottom: i < selected.weeks.length - 1 ? `1px solid ${BDR}` : 'none' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr 90px 64px 64px', alignItems: 'center' }}>
                        <div style={{ padding: '12px', fontFamily: SANS, fontSize: 13, fontWeight: 700, color: TXT }}>W{w.week}</div>
                        <div style={{ padding: '12px', fontFamily: SANS, fontSize: 13, color: TXT }}>
                          {fmtDate(w.best.ts)}
                          <div style={{ fontSize: 10, color: DIM }}>{fmtShort(w.weekStart)} – {fmtShort(w.weekEnd)}</div>
                        </div>
                        <div style={{ padding: '12px', fontFamily: SANS, fontSize: 13, color: TXT, textAlign: 'right' }}>
                          {w.best.dist}
                          {typeof w.best.photo === 'string' && /^https?:/.test(w.best.photo) && (
                            <div><a href={w.best.photo} target="_blank" rel="noreferrer" style={{ fontSize: 10, color: ORG }}>proof</a></div>
                          )}
                        </div>
                        <div style={{ padding: '12px', fontFamily: SANS, fontSize: 13, color: MUT, textAlign: 'right' }}>{w.rank}<span style={{ color: DIM }}>/{w.fieldSize}</span></div>
                        <div style={{ padding: '12px', fontFamily: SANS, fontSize: 20, color: w.rank === 1 ? ORG : TXT, textAlign: 'right', fontWeight: 700, letterSpacing: -0.2 }}>{w.points}</div>
                      </div>
                      {w.extras.map((x, j) => (
                        <div key={j} style={{ padding: '0 12px 8px 76px', fontFamily: SANS, fontSize: 11, color: DIM }}>
                          Also submitted {fmtDate(x.ts)} — {x.dist} {DIST_UNIT} (not counted, best drive of the week is used)
                        </div>
                      ))}
                    </div>
                  ))}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 64px', background: BG2, borderTop: `2px solid ${BDR}` }}>
                    <div style={{ padding: '12px', fontFamily: SANS, fontSize: 13, fontWeight: 600, color: DIM }}>Championship total</div>
                    <div style={{ padding: '12px', fontFamily: SANS, fontSize: 22, color: ORG, textAlign: 'right', fontWeight: 700, letterSpacing: -0.2 }}>{selected.points}</div>
                  </div>
                </div>
                )}
              </>
            )}

            {router.isReady && selectedKey && data && !selected && (
              <div style={{ fontFamily: SANS, fontSize: 13, color: DIM, marginTop: 16 }}>That player isn't in this championship/category.</div>
            )}
          </>
        )}
      </div>
    </SeoPage>
  )
}
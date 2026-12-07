import { useEffect, useState } from 'react';
import { DISP } from '../lib/constants';
import { DIST_UNIT, POINTS_TABLE, POINTS_FLOOR } from '../lib/championship';
import { ordinal } from '../lib/playerChase';

// Player dashboard — "Your League" card.
//
// The idea: a player who knows they'll never post the longest drive in their
// category still has something to chase every single week. So the hero is never
// "#1" — it is always the NEAREST drive that improves their position or points
// (computed in lib/playerChase.js by re-scoring the week), with the weekly crown
// shown separately as the dream shot. Around it: who's just above and below,
// a 13-week season strip, and a short goals list that always has something
// attainable on it.

const ORG = '#FF0090';
const TXT = '#f0f0f0';
const MUT = '#888';
const BG2 = '#161616';
const BG3 = '#1e1e1e';
const BDR = '#2a2a2a';
const DIM = '#555';
const UP = '#4ade80';
const DOWN = '#f87171';
const GOLD = '#f5c542';
const SILVER = '#c0c7d0';
const BRONZE = '#cd7f32';

const DAY = 86400000;
const fmtN = (n) => (n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1));
const fmtDate = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function countdown(endMs, nowMs) {
  const left = Math.max(0, endMs - nowMs);
  const d = Math.floor(left / DAY);
  const h = Math.floor(left / 3600000) % 24;
  const m = Math.floor(left / 60000) % 60;
  if (d >= 1) return `${d}d ${h}h`;
  if (h >= 1) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

function track(name, params) {
  if (typeof window !== 'undefined' && window.gtag) window.gtag('event', name, { event_category: 'engagement', ...params });
}

const kicker = { fontSize: '0.68rem', color: MUT, textTransform: 'uppercase', letterSpacing: '0.09em', fontWeight: 700 };
const pill = (color, bg, border) => ({ display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 20, padding: '3px 10px', fontSize: '0.72rem', fontWeight: 700, color, background: bg, border: `1px solid ${border}`, whiteSpace: 'nowrap' });
const ctaStyle = { display: 'inline-block', background: ORG, color: '#000', fontWeight: 800, fontSize: '0.85rem', padding: '0.65rem 1.25rem', borderRadius: 7, textDecoration: 'none', whiteSpace: 'nowrap' };

const SHARED_CSS = `
  @keyframes rbChasePulse { 0%,100% { opacity: 1; transform: scale(1) } 50% { opacity: .35; transform: scale(.75) } }
  @keyframes rbChaseGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(255,0,144,0.55) } 50% { box-shadow: 0 0 0 5px rgba(255,0,144,0) } }
  .rb-chase-cta { transition: transform .12s ease, filter .15s ease; }
  .rb-chase-cta:hover { transform: translateY(-1px); filter: brightness(1.1); }
  @media (max-width: 560px) { .rb-chase-pad { padding-left: 1rem !important; padding-right: 1rem !important; } }
`;

function LiveDot() {
  return <span style={{ width: 7, height: 7, borderRadius: '50%', background: ORG, display: 'inline-block', animation: 'rbChasePulse 1.4s ease-in-out infinite' }} />;
}

// What the hero panel says, in priority order. Written as data so the wording
// lives in one place and the JSX below stays layout-only.
function buildHero(c) {
  const unit = DIST_UNIT;
  const tw = c.thisWeek;
  const m = c.moves[0];

  // Not posted yet: the most realistic target is "just do what you normally do".
  if (!tw.posted && c.repeatBest) {
    const r = c.repeatBest;
    const bits = [`rank ${ordinal(r.weekRank)} this week`, `earn +${r.gainPts} pts`];
    return {
      kicker: 'Your next move · post this week',
      big: fmtN(r.needDist), bigSuffix: unit, chip: 'your best so far',
      lines: [`Match your best and you'd ${bits.join(' and ')}${r.positionGain > 0 ? `, climbing to P${r.position}` : ''}.`,
              r.passed.length ? `That puts you past ${r.passed.join(' and ')}.` : null],
      progress: null, cta: 'Submit a drive →', ctaKind: 'repeat', fromRepeat: true,
    };
  }
  if (!tw.posted && m) {
    return {
      kicker: 'Your next move · post this week',
      big: 'Any drive', bigSuffix: '', chip: null,
      lines: [`Posting anything gets you on this week's board for +${m.gainPts} pts${m.positionGain > 0 ? ` and up to P${m.position}` : ''}. Skip the week and that's 0.`],
      progress: null, cta: 'Submit a drive →', ctaKind: 'join', fromRepeat: false,
    };
  }
  // Posted, and there's a better drive to chase.
  if (tw.posted && m) {
    const lines = [];
    lines.push(`${ordinal(tw.rank)} → ${ordinal(m.weekRank)} this week${m.gainPts > 0 ? ` · +${m.gainPts} pts` : ''}`);
    if (m.positionGain > 0) lines.push(`Season: P${c.position} → P${m.position}${m.passed.length ? `, passing ${m.passed.join(' and ')}` : ''}`);
    return {
      kicker: `Your next move · ${m.label.toLowerCase()}`,
      big: fmtN(m.needDist), bigSuffix: unit, chip: `+${fmtN(m.addDist)} ${unit} on your ${fmtN(tw.dist)}`,
      lines, progress: { from: tw.dist, to: m.needDist }, cta: 'Submit a longer drive →', ctaKind: m.kind, fromRepeat: false,
    };
  }
  // Nothing left to climb this week.
  if (c.position === 1) {
    return {
      kicker: 'You lead the table', big: 'P1', bigSuffix: '', chip: null,
      lines: [c.below ? `You're ${c.lead} pts clear of ${c.below.player} — another strong week keeps them honest.` : 'Keep posting to hold the top spot.'],
      progress: null, cta: 'Submit another drive →', ctaKind: 'defend', fromRepeat: false,
    };
  }
  return {
    kicker: tw.rank === 1 ? "You won this week's board" : 'Nothing higher to chase this week',
    big: tw.rank === 1 ? '1st' : ordinal(tw.rank || 0), bigSuffix: 'this week', chip: null,
    lines: [c.above ? `${c.above.player} is ${c.above.gap} pts ahead of you — post again next week to close in.` : 'Post again next week.'],
    progress: null, cta: 'See the standings →', ctaKind: 'standings', fromRepeat: false,
  };
}

function Hero({ c, standingsHref }) {
  const h = buildHero(c);
  const pct = h.progress ? Math.max(4, Math.min(100, Math.round((h.progress.from / h.progress.to) * 100))) : null;
  const href = h.ctaKind === 'standings' ? standingsHref : '/submit';
  return (
    <div className="rb-chase-pad" style={{ margin: '0 1.25rem', padding: '1.1rem 1.25rem', borderRadius: 10, border: '1px solid rgba(255,0,144,0.45)', background: 'linear-gradient(135deg, rgba(255,0,144,0.16), rgba(255,0,144,0.04))' }}>
      <div style={{ ...kicker, color: ORG, marginBottom: 8 }}>{h.kicker}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
        <span style={{ fontFamily: DISP, fontSize: 'clamp(2.2rem, 8vw, 3.2rem)', lineHeight: 1, color: TXT, letterSpacing: 1 }}>
          {h.big}{h.bigSuffix && <span style={{ fontSize: '1rem', color: MUT, marginLeft: 6, letterSpacing: 0.5 }}>{h.bigSuffix}</span>}
        </span>
        {h.chip && <span style={pill(ORG, 'rgba(255,0,144,0.14)', 'rgba(255,0,144,0.35)')}>{h.chip}</span>}
      </div>
      {h.lines.filter(Boolean).map((l, i) => (
        <div key={i} style={{ fontSize: '0.86rem', color: i === 0 ? TXT : MUT, lineHeight: 1.55 }}>{l}</div>
      ))}
      {pct != null && (
        <div style={{ margin: '14px 0 2px' }}>
          <div style={{ background: 'rgba(0,0,0,0.4)', borderRadius: 4, height: 8, overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: ORG, borderRadius: 4, transition: 'width .6s ease' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: MUT, marginTop: 4 }}>
            <span>You: {fmtN(h.progress.from)}</span><span>Target: {fmtN(h.progress.to)} {DIST_UNIT}</span>
          </div>
        </div>
      )}
      <div style={{ marginTop: 14 }}>
        <a className="rb-chase-cta" href={href} onClick={() => track('dashboard_chase_cta_click', { kind: h.ctaKind })} style={ctaStyle}>{h.cta}</a>
      </div>
    </div>
  );
}

function MoveRow({ m, unit }) {
  const dream = m.kind === 'crown';
  const target = m.anyDrive ? 'Any drive' : `${fmtN(m.needDist)} ${unit}${m.addDist != null ? ` (+${fmtN(m.addDist)})` : ''}`;
  const detail = [`${ordinal(m.weekRank)} this week`, m.gainPts > 0 ? `+${m.gainPts} pts` : null, m.positionGain > 0 ? `P${m.position} overall` : null].filter(Boolean).join(' · ');
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '10px 0', borderTop: `1px solid ${BDR}` }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: dream ? GOLD : ORG, marginBottom: 2 }}>{dream ? '★ The dream shot' : m.label}</div>
        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: TXT }}>{target}</div>
      </div>
      <div style={{ fontSize: '0.78rem', color: MUT, textAlign: 'right' }}>{detail}</div>
    </div>
  );
}

function RivalLine({ dir, text, tight }) {
  const up = dir === 'up';
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.82rem', color: TXT, lineHeight: 1.45 }}>
      <span style={{ color: up ? UP : DOWN, fontWeight: 900, flexShrink: 0 }}>{up ? '▲' : '▼'}</span>
      <span>{text}{tight && <span style={{ color: up ? UP : DOWN, fontWeight: 700 }}> {up ? 'Within reach.' : 'Stay sharp.'}</span>}</span>
    </div>
  );
}

function SeasonStrip({ strip, current }) {
  const cellStyle = (s) => {
    const base = { aspectRatio: '1 / 1.08', borderRadius: 5, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minWidth: 0, fontWeight: 800, fontSize: 'clamp(8px, 2.5vw, 12px)', border: '1px solid transparent' };
    if (s.state === 'scored' || s.state === 'current') {
      const p = s.pts;
      const tier = p >= 100 ? { bg: ORG, fg: '#000' } : p >= 70 ? { bg: 'rgba(192,199,208,0.16)', fg: SILVER, bd: SILVER } : p >= 50 ? { bg: 'rgba(205,127,50,0.16)', fg: BRONZE, bd: BRONZE } : { bg: BG3, fg: TXT, bd: BDR };
      return { ...base, background: tier.bg, color: tier.fg, borderColor: tier.bd || 'transparent', ...(s.state === 'current' ? { borderColor: ORG, animation: 'rbChaseGlow 2s ease-in-out infinite' } : {}) };
    }
    if (s.state === 'open') return { ...base, background: 'rgba(255,0,144,0.06)', color: ORG, borderColor: ORG, borderStyle: 'dashed', animation: 'rbChaseGlow 2s ease-in-out infinite' };
    if (s.state === 'missed') return { ...base, background: 'transparent', color: DOWN, borderColor: 'rgba(248,113,113,0.35)', borderStyle: 'dashed' };
    return { ...base, background: 'transparent', color: DIM, borderColor: BDR };
  };
  const label = (s) => (s.state === 'scored' || s.state === 'current' ? s.pts : s.state === 'open' ? '?' : s.state === 'missed' ? '0' : '·');
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${strip.length}, minmax(0, 1fr))`, gap: 4 }}>
        {strip.map((s) => (
          <div key={s.week} style={cellStyle(s)} title={`Week ${s.week}${s.pts != null ? ` — ${s.pts} pts` : ''}`}>
            <span>{label(s)}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${strip.length}, minmax(0, 1fr))`, gap: 4, marginTop: 4 }}>
        {strip.map((s) => (
          <div key={s.week} style={{ textAlign: 'center', fontSize: 'clamp(7px, 2vw, 10px)', color: s.week === current ? ORG : DIM, fontWeight: s.week === current ? 800 : 500 }}>{s.week}</div>
        ))}
      </div>
    </div>
  );
}

function Goals({ goals }) {
  if (!goals.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {goals.map((g) => (
        <span key={g.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '6px 11px', borderRadius: 20, fontSize: '0.76rem', fontWeight: 600,
          color: g.done ? UP : TXT, background: g.done ? 'rgba(74,222,128,0.09)' : BG3, border: `1px solid ${g.done ? 'rgba(74,222,128,0.35)' : BDR}` }}>
          <span aria-hidden style={{ fontWeight: 900 }}>{g.done ? '✓' : '○'}</span>
          <span>{g.label}{g.hint && <span style={{ color: MUT, fontWeight: 500 }}> · {g.hint}</span>}</span>
        </span>
      ))}
    </div>
  );
}

function PayoutLadder({ ladder }) {
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {ladder.map((p, i) => (
        <span key={i} style={{ fontSize: '0.74rem', fontWeight: 700, padding: '5px 10px', color: i === 0 ? ORG : MUT, background: 'rgba(255,255,255,0.04)', border: `1px solid ${i === 0 ? 'rgba(255,0,144,0.3)' : BDR}` }}>
          {medals[i] || (i === ladder.length - 1 ? `${i + 1}th+` : `${i + 1}th`)} {p}
        </span>
      ))}
    </div>
  );
}

function Shell({ children, preview }) {
  return (
    <div style={{ background: BG2, border: '1px solid rgba(255,0,144,0.35)', borderRadius: 12, overflow: 'hidden' }}>
      <style>{SHARED_CSS}</style>
      {preview && (
        <div style={{ fontSize: '0.7rem', color: ORG, borderBottom: `1px dashed ${ORG}`, padding: '6px 1.25rem' }}>
          PREVIEW — not public. Showing {preview} entries.
        </div>
      )}
      {children}
    </div>
  );
}

function Header({ left, right }) {
  return (
    <div className="rb-chase-pad" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '0.9rem 1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...kicker, color: ORG }}>{left}</div>
      <div style={{ fontSize: '0.76rem', color: MUT }}>{right}</div>
    </div>
  );
}

export function SeasonChaseSkeleton() {
  return (
    <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 12, padding: '1.25rem 1.5rem', minHeight: 120, color: DIM, fontSize: '0.85rem' }}>
      Loading your league standing…
    </div>
  );
}

export default function SeasonChaseCard({ chase }) {
  const c = chase;
  // Tick the countdown without re-fetching anything.
  const [now, setNow] = useState(c.nowMs);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const standingsHref = `/2027-standings${c.preview ? `?preview=1${c.previewYear ? `&year=${c.previewYear}` : ''}` : ''}`;
  const t = c.tournament;
  const previewLabel = c.preview ? (c.previewYear || new Date().getFullYear()) : null;

  // ── Not on the board yet ──────────────────────────────────────────────────
  if (c.status === 'unranked') {
    return (
      <Shell preview={previewLabel}>
        <Header left={<><LiveDot />{t.name} · {t.months}</>} right={c.ended ? 'Tournament finished' : `Week ${c.week.no} of ${c.week.total} · resets in ${countdown(c.week.endMs, now)}`} />
        <div className="rb-chase-pad" style={{ padding: '0 1.25rem 1.25rem' }}>
          <div style={{ fontFamily: DISP, fontSize: 'clamp(1.6rem, 6vw, 2.2rem)', color: TXT, letterSpacing: 1, lineHeight: 1.05, marginBottom: 8 }}>
            YOU'RE NOT ON THE BOARD <span style={{ color: ORG }}>YET</span>
          </div>
          <div style={{ fontSize: '0.88rem', color: MUT, lineHeight: 1.6, marginBottom: 14, maxWidth: 560 }}>
            Post one drive and you're in the {t.name} table straight away. Any drive earns at least {POINTS_FLOOR} pts, and every place above that pays more.
          </div>
          <div style={{ marginBottom: 16 }}><PayoutLadder ladder={c.ladder} /></div>
          <a className="rb-chase-cta" href="/submit" onClick={() => track('dashboard_chase_cta_click', { kind: 'unranked' })} style={ctaStyle}>Submit your first drive →</a>
        </div>
      </Shell>
    );
  }

  const isFinal = c.status === 'final';
  const tw = c.thisWeek;
  const unit = DIST_UNIT;
  const rows = c.moves.slice(isFinal ? 0 : buildHero(c).fromRepeat ? 0 : 1);
  const extra = [...rows, ...(c.crown ? [c.crown] : [])];

  const showTop = c.topPct != null && c.topPct <= 50;
  const standingNote = showTop ? `Top ${c.topPct}%` : c.aheadOf > 0 ? `Ahead of ${c.aheadOf} player${c.aheadOf === 1 ? '' : 's'}` : null;

  return (
    <Shell preview={previewLabel}>
      <Header
        left={<>{!isFinal && <LiveDot />}{isFinal ? 'Final standings' : 'Live'} · {t.name} · {t.months}</>}
        right={isFinal ? 'Points reset next tournament' : `Week ${c.week.no} of ${c.week.total} · resets in ${countdown(c.week.endMs, now)}`}
      />

      {/* Where you stand */}
      <div className="rb-chase-pad" style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem 2rem', alignItems: 'center', padding: '0 1.25rem 1.1rem' }}>
        <div>
          <div style={kicker}>{c.category.label} · of {c.fieldSize}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: DISP, fontSize: 'clamp(2.8rem, 10vw, 4rem)', lineHeight: 1, color: ORG, letterSpacing: 1 }}>P{c.position}</span>
            {c.movement != null && c.movement !== 0 && (
              <span style={pill(c.movement > 0 ? UP : DOWN, c.movement > 0 ? 'rgba(74,222,128,0.1)' : 'rgba(248,113,113,0.1)', c.movement > 0 ? 'rgba(74,222,128,0.35)' : 'rgba(248,113,113,0.35)')}>
                {c.movement > 0 ? '▲' : '▼'} {Math.abs(c.movement)} this week
              </span>
            )}
          </div>
          {standingNote && <div style={{ fontSize: '0.74rem', color: MUT, marginTop: 4 }}>{standingNote}</div>}
        </div>
        <div>
          <div style={kicker}>Points</div>
          <div style={{ fontFamily: DISP, fontSize: 'clamp(2.2rem, 8vw, 3rem)', lineHeight: 1, color: TXT, letterSpacing: 1 }}>{c.points}</div>
          {!isFinal && (
            <div style={{ fontSize: '0.74rem', color: MUT, marginTop: 4 }}>
              {tw.posted ? `${tw.pts} banked this week` : 'nothing banked this week yet'}
            </div>
          )}
        </div>
        <div style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          {c.above && <RivalLine dir="up" tight={c.above.gap <= 40} text={<><b>{c.above.gap} pts</b> to catch {c.above.player} (P{c.position - 1}).</>} />}
          {c.below && c.above && <RivalLine dir="down" tight={c.below.gap <= 40} text={<>{c.below.player} is <b>{c.below.gap} pts</b> behind you{c.below.gap === 0 ? ' — level' : ''}.</>} />}
          {!c.above && c.below && <RivalLine dir="up" text={<>You lead {c.below.player} by <b>{c.lead} pts</b>.</>} />}
        </div>
      </div>

      {/* The one thing to do next */}
      {!isFinal && <Hero c={c} standingsHref={standingsHref} />}
      {isFinal && c.nextTournament && (
        <div className="rb-chase-pad" style={{ margin: '0 1.25rem', padding: '1rem 1.25rem', borderRadius: 10, border: '1px solid rgba(255,0,144,0.45)', background: 'rgba(255,0,144,0.08)' }}>
          <div style={{ ...kicker, color: ORG, marginBottom: 6 }}>Fresh start</div>
          <div style={{ fontSize: '0.88rem', color: TXT, lineHeight: 1.6 }}>
            {c.nextTournament.name} starts {fmtDate(c.nextTournament.startMs)}. Everyone's points go back to zero — same category, same weekly ladder, a clean run at it.
          </div>
        </div>
      )}

      {/* More ways to climb */}
      {extra.length > 0 && (
        <div className="rb-chase-pad" style={{ padding: '1.1rem 1.25rem 0' }}>
          <div style={{ ...kicker, marginBottom: 2 }}>More ways to climb</div>
          {extra.map((m, i) => <MoveRow key={`${m.kind}-${i}`} m={m} unit={unit} />)}
        </div>
      )}

      {/* Season strip */}
      <div className="rb-chase-pad" style={{ padding: '1.25rem 1.25rem 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
          <span style={kicker}>Your tournament</span>
          <span style={{ fontSize: '0.72rem', color: DIM }}>Every scored week banks at least {POINTS_FLOOR} pts · a missed week banks 0</span>
        </div>
        <SeasonStrip strip={c.strip} current={isFinal ? null : c.week.no} />
      </div>

      {/* Goals */}
      {c.goals.length > 0 && (
        <div className="rb-chase-pad" style={{ padding: '1.25rem 1.25rem 0' }}>
          <div style={{ ...kicker, marginBottom: 8 }}>Goals</div>
          <Goals goals={c.goals} />
        </div>
      )}

      <div className="rb-chase-pad" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '1.1rem 1.25rem 1.25rem', fontSize: '0.78rem' }}>
        <a href={standingsHref} onClick={() => track('dashboard_chase_standings_click')} style={{ color: ORG, textDecoration: 'none', fontWeight: 700 }}>Full standings →</a>
        <a href="/2027-championship" style={{ color: MUT, textDecoration: 'none' }}>How the league works</a>
      </div>
    </Shell>
  );
}

// Before the league goes live: no standings are shown (they're gated), but the
// dashboard still gives the player a reason to post — what this week's rank
// would be worth once points count — using the weekly data it already has.
export function SeasonTeaserCard({ weeklyData, categoryLabel, launchMs }) {
  const [now, setNow] = useState(null);
  useEffect(() => { setNow(Date.now()); }, []);
  const days = now != null && launchMs ? Math.max(0, Math.ceil((launchMs - now) / DAY)) : null;
  const ladder = [...POINTS_TABLE, POINTS_FLOOR];

  let body;
  if (weeklyData?.hasSubmitted && weeklyData.rank) {
    const pts = weeklyData.rank <= POINTS_TABLE.length ? POINTS_TABLE[weeklyData.rank - 1] : POINTS_FLOOR;
    body = <>Your best this week ranks <b style={{ color: ORG }}>#{weeklyData.rank}</b> of {weeklyData.total} in {categoryLabel || 'your category'}. Once the league is live, that is worth <b style={{ color: ORG }}>{pts} pts</b>{weeklyData.rank > 1 ? ' — and every place higher pays more.' : ' — the maximum.'}</>;
  } else if (weeklyData && weeklyData.total > 0) {
    body = <>{weeklyData.total} player{weeklyData.total === 1 ? ' has' : 's have'} posted in {categoryLabel || 'your category'} this week. Post a drive to see where you'd land — once the league is live every placing pays points.</>;
  } else {
    body = <>Nobody has posted in your category this week, so first place is open. Once the league is live that spot pays {POINTS_TABLE[0]} pts.</>;
  }

  return (
    <Shell>
      <Header
        left={<><LiveDot />2027 Golf Simulator League</>}
        right={days != null ? (days > 0 ? `Starts in ${days} day${days === 1 ? '' : 's'}` : 'Starting now') : ''}
      />
      <div className="rb-chase-pad" style={{ padding: '0 1.25rem 1.25rem' }}>
        <div style={{ fontFamily: DISP, fontSize: 'clamp(1.5rem, 5.5vw, 2rem)', color: TXT, letterSpacing: 1, lineHeight: 1.05, marginBottom: 8 }}>
          WARM UP NOW. <span style={{ color: ORG }}>POINTS START 1 JANUARY.</span>
        </div>
        <div style={{ fontSize: '0.88rem', color: MUT, lineHeight: 1.6, marginBottom: 14, maxWidth: 600 }}>{body}</div>
        <div style={{ marginBottom: 16 }}><PayoutLadder ladder={ladder} /></div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <a className="rb-chase-cta" href="/submit" onClick={() => track('dashboard_teaser_cta_click')} style={ctaStyle}>Submit a drive →</a>
          <a href="/2027-championship" style={{ color: MUT, fontSize: '0.8rem', textDecoration: 'underline' }}>How the league works</a>
        </div>
      </div>
    </Shell>
  );
}

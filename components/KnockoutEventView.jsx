// components/KnockoutEventView.jsx
// Presentational view for a knockout event: sign-up, players, pool tables and the bracket.
// No data fetching here; pages/k/[slug].jsx loads the data and passes it in.
import { useEffect, useMemo, useRef, useState } from 'react';
import { TXT, MUT, ORG, BG3, BDR, DIM, SANS, DISP } from '../lib/constants';
import { Card, Btn } from './UI';
import { computeStandings } from '../lib/knockoutStandings';
import { finishingOrder } from '../lib/knockoutTournament';
import { COUNTRIES, TOP, flag } from '../lib/countries';
import { isEligible } from '../lib/knockoutCategories';
import { parseHandicap } from '../lib/knockoutRegistration';

// ---------- small helpers ----------

function when(iso, tz) {
  if (!iso) return null;
  const d = new Date(iso);
  const base = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };
  try {
    const zone = tz ? { timeZone: tz } : {};
    const text = d.toLocaleString('en-GB', { ...base, ...zone });
    // en-CA gives the familiar short zone names (EST, PST); en-GB would show GMT-5
    const part = new Intl.DateTimeFormat('en-CA', { ...zone, timeZoneName: 'short' }).formatToParts(d).find((x) => x.type === 'timeZoneName');
    return part ? `${text} ${part.value}` : text;
  } catch {
    return d.toLocaleString('en-GB', base);
  }
}

const fmt = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '–';
};

const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

function ruleText(event) {
  const n = event.attempts_per_player;
  if (!n || n === 1) return 'One attempt per match';
  const rule = event.scoring_rule === 'sum' ? 'Total of' : event.scoring_rule === 'average' ? 'Average of' : 'Best of';
  return `${rule} ${n} attempts per match${event.lower_wins ? ' (lowest wins)' : ''}`;
}

const statusLabel = (event, regOpen) => {
  if (event.status === 'complete') return 'Complete';
  if (event.status === 'knockout') return 'Knockout stage';
  if (event.status === 'pools') return 'Pool stage';
  return regOpen ? 'Registration open' : 'Registration closed';
};

const inputStyle = (bad) => ({
  width: '100%', boxSizing: 'border-box', background: BG3, color: TXT, fontFamily: SANS, fontSize: 14,
  border: `1px solid ${bad ? '#f87171' : BDR}`, borderRadius: 8, padding: '10px 12px', outline: 'none',
});
const labelStyle = { fontFamily: SANS, fontSize: 12, color: MUT, marginBottom: 4, display: 'block' };
const errStyle = { fontFamily: SANS, fontSize: 12, color: '#f87171', marginTop: 4 };

// ---------- sign-up ----------

function SignupForm({ event, categories = [] }) {
  const [f, setF] = useState({ name: '', categoryId: '', gender: '', age: '', hcp: '18', country: '', handle: '', email: '', website: '', privacy: false });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const doneRef = useRef(null);
  useEffect(() => { if (done) doneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [done]);

  const openCats = categories.filter((c) => c.status === 'draft');
  const me = { gender: f.gender, age: Number(f.age), hcp: parseHandicap(f.hcp) };
  const known = ['male', 'female'].includes(me.gender) && Number.isInteger(me.age) && me.age > 0 && me.hcp !== null;
  const fits = (c) => !known || isEligible(c, me);

  async function submit() {
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) { setErrors({ email: 'Enter your email address' }); return; }
    setBusy(true);
    setErrors({});
    try {
      const res = await fetch('/api/knockout/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id, categoryId: f.categoryId || (openCats.length === 1 ? openCats[0].id : ''), name: f.name, gender: f.gender, age: f.age, hcp: f.hcp.trim() || '18', country: f.country, handle: f.handle, email: f.email, website: f.website, privacyAccepted: f.privacy,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setDone(true);
      else setErrors(data.details || { form: data.error || 'Something went wrong, please try again.' });
    } catch {
      setErrors({ form: 'Something went wrong, please try again.' });
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div ref={doneRef}>
      <Card>
        <div style={{ fontFamily: DISP, fontSize: 18, color: TXT, marginBottom: 6, fontWeight: 400 }}>You&apos;re on the list</div>
        <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, lineHeight: 1.6 }}>
          The organizer will confirm your entry. Once confirmed, your name appears under Players.
        </div>
      </Card>
      </div>
    );
  }

  return (
    <Card>
      <div style={{ fontFamily: DISP, fontSize: 18, color: TXT, marginBottom: 4, fontWeight: 400 }}>Register to compete</div>
      {event.entry_fee_note && <div style={{ fontFamily: SANS, fontSize: 13, color: ORG, marginBottom: 10 }}>{event.entry_fee_note}</div>}

      <div style={{ display: 'grid', gap: 12, marginTop: 8 }}>
        <div>
          <label style={labelStyle}>Name</label>
          <input style={inputStyle(errors.name)} value={f.name} onChange={set('name')} autoComplete="name" />
          {errors.name && <div style={errStyle}>{errors.name}</div>}
        </div>
        <div>
          <label style={labelStyle}>Social handle (optional)</label>
          <input style={inputStyle(errors.handle || errors.contact)} value={f.handle} onChange={set('handle')} placeholder="@yourhandle" autoCapitalize="none" />
          {errors.handle && <div style={errStyle}>{errors.handle}</div>}
        </div>
        <div>
          <label style={labelStyle}>Email (required)</label>
          <input style={inputStyle(errors.email || errors.contact)} type="email" required value={f.email} onChange={set('email')} autoComplete="email" />
          {errors.email && <div style={errStyle}>{errors.email}</div>}
          {errors.contact && <div style={errStyle}>{errors.contact}</div>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={labelStyle}>Gender</label>
            <select style={inputStyle(errors.gender)} value={f.gender} onChange={set('gender')}>
              <option value="">Select…</option><option value="male">Male</option><option value="female">Female</option>
            </select>
            {errors.gender && <div style={errStyle}>{errors.gender}</div>}
          </div>
          <div>
            <label style={labelStyle}>Age</label>
            <input style={inputStyle(errors.age)} type="number" inputMode="numeric" min="5" max="100" value={f.age} onChange={set('age')} />
            {errors.age && <div style={errStyle}>{errors.age}</div>}
          </div>
          <div>
            <label style={labelStyle}>Handicap (+ for plus, 18 if you don&apos;t have one)</label>
            <input style={inputStyle(errors.hcp)} inputMode="decimal" placeholder="e.g. 5 or +2" value={f.hcp} onChange={set('hcp')} />
            {errors.hcp && <div style={errStyle}>{errors.hcp}</div>}
          </div>
          <div>
            <label style={labelStyle}>Country you represent</label>
            <select style={inputStyle(errors.country)} value={f.country} onChange={set('country')}>
              <option value="">Select…</option>
              {TOP.map((c) => <option key={c} value={c}>{flag(c)} {COUNTRIES.find((x) => x[0] === c)?.[1]}</option>)}
              {COUNTRIES.filter((x) => !TOP.includes(x[0])).map(([c, n]) => <option key={c} value={c}>{flag(c)} {n}</option>)}
            </select>
            {errors.country && <div style={errStyle}>{errors.country}</div>}
          </div>
        </div>

        {openCats.length > 1 && (
          <div>
            <label style={labelStyle}>Category (fill in your details above first)</label>
            <select style={inputStyle(errors.category)} value={f.categoryId} onChange={set('categoryId')}>
              <option value="">Select…</option>
              {openCats.map((c) => <option key={c.id} value={c.id} disabled={!fits(c)}>{c.name}{fits(c) ? '' : ' (not eligible)'}</option>)}
            </select>
          </div>
        )}
        {errors.category && <div style={errStyle}>{errors.category}</div>}

        {/* Honeypot: hidden from people, bots fill it in */}
        <input
          tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={f.website} onChange={set('website')}
          style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }}
        />

        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontFamily: SANS, fontSize: 12, color: MUT, lineHeight: 1.5 }}>
          <input type="checkbox" checked={f.privacy} onChange={set('privacy')} style={{ marginTop: 3 }} />
          <span>
            I agree that my name and social handle will be shown publicly on this event page. My email, if I give one, stays private
            and is only used to contact me about this event. It is deleted 30 days after the event ends.
          </span>
        </label>
        {errors.privacy && <div style={errStyle}>{errors.privacy}</div>}
        {errors.form && <div style={errStyle}>{errors.form}</div>}

        <Btn full onClick={submit}>{busy ? 'Sending…' : 'Register →'}</Btn>
      </div>
    </Card>
  );
}

// ---------- players ----------

function PlayersTab({ players, hasDraw }) {
  if (!players.length) {
    return <div style={{ fontFamily: SANS, fontSize: 13, color: DIM, textAlign: 'center', padding: '30px 0' }}>No confirmed players yet.</div>;
  }
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Card>
      {sorted.map((p) => (
        <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: `1px solid ${BDR}` }}>
          <span style={{ fontFamily: SANS, fontSize: 14, color: TXT }}>
            {p.name}
            {p.handle && <span style={{ color: DIM, marginLeft: 8, fontSize: 13 }}>@{p.handle}</span>}
          </span>
          {p.country && <span style={{ fontFamily: SANS, fontSize: 12, color: MUT }}>{flag(p.country)} {p.country}</span>}
          {hasDraw && p.group_label && <span style={{ fontFamily: SANS, fontSize: 11, color: DIM, textTransform: 'uppercase', letterSpacing: 0.5 }}>Group {p.group_label}</span>}
        </div>
      ))}
    </Card>
  );
}

// ---------- pools ----------

function GroupBlock({ label, players, matches, event, nameOf, changed }) {
  const rows = useMemo(
    () => computeStandings(players.map((p) => p.id), matches, { lowerWins: event.lower_wins, tiebreakOrder: event.tiebreak_order || [] }),
    [players, matches, event.lower_wins, event.tiebreak_order]
  );
  const th = { fontFamily: SANS, fontSize: 10, color: DIM, textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 700, padding: '0 6px 6px', textAlign: 'center' };
  const td = { fontFamily: SANS, fontSize: 13, color: MUT, padding: '8px 6px', textAlign: 'center', borderTop: `1px solid ${BDR}` };
  const ordered = [...matches].sort((a, b) => a.round - b.round || String(a.key).localeCompare(String(b.key)));

  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ fontFamily: DISP, fontSize: 18, color: TXT, marginBottom: 8, fontWeight: 400 }}>Group {label}</div>
      <Card>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: 'left' }}>#</th>
              <th style={{ ...th, textAlign: 'left' }}>Player</th>
              <th style={th}>P</th><th style={th}>W</th><th style={th}>D</th><th style={th}>L</th><th style={th}>Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const through = r.position <= event.advance_per_group;
              return (
                <tr key={r.playerId}>
                  <td style={{ ...td, textAlign: 'left', color: through ? ORG : DIM, fontWeight: 700, borderLeft: `3px solid ${through ? ORG : 'transparent'}` }}>{r.position}</td>
                  <td style={{ ...td, textAlign: 'left', color: TXT }}>{nameOf.get(r.playerId)?.name || 'Player'}</td>
                  <td style={td}>{r.played}</td><td style={td}>{r.won}</td><td style={td}>{r.drawn}</td><td style={td}>{r.lost}</td>
                  <td style={{ ...td, color: TXT, fontWeight: 700 }}>{r.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, marginTop: 8 }}>
          Top {event.advance_per_group} advance to the knockout stage.
        </div>
      </Card>

      <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
        {ordered.map((m) => {
          const a = nameOf.get(m.player_a)?.name || '—';
          const b = nameOf.get(m.player_b)?.name || '—';
          const done = m.status === 'complete';
          return (
            <div key={m.key} className={changed[`${m.category_id}|${m.key}`] ? 'rb-pulse' : undefined}
              style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 8, alignItems: 'center', background: BG3, border: `1px solid ${BDR}`, borderRadius: 8, padding: '8px 10px', fontFamily: SANS, fontSize: 13 }}>
              <span style={{ textAlign: 'right', color: done && m.winner === m.player_a ? TXT : MUT, fontWeight: done && m.winner === m.player_a ? 700 : 400 }}>{a}</span>
              <span style={{ color: done ? TXT : DIM, fontWeight: 700, minWidth: 74, textAlign: 'center' }}>
                {done ? `${fmt(m.score_a)} – ${fmt(m.score_b)}` : 'vs'}
              </span>
              <span style={{ color: done && m.winner === m.player_b ? TXT : MUT, fontWeight: done && m.winner === m.player_b ? 700 : 400 }}>{b}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PoolsTab({ players, matches, event, nameOf, changed }) {
  const labels = [...new Set(players.map((p) => p.group_label).filter(Boolean))].sort();
  const pool = matches.filter((m) => m.stage === 'pool');
  return (
    <>
      <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, marginBottom: 14 }}>{ruleText(event)}. 3 points for a win, 1 for a draw.</div>
      {labels.map((label) => (
        <GroupBlock key={label} label={label}
          players={players.filter((p) => p.group_label === label)}
          matches={pool.filter((m) => m.group_label === label)}
          event={event} nameOf={nameOf} changed={changed} />
      ))}
    </>
  );
}

// ---------- people, scores, highlights ----------

const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

function Avatar({ name, on }) {
  return (
    <span style={{ width: 28, height: 28, borderRadius: '50%', flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontFamily: SANS, fontSize: 10, fontWeight: 700, color: on ? '#fff' : MUT, background: on ? ORG : BDR }}>
      {initials(name) || '?'}
    </span>
  );
}

function Chips({ attempts, score, win }) {
  if (!Array.isArray(attempts) || attempts.length < 2) return null;
  return (
    <div style={{ display: 'flex', gap: 3, marginTop: 3 }}>
      {attempts.map((x, i) => {
        const top = Number(x) === Number(score);
        return <span key={i} style={{ fontFamily: SANS, fontSize: 9, padding: '1px 5px', borderRadius: 4, background: top && win ? ORG : BDR, color: top && win ? '#fff' : DIM }}>{fmt(x)}</span>;
      })}
    </div>
  );
}

function stats(matches, nameOf) {
  const done = matches.filter((m) => m.status === 'complete');
  const drives = done.flatMap((m) => [[m.attempts_a, m.player_a], [m.attempts_b, m.player_b]])
    .flatMap(([a, p]) => (a || []).map((x) => ({ x: Number(x), p })));
  const longest = [...drives].sort((a, b) => b.x - a.x)[0];
  const close = [...done].filter((m) => m.score_a != null).sort((a, b) => Math.abs(a.score_a - a.score_b) - Math.abs(b.score_a - b.score_b))[0];
  const ko = done.filter((m) => m.stage === 'knockout').sort((a, b) => b.round - a.round || b.slot - a.slot);
  const last = ko[0] || [...done].sort((a, b) => String(b.key).localeCompare(String(a.key)))[0];
  const pending = matches.filter((m) => m.status === 'pending' && m.player_a && m.player_b);
  const next = (pending.filter((m) => m.stage === 'knockout').sort((a, b) => a.round - b.round || a.slot - b.slot).concat(pending.filter((m) => m.stage === 'pool'))).slice(0, 2);
  return { drives, longest, close, last, next, played: done.length, nameOf };
}

// ---------- podium ----------

function Podium({ order, nameOf, drives, route }) {
  const top = order.slice(0, 3).map((o) => ({ place: o.place, p: nameOf.get(o.playerId) })).filter((x) => x.p);
  const slot = [top[1], top[0], top[2]].filter(Boolean);
  const H = { 1: 128, 2: 96, 3: 72 };
  const tone = { 1: ORG, 2: '#c4c4c4', 3: '#cd7f32' };
  const delay = { 3: '0.1s', 2: '0.45s', 1: '0.9s' };
  const best = (id) => [...drives.filter((d) => d.p === id)].sort((a, b) => b.x - a.x)[0];
  return (
    <div style={{ margin: '24px 0' }}>
      <div style={{ fontFamily: SANS, fontSize: 11, color: ORG, textTransform: 'uppercase', letterSpacing: 2, fontWeight: 700, textAlign: 'center', marginBottom: 14 }}>Final standings</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 8, maxWidth: 560, margin: '0 auto' }}>
        {slot.map(({ place, p }) => {
          const b = best(p.id);
          const first = place === 1;
          return (
            <div key={p.id} style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
              <span style={{ width: first ? 64 : 52, height: first ? 64 : 52, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISP, fontSize: first ? 24 : 19, color: TXT, background: BG3, border: `2px solid ${tone[place]}`, boxShadow: first ? '0 0 22px rgba(255,0,144,0.4)' : 'none' }}>{initials(p.name)}</span>
              <div style={{ fontFamily: DISP, fontSize: first ? 20 : 16, color: TXT, marginTop: 8, letterSpacing: 0.5, overflowWrap: 'anywhere' }}>{p.name}</div>
              {p.handle && <div style={{ fontFamily: SANS, fontSize: 11, color: DIM }}>@{p.handle}</div>}
              {b && <div style={{ fontFamily: SANS, fontSize: 11, color: MUT, margin: '4px 0 8px' }}>Best <b style={{ color: tone[place] }}>{fmt(b.x)}</b></div>}
              <div className="rb-rise" style={{ height: H[place], animationDelay: delay[place], background: `linear-gradient(180deg, ${tone[place]}33, ${tone[place]}0d)`, border: `1px solid ${tone[place]}`, borderBottom: 0, borderRadius: '10px 10px 0 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 8 }}>
                <span style={{ fontFamily: DISP, fontSize: first ? 46 : 36, lineHeight: 1, color: tone[place] }}>{place}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ borderTop: `2px solid ${BDR}`, maxWidth: 560, margin: '0 auto' }} />
      {route.length > 0 && <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, textAlign: 'center', marginTop: 10 }}>Champion won through {route.join(' → ')}. Third place goes to the better pool record of the beaten semi-finalists.</div>}
    </div>
  );
}

// ---------- bracket ----------

function slotLabel(src, byKey) {
  if (!src) return 'Bye';
  if (src.type === 'group') {
    const place = src.pos === 1 ? 'Winner' : src.pos === 2 ? 'Runner-up' : `${ordinal(src.pos)} place`;
    return `${place}, Group ${src.group}`;
  }
  const from = byKey.get(src.key);
  return from ? `Winner of ${from.round_name || `round ${from.round}`} ${from.slot}` : 'To be decided';
}

function MatchCard({ m, nameOf, byKey, flash, champ }) {
  const complete = m.status === 'complete';
  const onPath = champ && complete && m.winner === champ;
  const side = (id, src, score, att) => {
    const p = id ? nameOf.get(id) : null;
    const win = Boolean(m.winner) && id === m.winner;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', background: win ? 'rgba(255,0,144,0.10)' : 'transparent' }}>
        <Avatar name={p?.name} on={win} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: SANS, fontSize: 13, fontWeight: win ? 700 : 400, color: p ? (win ? TXT : MUT) : DIM, fontStyle: p ? 'normal' : 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p ? p.name : slotLabel(src, byKey)}</div>
          {p?.handle && <div style={{ fontFamily: SANS, fontSize: 10, color: DIM }}>@{p.handle}</div>}
          {complete && <Chips attempts={att} score={score} win={win} />}
        </div>
        {complete && <span style={{ fontFamily: DISP, fontSize: 24, lineHeight: 1, color: win ? ORG : MUT }}>{fmt(score)}</span>}
      </div>
    );
  };
  return (
    <div className={flash ? 'rb-pulse' : undefined} style={{ background: BG3, border: `1px solid ${onPath ? ORG : BDR}`, boxShadow: onPath ? '0 0 14px rgba(255,0,144,0.25)' : 'none', borderRadius: 10, overflow: 'hidden' }}>
      {side(m.player_a, m.source_a, m.score_a, m.attempts_a)}
      <div style={{ borderTop: `1px solid ${BDR}` }} />
      {side(m.player_b, m.source_b, m.score_b, m.attempts_b)}
    </div>
  );
}

function BracketTab({ matches, nameOf, changed, narrow, champ }) {
  const ko = matches.filter((m) => m.stage === 'knockout');
  const rounds = [...new Set(ko.map((m) => m.round))].sort((a, b) => a - b);
  const inRound = (r) => ko.filter((m) => m.round === r).sort((a, b) => a.slot - b.slot);
  const byKey = new Map(ko.map((m) => [m.key, m]));
  const box = useRef(null);
  const current = rounds.find((r) => inRound(r).some((m) => m.status === 'pending'));
  // on a phone, open the bracket scrolled to the round being played
  useEffect(() => {
    if (!narrow || !box.current || !current) return;
    const col = box.current.querySelector(`[data-round="${current}"]`);
    if (col) box.current.scrollLeft = Math.max(0, col.offsetLeft - 12);
  }, [narrow, current]);

  if (!rounds.length) return null;
  const nameFor = (r) => inRound(r)[0]?.round_name || `Round ${r}`;

  const settled = (ms) => ms.every((m) => m.status === 'complete' || m.status === 'bye');
  return (
    <>
    {narrow && rounds.length > 1 && <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, textAlign: 'center', marginBottom: 8 }}>Swipe sideways to follow the bracket →</div>}
    <div ref={box} style={{ display: 'flex', gap: 32, overflowX: 'auto', scrollSnapType: 'x proximity', WebkitOverflowScrolling: 'touch', padding: '4px 34px 12px 2px', alignItems: 'stretch', minHeight: 120 }}>
      {rounds.map((r, i) => {
        const ms = inRound(r);
        const cards = ms.map((m) => <MatchCard key={m.key} m={m} nameOf={nameOf} byKey={byKey} flash={changed[`${m.category_id}|${m.key}`]} champ={champ} />);
        const last = i === rounds.length - 1;
        const body = last ? cards : Array.from({ length: Math.ceil(cards.length / 2) }, (_, k) => (
          <div key={k} className={`rb-pair${settled(ms.slice(k * 2, k * 2 + 2)) ? ' rb-lit' : ''}`}>{cards.slice(k * 2, k * 2 + 2)}</div>
        ));
        return (
          <div key={r} data-round={r} style={{ flex: narrow ? '0 0 214px' : '0 0 236px', scrollSnapAlign: 'start', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: SANS, fontSize: 11, fontWeight: 700, color: DIM, textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'center', marginBottom: 10 }}>{nameFor(r)}</div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: last ? 'center' : 'stretch' }}>{body}</div>
          </div>
        );
      })}
    </div>
    </>
  );
}

// ---------- the page body ----------

export default function KnockoutEventView({ data, narrow = false, changed = {}, initialTab }) {
  const { event: rawEvent, tournament, categories = [] } = data;
  const multi = categories.length > 1;
  const [catId, setCatId] = useState((categories.find((c) => c.status === 'pools' || c.status === 'knockout') || categories[0])?.id);
  const cat = categories.find((c) => c.id === catId) || categories[0];
  // each category behaves like its own event: its status, tie-breaks and advancing places
  const event = cat ? { ...rawEvent, status: cat.status, tiebreak_order: cat.tiebreak_order, advance_per_group: cat.advance_per_group ?? rawEvent.advance_per_group } : rawEvent;
  const players = cat ? data.players.filter((p) => p.category_id === cat.id) : data.players;
  const matches = cat ? data.matches.filter((m) => m.category_id === cat.id) : data.matches;
  const tabFor = (st) => (st === 'knockout' || st === 'complete' ? 'bracket' : st === 'pools' ? 'pools' : 'players');
  const nameOf = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const hasDraw = matches.length > 0;

  const closes = event.registration_closes_at ? new Date(event.registration_closes_at) : null;
  const regOpen = rawEvent.registration_open && !(closes && Date.now() > closes.getTime()) && (categories.length ? categories.some((c) => c.status === 'draft') : rawEvent.status === 'draft');

  const tabs = [{ id: 'players', label: `Players (${players.length})` }];
  if (hasDraw) tabs.push({ id: 'pools', label: 'Pools' }, { id: 'bracket', label: 'Bracket' });

  const [tab, setTab] = useState(
    initialTab || (event.status === 'knockout' || event.status === 'complete' ? 'bracket' : event.status === 'pools' ? 'pools' : 'players')
  );
  const activeTab = tabs.some((t) => t.id === tab) ? tab : 'players';

  const finalMatch = [...matches.filter((m) => m.stage === 'knockout')].sort((a, b) => b.round - a.round)[0];
  const champion = event.status === 'complete' && finalMatch?.winner ? nameOf.get(finalMatch.winner) : null;
  const st = stats(matches, nameOf);
  const nm = (id) => nameOf.get(id)?.name || 'Player';
  const mine = champion ? st.drives.filter((d) => d.p === champion.id) : [];
  const bestDrive = [...mine].sort((a, b) => b.x - a.x)[0];
  let podium = [];
  if (champion) {
    const lw = event.lower_wins; const tb = event.tiebreak_order || [];
    const labels = [...new Set(players.map((p) => p.group_label).filter(Boolean))];
    const standings = Object.fromEntries(labels.map((l) => [l, computeStandings(players.filter((p) => p.group_label === l).map((p) => p.id), matches.filter((m) => m.stage === 'pool' && m.group_label === l), { lowerWins: lw, tiebreakOrder: tb })]));
    podium = finishingOrder({ players, knockoutMatches: matches.filter((m) => m.stage === 'knockout').map((m) => ({ ...m, roundName: m.round_name })), standings, lowerWins: lw, tiebreakOrder: tb }).order;
  }
  const route = champion ? matches.filter((m) => m.stage === 'knockout' && m.status === 'complete' && m.winner === champion.id).sort((a, b) => a.round - b.round).map((m) => m.round_name) : [];
  const live = event.status === 'pools' || event.status === 'knockout';
  const startText = when(event.starts_at, event.timezone);

  return (
    <div style={{ maxWidth: narrow ? 640 : 920, margin: '0 auto', padding: '32px 18px 80px' }}>
      <style jsx global>{`
        @keyframes rbPulse { 0% { box-shadow: 0 0 0 3px rgba(255,0,144,0.9); } 100% { box-shadow: 0 0 0 0 rgba(255,0,144,0); } }
        .rb-pulse { animation: rbPulse 2.5s ease-out; }
        @keyframes rbLive { 50% { opacity: 0.25; } }
        .rb-live { animation: rbLive 1.4s ease-in-out infinite; }
        @keyframes rbShine { 0% { box-shadow: 0 0 0 rgba(255,0,144,0); } 40% { box-shadow: 0 0 36px rgba(255,0,144,0.45); } 100% { box-shadow: 0 0 14px rgba(255,0,144,0.15); } }
        @keyframes rbRise { from { transform: scaleY(0); } to { transform: scaleY(1); } }
        .rb-rise { transform-origin: bottom; animation: rbRise 0.7s cubic-bezier(.2,.8,.2,1) both; }
        .rb-shine { animation: rbShine 2.4s ease-out 1; box-shadow: 0 0 14px rgba(255,0,144,0.15); }
        .rb-pair { position: relative; flex: 1; display: flex; flex-direction: column; justify-content: space-around; gap: 14px; padding: 7px 0; }
        .rb-pair::after { content: ''; position: absolute; right: -16px; top: 25%; bottom: 25%; width: 16px; border: 2px solid #3a3a3a; border-left: none; border-radius: 0 8px 8px 0; }
        .rb-pair::before { content: ''; position: absolute; right: -32px; top: 50%; width: 16px; border-top: 2px solid #3a3a3a; }
        .rb-lit::after, .rb-lit::before { border-color: #ff0090; }
      `}</style>

      {tournament && (
        <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>{tournament.name}</div>
      )}
      <h1 style={{ fontFamily: DISP, fontSize: 30, color: TXT, letterSpacing: 1, textAlign: 'center', marginBottom: 4, fontWeight: 400 }}>{event.name}</h1>
      <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, textAlign: 'center' }}>{event.location_name || ''}</div>
      {startText && <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, textAlign: 'center', marginTop: 6 }}>{startText}</div>}
      <div style={{ fontFamily: SANS, fontSize: 11, fontWeight: 700, color: live || regOpen ? ORG : MUT, textAlign: 'center', marginTop: 8, textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {live && <span className="rb-live" style={{ marginRight: 6 }}>●</span>}{statusLabel(event, regOpen)}
      </div>
      <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, textAlign: 'center', marginTop: 4 }}>{ruleText(event)}</div>

      {champion && <Podium order={podium} nameOf={nameOf} drives={st.drives} route={route} />}

      {live && (st.next.length > 0 || st.last) && (
        <div style={{ margin: '18px auto', maxWidth: 640, display: 'grid', gap: 8 }}>
          {st.last && <div style={{ fontFamily: SANS, fontSize: 12, color: MUT, textAlign: 'center' }}>Latest: <b style={{ color: TXT }}>{nm(st.last.winner || st.last.player_a)}</b> {st.last.winner ? 'beat' : 'drew with'} {nm(st.last.winner === st.last.player_a ? st.last.player_b : st.last.winner ? st.last.player_a : st.last.player_b)} <b style={{ color: ORG }}>{fmt(st.last.score_a)} – {fmt(st.last.score_b)}</b></div>}
          {st.next.length > 0 && (
            <div style={{ background: BG3, border: `1px solid ${BDR}`, borderRadius: 10, padding: '10px 14px' }}>
              <div style={{ fontFamily: SANS, fontSize: 10, color: ORG, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, marginBottom: 6 }}>Up next</div>
              {st.next.map((m) => <div key={m.key} style={{ fontFamily: SANS, fontSize: 14, color: TXT, padding: '3px 0' }}>{nm(m.player_a)} <span style={{ color: DIM }}>vs</span> {nm(m.player_b)} <span style={{ color: DIM, fontSize: 11 }}>· {m.round_name || `Group ${m.group_label}`}</span></div>)}
            </div>
          )}
        </div>
      )}

      {regOpen && <div style={{ maxWidth: 640, margin: '22px auto' }}><SignupForm event={event} categories={categories} /></div>}
      {!regOpen && event.status === 'draft' && (
        <div style={{ maxWidth: 640, margin: '22px auto', border: `1px solid ${BDR}`, borderRadius: 8, padding: 14, textAlign: 'center', fontFamily: SANS, fontSize: 13, color: DIM }}>
          Registration is closed. The draw will appear here once it has been made.
        </div>
      )}

      {multi && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '18px 0 0', paddingBottom: 4 }}>
          {categories.map((c) => {
            const on = c.id === cat?.id;
            const n = data.players.filter((p) => p.category_id === c.id).length;
            return (
              <button key={c.id} onClick={() => { setCatId(c.id); setTab(tabFor(c.status)); }}
                style={{ flex: '0 0 auto', background: on ? ORG : 'none', color: on ? '#fff' : MUT, border: `1px solid ${on ? ORG : BDR}`, borderRadius: 20, padding: '6px 14px', cursor: 'pointer', fontFamily: SANS, fontSize: 12, fontWeight: 700 }}>
                {c.name} <span style={{ opacity: 0.7 }}>({n})</span>
              </button>
            );
          })}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, margin: '22px 0 14px', borderBottom: `1px solid ${BDR}` }}>
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ background: 'none', border: 'none', borderBottom: `2px solid ${activeTab === t.id ? ORG : 'transparent'}`, color: activeTab === t.id ? TXT : MUT, padding: '8px 4px', cursor: 'pointer', fontFamily: SANS, fontSize: 13, fontWeight: 700 }}>
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'players' && <div style={{ maxWidth: 640 }}><PlayersTab players={players} hasDraw={hasDraw} /></div>}
      {activeTab === 'pools' && <div style={{ maxWidth: 640 }}><PoolsTab players={players} matches={matches} event={event} nameOf={nameOf} changed={changed} /></div>}
      {activeTab === 'bracket' && <BracketTab matches={matches} nameOf={nameOf} changed={changed} narrow={narrow} champ={champion?.id} />}
    </div>
  );
}

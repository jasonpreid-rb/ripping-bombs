// components/KnockoutEventView.jsx
// Presentational view for a knockout event: sign-up, players, pool tables and the bracket.
// No data fetching here; pages/k/[slug].jsx loads the data and passes it in.
import { useMemo, useState } from 'react';
import { TXT, MUT, ORG, BG3, BDR, DIM, SANS, DISP } from '../lib/constants';
import { Card, Btn } from './UI';
import { computeStandings } from '../lib/knockoutStandings';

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

function SignupForm({ event }) {
  const [f, setF] = useState({ name: '', handle: '', email: '', website: '', privacy: false });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit() {
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      const res = await fetch('/api/knockout/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id, name: f.name, handle: f.handle, email: f.email, website: f.website, privacyAccepted: f.privacy,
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
      <Card>
        <div style={{ fontFamily: DISP, fontSize: 18, color: TXT, marginBottom: 6, fontWeight: 400 }}>You&apos;re on the list</div>
        <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, lineHeight: 1.6 }}>
          The organizer will confirm your entry. Once confirmed, your name appears under Players.
        </div>
      </Card>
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
          <label style={labelStyle}>Social handle (optional if you give an email)</label>
          <input style={inputStyle(errors.handle || errors.contact)} value={f.handle} onChange={set('handle')} placeholder="@yourhandle" autoCapitalize="none" />
          {errors.handle && <div style={errStyle}>{errors.handle}</div>}
        </div>
        <div>
          <label style={labelStyle}>Email (optional if you give a handle)</label>
          <input style={inputStyle(errors.email || errors.contact)} type="email" value={f.email} onChange={set('email')} autoComplete="email" />
          {errors.email && <div style={errStyle}>{errors.email}</div>}
          {errors.contact && <div style={errStyle}>{errors.contact}</div>}
        </div>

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
            <div key={m.key} className={changed[m.key] ? 'rb-pulse' : undefined}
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

function MatchCard({ m, nameOf, byKey, flash }) {
  const complete = m.status === 'complete';
  const side = (id, src, score, attempts) => {
    const p = id ? nameOf.get(id) : null;
    const isWinner = Boolean(m.winner) && id === m.winner;
    const showAttempts = complete && Array.isArray(attempts) && attempts.length > 1;
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '7px 10px', borderLeft: `3px solid ${isWinner ? ORG : 'transparent'}` }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: SANS, fontSize: 13, fontWeight: isWinner ? 700 : 400, color: p ? (isWinner ? TXT : MUT) : DIM, fontStyle: p ? 'normal' : 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {p ? p.name : slotLabel(src, byKey)}
          </div>
          {showAttempts && <div style={{ fontFamily: SANS, fontSize: 10, color: DIM }}>{attempts.map(fmt).join(' · ')}</div>}
        </div>
        {complete && <span style={{ fontFamily: SANS, fontSize: 14, fontWeight: 700, color: isWinner ? ORG : MUT }}>{fmt(score)}</span>}
      </div>
    );
  };

  return (
    <div className={flash ? 'rb-pulse' : undefined}
      style={{ background: BG3, border: `1px solid ${BDR}`, borderRadius: 8, overflow: 'hidden', transition: 'border-color .4s' }}>
      {side(m.player_a, m.source_a, m.score_a, m.attempts_a)}
      <div style={{ borderTop: `1px solid ${BDR}` }} />
      {side(m.player_b, m.source_b, m.score_b, m.attempts_b)}
    </div>
  );
}

function BracketTab({ matches, nameOf, changed, narrow }) {
  const ko = matches.filter((m) => m.stage === 'knockout');
  const rounds = [...new Set(ko.map((m) => m.round))].sort((a, b) => a - b);
  const inRound = (r) => ko.filter((m) => m.round === r).sort((a, b) => a.slot - b.slot);
  const byKey = new Map(ko.map((m) => [m.key, m]));
  const [sel, setSel] = useState(() => rounds.find((r) => inRound(r).some((m) => m.status === 'pending')) ?? rounds[rounds.length - 1]);

  if (!rounds.length) return null;
  const nameFor = (r) => inRound(r)[0]?.round_name || `Round ${r}`;

  if (narrow) {
    const active = rounds.includes(sel) ? sel : rounds[0];
    return (
      <>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 12 }}>
          {rounds.map((r) => (
            <button key={r} onClick={() => setSel(r)}
              style={{ flex: '0 0 auto', background: active === r ? ORG : 'none', color: active === r ? '#fff' : MUT, border: `1px solid ${active === r ? ORG : BDR}`, borderRadius: 20, padding: '6px 14px', cursor: 'pointer', fontFamily: SANS, fontSize: 12, fontWeight: 700 }}>
              {nameFor(r)}
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {inRound(active).map((m) => <MatchCard key={m.key} m={m} nameOf={nameOf} byKey={byKey} flash={changed[m.key]} />)}
        </div>
      </>
    );
  }

  return (
    <div style={{ display: 'flex', gap: 18, overflowX: 'auto', paddingBottom: 10, alignItems: 'stretch' }}>
      {rounds.map((r) => (
        <div key={r} style={{ flex: '0 0 220px', display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontFamily: SANS, fontSize: 11, fontWeight: 700, color: DIM, textTransform: 'uppercase', letterSpacing: 0.7, textAlign: 'center', marginBottom: 10 }}>{nameFor(r)}</div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', gap: 12 }}>
            {inRound(r).map((m) => <MatchCard key={m.key} m={m} nameOf={nameOf} byKey={byKey} flash={changed[m.key]} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------- the page body ----------

export default function KnockoutEventView({ data, narrow = false, changed = {}, initialTab }) {
  const { event, tournament, players, matches } = data;
  const nameOf = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const hasDraw = matches.length > 0;

  const closes = event.registration_closes_at ? new Date(event.registration_closes_at) : null;
  const regOpen = event.status === 'draft' && event.registration_open && !(closes && Date.now() > closes.getTime());

  const tabs = [{ id: 'players', label: `Players (${players.length})` }];
  if (hasDraw) tabs.push({ id: 'pools', label: 'Pools' }, { id: 'bracket', label: 'Bracket' });

  const [tab, setTab] = useState(
    initialTab || (event.status === 'knockout' || event.status === 'complete' ? 'bracket' : event.status === 'pools' ? 'pools' : 'players')
  );
  const activeTab = tabs.some((t) => t.id === tab) ? tab : 'players';

  const finalMatch = [...matches.filter((m) => m.stage === 'knockout')].sort((a, b) => b.round - a.round)[0];
  const champion = event.status === 'complete' && finalMatch?.winner ? nameOf.get(finalMatch.winner) : null;
  const live = event.status === 'pools' || event.status === 'knockout';
  const startText = when(event.starts_at, event.timezone);

  return (
    <div style={{ maxWidth: narrow ? 640 : 920, margin: '0 auto', padding: '32px 18px 80px' }}>
      <style jsx global>{`
        @keyframes rbPulse { 0% { box-shadow: 0 0 0 3px rgba(255,0,144,0.9); } 100% { box-shadow: 0 0 0 0 rgba(255,0,144,0); } }
        .rb-pulse { animation: rbPulse 2.5s ease-out; }
      `}</style>

      {tournament && (
        <div style={{ fontFamily: SANS, fontSize: 11, color: DIM, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>{tournament.name}</div>
      )}
      <h1 style={{ fontFamily: DISP, fontSize: 30, color: TXT, letterSpacing: 1, textAlign: 'center', marginBottom: 4, fontWeight: 400 }}>{event.name}</h1>
      <div style={{ fontFamily: SANS, fontSize: 13, color: MUT, textAlign: 'center' }}>{event.location_name || ''}</div>
      {startText && <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, textAlign: 'center', marginTop: 6 }}>{startText}</div>}
      <div style={{ fontFamily: SANS, fontSize: 11, fontWeight: 700, color: live || regOpen ? ORG : MUT, textAlign: 'center', marginTop: 8, textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {live && <span style={{ marginRight: 6 }}>●</span>}{statusLabel(event, regOpen)}
      </div>
      <div style={{ fontFamily: SANS, fontSize: 12, color: DIM, textAlign: 'center', marginTop: 4 }}>{ruleText(event)}</div>

      {champion && (
        <div style={{ margin: '22px 0', border: `1px solid ${ORG}`, borderRadius: 10, padding: '16px', textAlign: 'center', background: 'rgba(255,0,144,0.08)' }}>
          <div style={{ fontFamily: SANS, fontSize: 11, color: ORG, textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700 }}>Champion</div>
          <div style={{ fontFamily: DISP, fontSize: 28, color: TXT, marginTop: 4, fontWeight: 400 }}>{champion.name}</div>
          {champion.handle && <div style={{ fontFamily: SANS, fontSize: 13, color: MUT }}>@{champion.handle}</div>}
        </div>
      )}

      {regOpen && <div style={{ maxWidth: 640, margin: '22px auto' }}><SignupForm event={event} /></div>}
      {!regOpen && event.status === 'draft' && (
        <div style={{ maxWidth: 640, margin: '22px auto', border: `1px solid ${BDR}`, borderRadius: 8, padding: 14, textAlign: 'center', fontFamily: SANS, fontSize: 13, color: DIM }}>
          Registration is closed. The draw will appear here once it has been made.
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
      {activeTab === 'bracket' && <BracketTab matches={matches} nameOf={nameOf} changed={changed} narrow={narrow} />}
    </div>
  );
}

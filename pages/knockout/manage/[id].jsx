// pages/knockout/manage/[id].jsx
// Organizer screen for one event: approve players, track payment, make each category's draw, enter scores.
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { TXT, MUT, ORG, BG3, BDR, DIM, SANS, DISP } from '../../../lib/constants';
import { Card } from '../../../components/UI';
import VenueBanner, { useVenueBrand } from '../../../components/VenueBanner';

const input = { background: BG3, color: TXT, fontFamily: SANS, fontSize: 14, border: `1px solid ${BDR}`, borderRadius: 8, padding: '8px 10px', boxSizing: 'border-box' };
const lbl = { fontFamily: SANS, fontSize: 12, color: MUT, margin: '14px 0 6px' };
const txt = { fontFamily: SANS, fontSize: 13, color: MUT };
const pill = (on, solid) => ({ fontFamily: SANS, fontSize: 12, color: solid ? '#fff' : on ? ORG : DIM, background: solid ? ORG : 'none', border: `1px solid ${on || solid ? ORG : BDR}`, borderRadius: 20, padding: '3px 11px', cursor: 'pointer', marginLeft: 6 });
const head = { fontFamily: DISP, fontWeight: 400, color: TXT, margin: 0 };

async function call(method, path, token, body) {
  const res = await fetch(`/api/knockout/${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error([data.error, ...Object.values(data.details || {})].filter(Boolean).join(': ') || 'Something went wrong');
    e.status = res.status;
    throw e;
  }
  return data;
}

function MatchRow({ m, nameOf, n, unit, busy, onSave }) {
  const fill = (arr) => Array.from({ length: n }, (_, i) => arr?.[i] ?? '');
  const [a, setA] = useState(fill(m.attempts_a));
  const [b, setB] = useState(fill(m.attempts_b));
  const done = m.status === 'complete';
  const nums = (arr) => arr.filter((x) => x !== '').map(Number);
  const side = (id, vals, set, score) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 0' }}>
      <span style={{ flex: 1, fontFamily: SANS, fontSize: 14, color: m.winner && m.winner === id ? ORG : TXT, fontWeight: m.winner === id ? 700 : 400 }}>{nameOf(id)}</span>
      {vals.map((v, i) => <input key={i} style={{ ...input, width: 66 }} type="number" min="0" step="any" aria-label={`${nameOf(id)} attempt ${i + 1}`} value={v} onChange={(e) => set(vals.map((x, j) => (j === i ? e.target.value : x)))} />)}
      {done && <b style={{ fontFamily: DISP, fontWeight: 400, color: ORG, width: 52, textAlign: 'right' }}>{score}</b>}
    </div>
  );
  if (!m.player_a || !m.player_b) return <div style={{ ...txt, padding: '6px 0' }}>Waiting for earlier rounds</div>;
  return (
    <div style={{ border: `1px solid ${BDR}`, borderRadius: 9, padding: '6px 12px', marginBottom: 8 }}>
      {side(m.player_a, a, setA, m.score_a)}
      {side(m.player_b, b, setB, m.score_b)}
      <div style={{ textAlign: 'right', paddingBottom: 4 }}>
        <span style={{ ...txt, fontSize: 11, marginRight: 6 }}>{unit}</span>
        <button style={pill(true, !done)} disabled={busy || !nums(a).length || !nums(b).length} onClick={() => onSave(m.key, nums(a), nums(b))}>{done ? 'Correct result' : 'Save result'}</button>
      </div>
    </div>
  );
}

// Works out the podium from a category's knockout matches. Returns null when there is no finished final.
function podiumOf(ms) {
  const isThird = (m) => /third|3rd|bronze/i.test(m.round_name || '');
  const ko = ms.filter((m) => m.stage !== 'pool' && m.player_a && m.player_b);
  const main = ko.filter((m) => !isThird(m));
  if (!main.length) return null;
  const top = Math.max(...main.map((m) => m.round));
  const final = main.filter((m) => m.round === top).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0))[0];
  if (!final || final.status !== 'complete' || !final.winner) return null;
  const other = (m) => (m.winner === m.player_a ? m.player_b : m.player_a);
  const score = (m, id) => (id === m.player_a ? m.score_a : m.score_b);
  let thirds = [];
  const playoff = ko.find((m) => isThird(m) && m.status === 'complete' && m.winner);
  if (playoff) thirds = [playoff.winner];
  else thirds = main.filter((m) => m.round === top - 1 && m.status === 'complete' && m.winner).map(other);
  return { first: final.winner, second: other(final), thirds, finalScores: { first: score(final, final.winner), second: score(final, other(final)) }, rounds: main };
}

function Celebration({ cat, ms, nameOf, unit, link, onCopy }) {
  const p = podiumOf(ms);
  const k = `ko_celebrated_${cat.id}`;
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    try {
      if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); setBurst(true); const t = setTimeout(() => setBurst(false), 4500); return () => clearTimeout(t); }
    } catch { /* storage unavailable: skip the confetti */ }
    return undefined;
  }, [k]);

  if (!p) return <div style={{ ...txt, margin: '14px 0', color: ORG }}>🏆 {cat.name} is complete.</div>;

  const steps = [
    { place: 2, names: [p.second], h: 84, color: '#c9ccd1', delay: '.35s' },
    { place: 1, names: [p.first], h: 120, color: '#ffd24a', delay: '.6s' },
    { place: 3, names: p.thirds, h: 62, color: '#cd7f32', delay: '.1s' },
  ].filter((s) => s.names.length);
  const rounds = [...new Set(p.rounds.map((m) => m.round))].sort((a, b) => a - b);
  const confetti = Array.from({ length: 22 }, (_, i) => ({ left: (i * 37) % 100, delay: ((i * 13) % 10) / 10, dur: 2.2 + ((i * 7) % 10) / 10, color: ['#FF0090', '#ffd24a', '#ffffff', '#7dd3fc'][i % 4] }));

  return (
    <div className="ko-cele" style={{ position: 'relative', overflow: 'hidden', margin: '16px 0 6px', border: `1px solid ${ORG}`, borderRadius: 12, padding: '22px 16px 18px', background: `linear-gradient(160deg, rgba(255,0,144,0.20), ${BG3} 60%)`, textAlign: 'center' }}>
      <style>{`
        @keyframes ko-pop { 0% { opacity: 0; transform: scale(.7) translateY(10px); } 60% { transform: scale(1.06); } 100% { opacity: 1; transform: none; } }
        @keyframes ko-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
        @keyframes ko-fall { 0% { transform: translateY(-20px) rotate(0); opacity: 1; } 100% { transform: translateY(330px) rotate(540deg); opacity: 0; } }
        .ko-cele .pop { animation: ko-pop .7s cubic-bezier(.2,.8,.2,1) both; }
        .ko-cele .grow { transform-origin: bottom; animation: ko-grow .6s cubic-bezier(.2,.8,.2,1) both; }
        .ko-cele .bit { position: absolute; top: 0; width: 7px; height: 12px; border-radius: 2px; animation: ko-fall linear both; pointer-events: none; }
        @media (prefers-reduced-motion: reduce) { .ko-cele .pop, .ko-cele .grow { animation: none; } .ko-cele .bit { display: none; } }
      `}</style>
      {burst && confetti.map((c, i) => <span key={i} className="bit" style={{ left: `${c.left}%`, background: c.color, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s` }} />)}

      <div className="pop" style={{ fontSize: 40, lineHeight: 1 }}>🏆</div>
      <div className="pop" style={{ fontFamily: SANS, fontSize: 11, letterSpacing: 3, color: ORG, margin: '8px 0 2px', animationDelay: '.1s' }}>{cat.name.toUpperCase()} CHAMPION</div>
      <div className="pop" style={{ fontFamily: DISP, fontSize: 'clamp(30px, 8vw, 44px)', color: TXT, lineHeight: 1.05, animationDelay: '.2s' }}>{nameOf(p.first)}</div>
      {p.finalScores.first != null && <div className="pop" style={{ ...txt, marginTop: 4, animationDelay: '.3s' }}>Won the final {p.finalScores.first}{p.finalScores.second != null ? ` – ${p.finalScores.second}` : ''} {unit}</div>}

      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 8, margin: '22px auto 4px', maxWidth: 460 }}>
        {steps.map((s) => (
          <div key={s.place} style={{ flex: 1, minWidth: 0 }}>
            <div className="pop" style={{ animationDelay: s.delay, fontFamily: SANS, fontSize: 13, color: TXT, fontWeight: s.place === 1 ? 700 : 400, padding: '0 2px 6px', overflowWrap: 'anywhere' }}>{s.names.map(nameOf).join(' & ')}</div>
            <div className="grow" style={{ animationDelay: s.delay, height: s.h, background: `linear-gradient(180deg, ${s.color}, ${s.color}99)`, borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 8, fontFamily: DISP, fontSize: 30, color: '#111' }}>{s.place}</div>
          </div>
        ))}
      </div>
      {p.thirds.length > 1 && <div style={{ ...txt, fontSize: 11 }}>Joint 3rd: both losing semi-finalists</div>}

      <div style={{ ...lbl, textAlign: 'left', margin: '22px 0 8px' }}>Knockout bracket</div>
      <div style={{ display: 'flex', gap: 14, overflowX: 'auto', textAlign: 'left', paddingBottom: 6 }}>
        {rounds.map((r) => {
          const col = p.rounds.filter((m) => m.round === r).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
          return (
            <div key={r} style={{ minWidth: 170, flex: '1 0 170px', display: 'flex', flexDirection: 'column', justifyContent: 'space-around', gap: 8 }}>
              <div style={{ ...txt, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 }}>{col[0].round_name || `Round ${r}`}</div>
              {col.map((m) => (
                <div key={m.id || m.key} style={{ border: `1px solid ${BDR}`, borderRadius: 8, background: 'rgba(0,0,0,.22)' }}>
                  {[['player_a', 'score_a'], ['player_b', 'score_b']].map(([pk, sk], i) => (
                    <div key={pk} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 10px', borderTop: i ? `1px solid ${BDR}` : 'none', fontFamily: SANS, fontSize: 13, color: m.winner === m[pk] ? ORG : TXT, fontWeight: m.winner === m[pk] ? 700 : 400 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nameOf(m[pk])}</span>
                      <span>{m[sk] ?? ''}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        <a href={link} target="_blank" rel="noreferrer" style={{ ...pill(true, true), marginLeft: 0, padding: '9px 18px', fontSize: 13, textDecoration: 'none' }}>View public page</a>
        <button style={{ ...pill(true), marginLeft: 0, padding: '9px 18px', fontSize: 13 }} onClick={onCopy}>Copy share link</button>
      </div>
    </div>
  );
}

export default function ManageEvent() {
  const { id } = useRouter().query;
  const [token, setToken] = useState(null);
  const [orgInfo, setOrgInfo] = useState(null);
  const brand = useVenueBrand(orgInfo?.id);
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState({ t: '', ok: false });
  const [busy, setBusy] = useState(false);
  const [requirePaid, setRequirePaid] = useState(false);
  const [walk, setWalk] = useState({ name: '', handle: '', email: '', gender: 'male', age: '', hcp: '', country: '', categoryId: '' });

  useEffect(() => { try { const s = JSON.parse(localStorage.getItem('ko_session') || sessionStorage.getItem('ko_session') || 'null'); setOrgInfo(s?.org || null); setToken(s?.token || ''); } catch { setToken(''); } }, []);
  const fail = (e) => setMsg({ t: e.status === 401 ? 'Your session has ended. Sign in again on the dashboard.' : e.message, ok: false });
  const load = useCallback(async () => { try { setData(await call('GET', `manage-event?eventId=${id}`, token)); } catch (e) { fail(e); } }, [id, token]);
  useEffect(() => { if (id && token) load(); }, [id, token, load]);

  async function act(path, body, ok) {
    setBusy(true); setMsg({ t: '', ok: false });
    try { const out = await call('POST', path, token, { eventId: id, ...body }); await load(); if (ok) setMsg({ t: ok, ok: true }); return out; }
    catch (e) { fail(e); } finally { setBusy(false); }
  }
  const reg = (action, r, extra) => act('registration-action', { action, registrationId: r.id, ...extra });
  async function save(c, key, attemptsA, attemptsB) {
    const out = await act('save-result', { categoryId: c.id, matchKey: key, attemptsA, attemptsB }, 'Result saved');
    if (!out) return;
    const lb = out.leaderboard;
    const parts = ['Result saved'];
    if (out.tieWarnings?.length) parts.push(`A tie was flagged in ${c.name}`);
    if (out.status === 'complete') parts.push(`🏆 ${c.name} is complete. The podium and bracket are below`);
    if (lb?.error) parts.push(lb.error); else if (lb?.skipped) parts.push(lb.skipped); else if (lb?.published != null) parts.push(`${lb.published} results published to the leaderboards`);
    setMsg({ t: parts.join('. '), ok: !lb?.error });
  }
  async function addWalk(e) {
    e.preventDefault();
    const num = (v) => (v === '' ? undefined : Number(v));
    const hcp = walk.hcp === '' ? 18 : num(walk.hcp);
    const cat = walk.categoryId || data.categories.find((c) => c.status === 'draft')?.id;
    const out = await act('registration-action', { action: 'add', categoryId: cat, name: walk.name, handle: walk.handle, email: walk.email, gender: walk.gender, age: num(walk.age), hcp, country: walk.country }, 'Player added');
    if (out) { setWalk({ ...walk, name: '', handle: '', email: '', age: '', hcp: '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  const shell = (inner) => <><Head><title>Manage event | Ripping Bombs</title><meta name="robots" content="noindex" /></Head><div style={{ maxWidth: 760, margin: '0 auto', padding: '28px 18px 80px' }}>{inner}</div></>;
  if (token === null) return null;
  if (!token) return shell(<Card><div style={txt}>Sign in on the <a href="/knockout/dashboard" style={{ color: ORG }}>knockout dashboard</a> first, then open your event from there.</div></Card>);
  if (!data) return shell(<><a href="/knockout/dashboard" style={{ color: ORG, fontFamily: SANS, fontSize: 13 }}>← All events</a><div style={{ ...txt, marginTop: 16 }}>{msg.t || 'Loading event…'}</div></>);

  const { event: ev, categories, registrations, players, matches } = data;
  const nameOf = (pid) => players.find((p) => p.id === pid)?.name || '—';
  const link = `${window.location.origin}/k/${ev.slug}`;
  const draftCats = categories.filter((c) => c.status === 'draft');
  const label = (m) => (m.stage === 'pool' ? (/group/i.test(m.group_label) ? m.group_label : `Group ${m.group_label}`) : m.round_name || `Round ${m.round}`);

  return shell(
    <>
      <a href="/knockout/dashboard" style={{ color: ORG, fontFamily: SANS, fontSize: 13 }}>← All events</a>
      <VenueBanner brand={brand} name={orgInfo?.name} style={{ marginTop: 12 }} />
      <h1 style={{ ...head, fontSize: 28, margin: '10px 0 4px' }}>{ev.name}</h1>
      <div style={txt}>Sign-up link: <a href={link} target="_blank" rel="noreferrer" style={{ color: ORG }}>{link}</a> <a onClick={() => navigator.clipboard?.writeText(link).then(() => setMsg({ t: 'Link copied', ok: true }))} style={{ color: ORG, cursor: 'pointer', marginLeft: 8 }}>Copy</a></div>
      {msg.t && <div role="status" style={{ fontFamily: SANS, fontSize: 13, color: msg.ok ? ORG : '#f87171', margin: '12px 0' }}>{msg.t}</div>}

      {categories.map((c) => {
        const regs = registrations.filter((r) => r.category_id === c.id && r.status !== 'rejected').sort((x, y) => (x.status === 'pending' ? 0 : 1) - (y.status === 'pending' ? 0 : 1));
        const approved = regs.filter((r) => r.status === 'approved').length;
        const ms = matches.filter((m) => m.category_id === c.id).sort((x, y) => (x.stage === y.stage ? (x.stage === 'pool' ? String(x.group_label).localeCompare(String(y.group_label)) || x.round - y.round : x.round - y.round || (x.slot ?? 0) - (y.slot ?? 0)) : x.stage === 'pool' ? -1 : 1));
        const groups = [...new Set(ms.map(label))];
        const locked = c.status !== 'draft';
        const started = ms.some((m) => m.status === 'complete');
        return (
          <div key={c.id} style={{ marginTop: 20 }}>
            <Card>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ ...head, fontSize: 20 }}>{c.name}</h2>
                <span style={txt}>{approved} confirmed{c.max_players ? ` of ${c.max_players}` : ''} · {c.status === 'draft' ? 'not drawn' : c.status}</span>
              </div>

              {c.status === 'complete' && <Celebration cat={c} ms={ms} nameOf={nameOf} unit={ev.distance_unit} link={link} onCopy={() => navigator.clipboard?.writeText(link).then(() => setMsg({ t: 'Link copied', ok: true }))} />}

              <div style={lbl}>Players{locked && ' (roster locked after the draw)'}</div>
              {!regs.length && <div style={{ ...txt, color: DIM }}>No sign-ups yet.</div>}
              {regs.map((r) => (
                <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 0', borderBottom: `1px solid ${BDR}` }}>
                  <span style={{ fontFamily: SANS, fontSize: 14, color: TXT }}>{r.name}<span style={{ ...txt, fontSize: 11, marginLeft: 8 }}>{r.handle ? `@${String(r.handle).replace(/^@/, '')}` : r.email}</span></span>
                  <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    {locked ? <span style={{ ...txt, marginLeft: 6 }}>Confirmed</span> : (
                      <span role="group" aria-label={`Status for ${r.name}`} style={{ display: 'inline-flex', border: `1px solid ${BDR}`, borderRadius: 20, overflow: 'hidden' }}>
                        {[['pending', 'Pending'], ['approved', 'Approved']].map(([st, t]) => (
                          <button key={st} aria-pressed={r.status === st} disabled={busy || r.status === st} onClick={() => reg(st === 'approved' ? 'approve' : 'pending', r)} style={{ fontFamily: SANS, fontSize: 12, padding: '5px 13px', border: 'none', cursor: r.status === st ? 'default' : 'pointer', background: r.status === st ? ORG : 'none', color: r.status === st ? '#fff' : MUT, transition: 'background-color .2s ease, color .2s ease' }}>{t}</button>
                        ))}
                      </span>
                    )}
                    {!locked && <button style={{ ...pill(false), marginLeft: 0 }} disabled={busy} onClick={() => reg('reject', r)}>Reject</button>}
                    <button style={{ ...pill(r.paid), marginLeft: 0 }} disabled={busy} aria-pressed={r.paid} onClick={() => reg(r.paid ? 'unpaid' : 'paid', r)}>{r.paid ? '✓ Paid' : 'Mark paid'}</button>
                  </span>
                </div>
              ))}

              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 14, flexWrap: 'wrap' }}>
                {!started && c.status !== 'complete' && <button style={{ ...pill(true, true), marginLeft: 0, padding: '8px 18px', fontSize: 14, opacity: approved < 2 ? 0.5 : 1 }} disabled={busy || approved < 2} onClick={() => act('generate-draw', { categoryId: c.id, requirePaid }, `Draw made for ${c.name}`)}>{locked ? 'Redraw' : `Make the draw (${approved} players)`}</button>}
                {!started && <label style={txt}><input type="checkbox" checked={requirePaid} onChange={(e) => setRequirePaid(e.target.checked)} /> Only players marked paid</label>}
                {approved < 2 && !locked && <span style={{ ...txt, color: DIM }}>Confirm at least 2 players to draw.</span>}
              </div>

              {groups.map((g) => (
                <div key={g}>
                  <div style={lbl}>{g}{ev.attempts_per_player > 1 ? ` · ${ev.attempts_per_player} attempts each` : ''}</div>
                  {ms.filter((m) => label(m) === g).map((m) => <MatchRow key={`${m.id}-${m.status}-${m.score_a}-${m.score_b}`} m={m} nameOf={nameOf} n={ev.attempts_per_player || 1} unit={ev.distance_unit} busy={busy} onSave={(k, A, B) => save(c, k, A, B)} />)}
                </div>
              ))}
            </Card>
          </div>
        );
      })}

      {draftCats.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <Card>
            <h2 style={{ ...head, fontSize: 18 }}>Add a walk-up</h2>
            <form onSubmit={addWalk} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8, marginTop: 10 }}>
              <input style={input} placeholder="Name" value={walk.name} onChange={(e) => setWalk({ ...walk, name: e.target.value })} required />
              <input style={input} placeholder="Social handle" value={walk.handle} onChange={(e) => setWalk({ ...walk, handle: e.target.value })} />
              <input style={input} type="email" placeholder="Email (required)" required value={walk.email} onChange={(e) => setWalk({ ...walk, email: e.target.value })} />
              <select style={input} value={walk.gender} onChange={(e) => setWalk({ ...walk, gender: e.target.value })}><option value="male">Male</option><option value="female">Female</option></select>
              <input style={input} type="number" placeholder="Age" value={walk.age} onChange={(e) => setWalk({ ...walk, age: e.target.value })} />
              <input style={input} type="number" step="any" placeholder="Handicap (18 if blank)" value={walk.hcp} onChange={(e) => setWalk({ ...walk, hcp: e.target.value })} />
              <input style={input} placeholder="Country" value={walk.country} onChange={(e) => setWalk({ ...walk, country: e.target.value })} />
              <select style={input} value={walk.categoryId || draftCats[0].id} onChange={(e) => setWalk({ ...walk, categoryId: e.target.value })}>{draftCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <button style={{ ...pill(true, true), marginLeft: 0, padding: '9px 14px', fontSize: 14 }} disabled={busy}>Add player</button>
            </form>
            <div style={{ ...txt, fontSize: 12, marginTop: 8 }}>Email is required. Walk-ups are confirmed straight away.</div>
          </Card>
        </div>
      )}
    </>
  );
}

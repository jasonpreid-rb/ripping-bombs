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
    if (out.status === 'complete') parts.push(out.champion ? `${c.name} is complete` : `${c.name} is complete`);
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

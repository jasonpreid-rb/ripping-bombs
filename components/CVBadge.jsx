import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ORG, DISP, SANS } from '../lib/constants';

// "CV" = Competition Verified. A drive that came from a knockout/competition event.
// Resting state: a small CV tag next to the distance.
// Rollover (desktop) / tap (phone): a glowing neon shield pops up with "Competition Verified".
// The popup is position:fixed so the leaderboard table's scroll container can never clip it.
export default function CVBadge({ e, show }) {
  const on = show !== undefined ? show : !!(e && e.compVerified);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0, below: false });
  const ref = useRef(null);
  const pointer = useRef('mouse');

  function place() {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 80), window.innerWidth - 80);
    const below = r.top < 150;
    setPos({ x, y: below ? r.bottom + 8 : r.top - 8, below });
  }

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const outside = (ev) => { if (ref.current && !ref.current.contains(ev.target)) setOpen(false); };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    document.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);

  if (!on) return null;

  return (
    <>
      <span
        ref={ref}
        role="button"
        tabIndex={0}
        aria-label="Competition Verified"
        onPointerDown={(ev) => { pointer.current = ev.pointerType; }}
        onPointerEnter={(ev) => { if (ev.pointerType === 'mouse') { place(); setOpen(true); } }}
        onPointerLeave={(ev) => { if (ev.pointerType === 'mouse') setOpen(false); }}
        onClick={(ev) => { ev.stopPropagation(); if (pointer.current !== 'mouse') { place(); setOpen((o) => !o); } }}
        onFocus={() => { place(); setOpen(true); }}
        onBlur={() => setOpen(false)}
        onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); place(); setOpen((o) => !o); } }}
        style={{
          display: 'inline-block', marginRight: 8, verticalAlign: 'middle', padding: '2px 7px', cursor: 'help',
          border: `1px solid ${ORG}`, color: ORG, fontFamily: SANS, fontSize: 10, fontWeight: 700,
          letterSpacing: 0.5, lineHeight: 1.4, textTransform: 'uppercase', whiteSpace: 'nowrap',
          boxShadow: open ? `0 0 10px ${ORG}` : 'none', transition: 'box-shadow .15s',
        }}
      >
        CV
      </span>
      {open && createPortal(
        <>
          <style>{`@keyframes rbCvPop{0%{opacity:0;transform:scale(.7)}60%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:scale(1)}}`}</style>
          <div
            aria-hidden="true"
            style={{ position: 'fixed', left: pos.x, top: pos.y, transform: pos.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)', zIndex: 2147483000, pointerEvents: 'none' }}
          >
            <div style={{ display: 'flex', flexDirection: pos.below ? 'column-reverse' : 'column', alignItems: 'center', gap: 4, animation: 'rbCvPop .22s ease-out' }}>
              <img src="/cv-shield.png" alt="" width={76} height={76} style={{ display: 'block', filter: `drop-shadow(0 0 10px ${ORG})` }} />
              <span style={{ fontFamily: DISP, fontSize: 15, letterSpacing: 1.5, color: '#fff', textShadow: `0 0 8px ${ORG}, 0 0 16px ${ORG}`, whiteSpace: 'nowrap' }}>
                COMPETITION VERIFIED
              </span>
            </div>
          </div>
        </>,
        document.body
      )}
    </>
  );
}

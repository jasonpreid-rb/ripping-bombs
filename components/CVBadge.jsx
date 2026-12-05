import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ORG, DISP, SANS } from '../lib/constants';

// "CV" = Competition Verified (a drive that came from a competition event).
// Resting state: a small CV tag. Hover (desktop) or tap (phone): a glowing shield pops up
// with "Competition Verified". The popup is drawn on <body> with position:fixed so no table,
// scroll container or sticky cell can clip or move it.
export default function CVBadge({ e, show }) {
  const on = show !== undefined ? show : !!(e && e.compVerified);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0, below: false });
  const ref = useRef(null);
  const touched = useRef(false);

  function openAt() {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 90), window.innerWidth - 90);
    const below = r.top < 150;
    setPos({ x, y: below ? r.bottom + 8 : r.top - 8, below });
    setOpen(true);
  }

  // Close when the person taps elsewhere (phone) or scrolls the page
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const outside = (ev) => { if (ref.current && !ref.current.contains(ev.target)) setOpen(false); };
    document.addEventListener('touchstart', outside, true);
    document.addEventListener('mousedown', outside, true);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('touchstart', outside, true);
      document.removeEventListener('mousedown', outside, true);
      window.removeEventListener('scroll', close, true);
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
        onTouchStart={() => { touched.current = true; }}
        onMouseEnter={() => { if (!touched.current) openAt(); }}
        onMouseLeave={() => { if (!touched.current) setOpen(false); }}
        onClick={(ev) => {
          ev.stopPropagation();
          if (touched.current) { if (open) setOpen(false); else openAt(); }
          else openAt();
        }}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); if (open) setOpen(false); else openAt(); }
          if (ev.key === 'Escape') setOpen(false);
        }}
        style={{
          display: 'inline-block', flexShrink: 0, marginRight: 8, padding: '2px 7px', cursor: 'help',
          border: `1px solid ${ORG}`, color: ORG, fontFamily: SANS, fontSize: 10, fontWeight: 700,
          letterSpacing: 0.5, lineHeight: 1.4, textTransform: 'uppercase', whiteSpace: 'nowrap',
          boxShadow: open ? `0 0 10px ${ORG}` : 'none', transition: 'box-shadow .15s',
        }}
      >
        CV
      </span>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          aria-hidden="true"
          style={{
            position: 'fixed', left: pos.x, top: pos.y, zIndex: 2147483000, pointerEvents: 'none',
            transform: pos.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
            display: 'flex', flexDirection: pos.below ? 'column-reverse' : 'column', alignItems: 'center', gap: 4,
          }}
        >
          <img src="/cv-shield.png" alt="" width={80} height={80} style={{ display: 'block', width: 80, height: 80, filter: `drop-shadow(0 0 10px ${ORG})` }} />
          <span style={{ fontFamily: DISP, fontSize: 16, letterSpacing: 1.5, color: '#fff', textShadow: `0 0 8px ${ORG}, 0 0 16px ${ORG}`, whiteSpace: 'nowrap' }}>
            COMPETITION VERIFIED
          </span>
        </div>,
        document.body
      )}
    </>
  );
}

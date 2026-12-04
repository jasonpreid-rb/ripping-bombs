// components/VenueBanner.jsx
// Venue logo + header banner for the knockout pages (dashboard, manage, public sign-up page).
// It reuses the logo (clubs.avatarUrl) and header (clubs.headerUrl) the venue already has,
// so there is nothing new to upload. Renders nothing if the venue has neither.
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { BG2, BDR, TXT, MUT, DISP, SANS } from '../lib/constants';

// Only ever render an https image URL.
export function safeImageUrl(raw) {
  const v = (raw || '').trim();
  if (!v) return null;
  try { const u = new URL(v); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
}

// Loads { avatarUrl, headerUrl } for a venue account. Gives up after 8s so it can never block a page.
export function useVenueBrand(orgId) {
  const [brand, setBrand] = useState(null);
  useEffect(() => {
    if (!orgId) return undefined;
    let alive = true;
    const timeout = new Promise((resolve) => setTimeout(() => resolve({ data: null }), 8000));
    Promise.race([Promise.resolve(supabase.from('clubs').select('avatarUrl, headerUrl').eq('id', orgId).maybeSingle()), timeout])
      .then((res) => { if (alive && res?.data) setBrand(res.data); })
      .catch(() => {});
    return () => { alive = false; };
  }, [orgId]);
  return brand;
}

// brand: { avatarUrl, headerUrl } (from useVenueBrand, or from server props on the public page)
export default function VenueBanner({ brand, name, sub, style }) {
  const [headerOk, setHeaderOk] = useState(true);
  const [logoOk, setLogoOk] = useState(true);
  const header = headerOk ? safeImageUrl(brand?.headerUrl) : null;
  const logo = logoOk ? safeImageUrl(brand?.avatarUrl) : null;
  if (!header && !logo) return null;

  const identity = (size, onImage) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
      {logo && <img src={logo} alt={name || 'Venue logo'} onError={() => setLogoOk(false)} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, background: 'rgba(14,14,14,0.55)', border: onImage ? '1px solid rgba(255,255,255,0.3)' : `1px solid ${BDR}` }} />}
      {(name || sub) && (
        <div style={{ minWidth: 0 }}>
          {name && <div style={{ fontFamily: DISP, fontSize: 22, color: TXT, lineHeight: 1.1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textShadow: onImage ? '0 2px 12px rgba(0,0,0,0.7)' : 'none' }}>{name}</div>}
          {sub && <div style={{ fontFamily: SANS, fontSize: 12, color: onImage ? 'rgba(255,255,255,0.88)' : MUT, marginTop: 2, textShadow: onImage ? '0 1px 8px rgba(0,0,0,0.7)' : 'none' }}>{sub}</div>}
        </div>
      )}
    </div>
  );

  return (
    <div style={{ border: `1px solid ${BDR}`, borderRadius: 12, overflow: 'hidden', background: BG2, margin: '0 0 18px', ...style }}>
      {header ? (
        // The image fades into the card colour at the bottom (multiply blend), with the logo and name sitting on the fade.
        <div style={{ position: 'relative', isolation: 'isolate', height: 'clamp(130px, 26vw, 220px)', background: BG2 }}>
          <img src={header} alt="" onError={() => setHeaderOk(false)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          {/* Multiply fade: white leaves the photo untouched, the grey/card-colour stops darken it
              towards the card, so the colours of the image stay rich instead of going washed-out. */}
          <div aria-hidden="true" style={{ position: 'absolute', inset: 0, mixBlendMode: 'multiply', background: `linear-gradient(to bottom, #ffffff 0%, #ffffff 12%, #9a9a9a 42%, #3c3c3c 72%, ${BG2} 100%)` }} />
          {/* Thin normal-blend layer on the last few pixels so the photo meets the card with no visible seam. */}
          <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '14%', background: `linear-gradient(to bottom, rgba(0,0,0,0), ${BG2})` }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '14px 16px' }}>{identity(60, true)}</div>
        </div>
      ) : (
        <div style={{ padding: '12px 16px' }}>{identity(52, false)}</div>
      )}
    </div>
  );
}

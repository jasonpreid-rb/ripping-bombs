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
  const size = header ? 64 : 52;
  return (
    <div style={{ border: `1px solid ${BDR}`, borderRadius: 12, overflow: 'hidden', background: BG2, margin: '0 0 18px', ...style }}>
      {header && <img src={header} alt="" onError={() => setHeaderOk(false)} style={{ display: 'block', width: '100%', height: 'clamp(110px, 24vw, 200px)', objectFit: 'cover' }} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: header ? '0 16px 14px' : '12px 16px', marginTop: header ? -size / 2 : 0 }}>
        {logo && <img src={logo} alt={name || 'Venue logo'} onError={() => setLogoOk(false)} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, background: BG2, border: `2px solid ${BG2}`, boxShadow: `0 0 0 1px ${BDR}` }} />}
        {(name || sub) && (
          <div style={{ minWidth: 0, paddingTop: header ? size / 2 : 0 }}>
            {name && <div style={{ fontFamily: DISP, fontSize: 20, color: TXT, lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>}
            {sub && <div style={{ fontFamily: SANS, fontSize: 12, color: MUT, marginTop: 2 }}>{sub}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

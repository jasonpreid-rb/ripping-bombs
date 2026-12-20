import { useState, useEffect } from 'react';
import { ORG, MUT, TXT, BDR, DIM, SANS, R_BTN } from '../lib/constants';
import { Overlay, Btn } from './UI';
import { renderDriveCard } from '../lib/shareCard';
import { countryToCode } from '../lib/flags';

// Top-3 drives get a gold / silver / bronze accent on the card (glow, frame,
// unit and rank line). Everything else uses the standard brand pink.
const TIER_ACCENT = { 1: '#FFD24D', 2: '#D9E1EC', 3: '#E8A15C' };

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function downloadUrl(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Optional analytics hook: reports to Google Analytics / Plausible if installed.
function trackShare(method) {
  try {
    if (window.gtag) window.gtag('event', 'share', { method, content_type: 'drive_card' });
    if (window.plausible) window.plausible('Share Drive', { props: { method } });
  } catch {}
}

export default function ShareModal({ entry, org, cvt, unitLbl, onClose }) {
  const [cards, setCards] = useState({ story: null, square: null });
  const [fmt, setFmt] = useState('square');
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState('');

  const driveUrl = `https://www.rippingbombs.com/drive/${entry.id}`;
  const distShown = cvt(entry.dist);
  const metric = String(unitLbl).toLowerCase() === 'm';
  const rank = Number(entry.rank);
  const accent = TIER_ACCENT[rank] || null;
  const caption = `${entry.player} hit ${distShown} ${unitLbl} on @rippingbombs. Think you can beat it? \u{1F447}\n${driveUrl}\n\n#longdrive #golf #rippingbombs`;
  const card = cards[fmt];

  // Draw both card formats when the modal opens, so the share sheet can open
  // instantly on tap (browsers only allow sharing straight from a user tap).
  useEffect(() => {
    let cancelled = false;
    const madeUrls = [];
    const mobile = window.innerWidth < 700;
    setCards({ story: null, square: null });
    setFmt(mobile ? 'story' : 'square');
    (async () => {
      for (const f of mobile ? ['story', 'square'] : ['square', 'story']) {
        try {
          const blob = await renderDriveCard({
            dist: distShown,
            unitLabel: metric ? 'METRES' : 'YARDS',
            player: entry.player,
            countryCode: countryToCode(org?.country),
            accent,
            rankText: accent ? `#${rank} THIS WEEK` : null,
            rank: 0,
            total: 0,
            categoryLabel: '',
            moment: null,
            format: f,
          });
          if (cancelled || !blob) return;
          const url = URL.createObjectURL(blob);
          madeUrls.push(url);
          const name = `rippingbombs-${String(entry.player).replace(/\s+/g, '-').toLowerCase()}-${distShown}${unitLbl}.png`;
          const file = new File([blob], name, { type: 'image/png' });
          setCards(c => ({ ...c, [f]: { url, file } }));
        } catch {}
      }
    })();
    return () => { cancelled = true; madeUrls.forEach(u => URL.revokeObjectURL(u)); };
  }, [entry.id, entry.dist, entry.rank, entry.player, org?.country, unitLbl]);

  const flash = text => {
    setMsg(text);
    setTimeout(() => setMsg(m => (m === text ? '' : m)), 4000);
  };

  function saveCard() {
    if (!card) return false;
    downloadUrl(card.url, card.file.name);
    trackShare('save_image');
    return true;
  }

  function copyLink() {
    copyText(driveUrl).then(ok => {
      if (!ok) return;
      trackShare('copy_link');
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  }

  // One tap: native share sheet with the card attached where supported (phones),
  // otherwise save the card and copy the caption.
  async function shareDrive() {
    if (!card) return;
    if (navigator.canShare && navigator.canShare({ files: [card.file] })) {
      try {
        await navigator.share({ files: [card.file], text: caption, title: `${entry.player} on Ripping Bombs` });
        trackShare('native');
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return; // closed the share sheet
      }
    }
    saveCard();
    const ok = await copyText(caption);
    flash(ok ? 'Card saved and caption copied. Paste it into your post.' : 'Card saved.');
  }

  const canFileShare = !!card && typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [card.file] });

  return (
    <Overlay onClose={onClose}>
      <div style={{ fontFamily: SANS, fontSize: 13, fontWeight: 600, color: MUT, marginBottom: 6 }}>Share This Drive</div>
      <div style={{ fontFamily: SANS, fontSize: 22, color: TXT, fontWeight: 700, letterSpacing: -0.2, marginBottom: 16 }}>
        {entry.player} — {distShown} {unitLbl}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10, minHeight: 120 }}>
        {card ? (
          <img src={card.url} alt="Share card" style={{ maxWidth: '100%', maxHeight: fmt === 'story' ? 380 : 360, border: `1px solid ${BDR}`, borderRadius: 10 }} />
        ) : (
          <div style={{ width: '100%', height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px dashed ${BDR}`, borderRadius: 10, fontFamily: SANS, fontSize: 12, color: DIM }}>
            Building your card…
          </div>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 14 }}>
        {[['story', 'Story 9:16'], ['square', 'Square 1:1']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setFmt(k)} aria-pressed={fmt === k}
            style={{ background: fmt === k ? 'rgba(255,0,144,0.14)' : 'transparent', border: `1px solid ${fmt === k ? ORG : BDR}`, color: fmt === k ? TXT : MUT, fontFamily: SANS, fontSize: 12, fontWeight: 600, padding: '6px 12px', borderRadius: 999, cursor: 'pointer' }}>
            {label}
          </button>
        ))}
      </div>

      <Btn full onClick={shareDrive} disabled={!card} style={{ marginBottom: 8 }}>
        {canFileShare ? 'Share this drive' : 'Save card & copy caption'}
      </Btn>
      <div aria-live="polite" style={{ fontFamily: SANS, fontSize: 12, color: ORG, minHeight: 18, textAlign: 'center', marginBottom: 6 }}>{msg}</div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12 }}>
        <a href={`https://wa.me/?text=${encodeURIComponent(caption)}`} target="_blank" rel="noreferrer"
          style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:8, background:'#25D366', padding:'12px', borderRadius:R_BTN, textDecoration:'none' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
          <span style={{ fontFamily:SANS, fontWeight:700, fontSize:12, color:'#fff' }}>WhatsApp</span>
        </a>
        <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(driveUrl)}`} target="_blank" rel="noreferrer"
          style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:8, background:'#1877F2', padding:'12px', borderRadius:R_BTN, textDecoration:'none' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
          <span style={{ fontFamily:SANS, fontWeight:700, fontSize:12, color:'#fff' }}>Facebook</span>
        </a>
        <button onClick={saveCard} disabled={!card}
          style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:8, background:'linear-gradient(135deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)', border:'none', padding:'12px', borderRadius:R_BTN, cursor:card?'pointer':'default', opacity:card?1:0.5 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
          <span style={{ fontFamily:SANS, fontWeight:700, fontSize:12, color:'#fff' }}>Save for Instagram</span>
        </button>
        <button onClick={copyLink}
          style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:8, background:copied?'rgba(255,0,144,0.15)':'rgba(255,255,255,0.07)', border:`1px solid ${copied?ORG:BDR}`, padding:'12px', borderRadius:R_BTN, cursor:'pointer', transition:'all .2s' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={copied?ORG:'#fff'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
          <span style={{ fontFamily:SANS, fontWeight:700, fontSize:12, color:copied?ORG:'#fff' }}>{copied?'Copied!':'Copy Link'}</span>
        </button>
      </div>
      <div style={{ fontFamily:SANS, fontSize:10, color:DIM, marginTop:6, textAlign:'center' }}>For Instagram: save the image, then share it as a post or story</div>
    </Overlay>
  );
}

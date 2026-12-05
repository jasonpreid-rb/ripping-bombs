import { ORG, DISP } from '../lib/constants';

// "CV" = Competition Verified (a drive that came from a competition event).
// Resting state: a small neon shield. Hover (desktop) or tap (phone): a glowing shield pops up
// above it with "Competition Verified".
//
// Pure CSS, no state. The popup is position:fixed with no top/left, so it stays where it
// would sit in the flow (right over the tag) but is never clipped by the leaderboard's
// scroll container and never adds scrollbars.
const CSS = `
.rb-cv{position:relative;display:inline-flex;align-items:center;width:22px;height:22px;flex-shrink:0;margin-right:8px;cursor:help;outline:none;-webkit-tap-highlight-color:transparent}
.rb-cv-tag{display:block;width:22px;height:22px;object-fit:contain;filter:drop-shadow(0 0 3px rgba(255,0,144,.55));transition:filter .15s ease,transform .15s ease}
.rb-cv-pop{position:fixed;margin-top:-108px;margin-left:-74px;width:170px;height:100px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;z-index:2147483000;pointer-events:none;opacity:0;visibility:hidden;transform:scale(.8);transform-origin:50% 100%;transition:opacity .15s ease,transform .18s ease,visibility 0s linear .18s}
.rb-cv-pop img{display:block;width:76px;height:76px;filter:drop-shadow(0 0 10px ${ORG})}
.rb-cv-pop span{font-family:${DISP};font-size:15px;letter-spacing:1.5px;color:#fff;text-shadow:0 0 8px ${ORG},0 0 16px ${ORG};white-space:nowrap;line-height:1}
.rb-cv:hover .rb-cv-pop,.rb-cv:focus .rb-cv-pop,.rb-cv:focus-within .rb-cv-pop{opacity:1;visibility:visible;transform:scale(1);transition:opacity .15s ease,transform .18s ease,visibility 0s}
.rb-cv:hover .rb-cv-tag,.rb-cv:focus .rb-cv-tag{filter:drop-shadow(0 0 8px ${ORG});transform:scale(1.12)}
`;

export default function CVBadge({ e, show }) {
  const on = show !== undefined ? show : !!(e && e.compVerified);
  if (!on) return null;
  return (
    <span className="rb-cv" tabIndex={0} role="img" aria-label="Competition Verified" onClick={(ev) => ev.stopPropagation()}>
      <style>{CSS}</style>
      <span className="rb-cv-pop" aria-hidden="true">
        <img src="/cv-shield.png" alt="" width="76" height="76" />
        <span>COMPETITION VERIFIED</span>
      </span>
      <img className="rb-cv-tag" src="/cv-shield.png" alt="" width="22" height="22" />
    </span>
  );
}

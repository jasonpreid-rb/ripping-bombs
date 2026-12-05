import { ORG, DISP, SANS } from '../lib/constants';

// "CV" = Competition Verified (a drive that came from a competition event).
// Resting state: a small CV tag. Hover (desktop) or tap (phone): a glowing shield pops up
// above it with "Competition Verified".
//
// Pure CSS, no state. The popup is position:fixed with no top/left, so it stays where it
// would sit in the flow (right over the tag) but is never clipped by the leaderboard's
// scroll container and never adds scrollbars.
const CSS = `
.rb-cv{position:relative;display:inline-block;flex-shrink:0;margin-right:8px;cursor:help;outline:none;-webkit-tap-highlight-color:transparent}
.rb-cv-tag{display:inline-block;padding:2px 7px;border:1px solid ${ORG};color:${ORG};font-family:${SANS};font-size:10px;font-weight:700;letter-spacing:.5px;line-height:1.4;text-transform:uppercase;white-space:nowrap;transition:box-shadow .15s}
.rb-cv-pop{position:fixed;margin-top:-108px;margin-left:-72px;width:170px;height:100px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;z-index:2147483000;pointer-events:none;opacity:0;visibility:hidden;transform:scale(.8);transform-origin:50% 100%;transition:opacity .15s ease,transform .18s ease,visibility 0s linear .18s}
.rb-cv-pop img{display:block;width:76px;height:76px;filter:drop-shadow(0 0 10px ${ORG})}
.rb-cv-pop span{font-family:${DISP};font-size:15px;letter-spacing:1.5px;color:#fff;text-shadow:0 0 8px ${ORG},0 0 16px ${ORG};white-space:nowrap;line-height:1}
.rb-cv:hover .rb-cv-pop,.rb-cv:focus .rb-cv-pop,.rb-cv:focus-within .rb-cv-pop{opacity:1;visibility:visible;transform:scale(1);transition:opacity .15s ease,transform .18s ease,visibility 0s}
.rb-cv:hover .rb-cv-tag,.rb-cv:focus .rb-cv-tag{box-shadow:0 0 10px ${ORG}}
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
      <span className="rb-cv-tag">CV</span>
    </span>
  );
}
